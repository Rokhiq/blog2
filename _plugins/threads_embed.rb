require 'open-uri'
require 'cgi'
require 'json'
require 'uri'

module Jekyll
  module ThreadsEmbed
    # Embed Threads diganti kartu statis. Data diambil sekali saat build dari
    # halaman /embed resmi, lalu disimpan sebagai JSON di dalam HTML. Kalau
    # pengambilan gagal, kartu tetap tampil sebagai tautan biasa.
    BLOCKQUOTE = %r{
      <blockquote\b[^>]*\bclass\s*=\s*["'][^"']*\btext-post-media\b[^"']*["'][^>]*>
      .*?
      </blockquote>
    }mix.freeze

    SCRIPT_TAG = %r{
      <script\b[^>]*\bsrc\s*=\s*["']https?://(?:www\.)?threads\.(?:com|net)/embed\.js[^>]*>
      \s*
      </script>
    }ix.freeze

    # UA browser lengkap membuat Threads mengirim halaman aplikasi, bukan
    # halaman /embed yang sudah dirender server. UA sederhana lebih stabil.
    USER_AGENT = 'JekyllThreadsEmbed/1.0 (+https://rokhiq.com)'.freeze
    CACHE = {}

    MONTHS = {
      'Jan' => 'Jan', 'Feb' => 'Feb', 'Mar' => 'Mar', 'Apr' => 'Apr',
      'May' => 'Mei', 'Jun' => 'Jun', 'Jul' => 'Jul', 'Aug' => 'Agu',
      'Sep' => 'Sep', 'Oct' => 'Okt', 'Nov' => 'Nov', 'Dec' => 'Des'
    }.freeze

    def self.transform(page)
      return if page.output_ext != '.html'

      page.output = page.output.gsub(BLOCKQUOTE) { |blockquote| placeholder(blockquote) }
      page.output = page.output.gsub(SCRIPT_TAG, '')
    end

    def self.placeholder(blockquote)
      raw_url = blockquote[/data-text-post-permalink\s*=\s*["']([^"']+)["']/i, 1]
      raw_url ||= blockquote[/href\s*=\s*["'](https?:\/\/(?:www\.)?threads\.(?:com|net)\/[^"']+)["']/i, 1]
      url = canonical_url(raw_url)
      data = url ? fetch(url) : nil
      data ||= fallback_data(url)

      attrs = [
        'class="threads-fallback"',
        %(data-threads="#{escape(JSON.generate(data))}"),
        %(data-threads-url="#{escape(data['url'])}")
      ].join(' ')

      %(<div #{attrs}><noscript><a href="#{escape(data['url'])}" target="_blank" rel="noopener noreferrer">Lihat postingan di Threads ↗</a></noscript></div>)
    end

    def self.canonical_url(raw)
      return nil if raw.nil? || raw.empty?

      uri = URI.parse(CGI.unescapeHTML(raw))
      return nil unless uri.host&.match?(/(?:^|\.)threads\.(?:com|net)$/)

      uri.query = nil
      uri.fragment = nil
      uri.to_s.sub(%r{/$}, '')
    rescue URI::InvalidURIError
      nil
    end

    def self.fetch(url)
      return CACHE[url] if CACHE.key?(url)

      CACHE[url] = begin
        html = URI.open(
          "#{url}/embed",
          'User-Agent' => USER_AGENT,
          'Accept-Language' => 'en-US,en;q=0.9',
          open_timeout: 6,
          read_timeout: 10,
          &:read
        )
        parse(html, url)
      rescue StandardError => e
        Jekyll.logger.warn 'Threads:', "gagal memuat #{url} (#{e.class}: #{e.message})"
        nil
      end
    end

    def self.parse(html, url)
      return nil if html.nil? || html.include?('Thread not available')

      # Badan postingan dipisahkan dari bilah aksi. Isi kutipan ada di dalam
      # QuotePostContainer; kalau tidak dipisah, gambar kutipan ikut terbaca
      # sebagai gambar postingan utama.
      body = slice_between(
        html,
        '<div class="BodyContainerNoThreadLine">',
        ['<div class="ActionBarContainer">', '<div class="PostDateContainer">']
      )
      return nil unless body

      quote_start = body.index('<div class="QuotePostContainer">')
      main_html = quote_start ? body[0...quote_start] : body
      quote_html = quote_start ? body[quote_start..] : nil

      handle = first_match(html, /class="HeaderLink"><span>(.*?)<\/span>/m)
      avatar = first_match(html, /class="AvatarContainer">\s*<img\b[^>]*\bsrc="([^"]+)"/m)
      timestamp = first_match(html, /<span class="Timestamp">(.*?)<\/span>/m)

      text = text_from(main_html)
      media_html = slice_between(main_html, '<div class="SoloMediaContainer"', []) ||
                   slice_between(main_html, '<div class="MediaScrollContainer', [])
      image_urls = media_html ? media_html.scan(/<img class="img" src="([^"]+)"/m).flatten : []
      video = media_html ? media_html.match?(/<video\b/i) : false

      quote = parse_quote(quote_html, html)
      return nil if text.empty? && image_urls.empty? && !video && quote.nil? && timestamp.nil?

      {
        'id' => post_id(url),
        'url' => url,
        'name' => handle.to_s,
        'handle' => handle.to_s,
        'avatar' => avatar ? proxy(avatar, 96, 96) : '',
        'text' => text,
        'date' => format_date(timestamp),
        'photos' => image_urls.map { |image| { 'url' => proxy(image, 1200) } },
        'video' => video,
        'quote' => quote,
        'unavailable' => false
      }
    end

    # Kutipan di halaman /embed punya penanda kelas berakhiran "QuotePost".
    # Teksnya kadang dirender langsung, kadang dititipkan sebagai markup JSON
    # yang baru dipasang oleh JavaScript Threads.
    def self.parse_quote(region, page_html)
      return nil unless region

      handle = first_match(region, /class="NameContainerQuotePost[^"]*".*?class="HeaderLink"><span>(.*?)<\/span>/m)
      avatar = first_match(region, /class="AvatarContainerQuotePost[^"]*"[^>]*>\s*<img\b[^>]*\bsrc="([^"]+)"/m)
      timestamp = first_match(region, /class="TimestampQuotePost[^"]*"[^>]*>(.*?)<\/span>/m)

      media_html = slice_between(region, '<div class="SoloMediaContainerQuotePost', []) ||
                   slice_between(region, '<div class="MediaScrollContainerQuotePost', [])
      image_urls = media_html ? media_html.scan(/<img class="img" src="([^"]+)"/m).flatten : []
      video = media_html ? media_html.match?(/<video\b/i) : false

      text = text_from(region)
      text = markup_text(page_html, text) if text.empty?
      return nil if text.empty? && image_urls.empty? && !video

      {
        'name' => handle.to_s,
        'handle' => handle.to_s,
        'avatar' => avatar ? proxy(avatar, 48, 48) : '',
        'text' => text,
        'date' => format_date(timestamp),
        'photos' => image_urls.map { |image| { 'url' => proxy(image, 900) } },
        'video' => video,
        'url' => handle.to_s.empty? ? '' : "https://www.threads.com/@#{handle}"
      }
    end

    def self.text_from(region)
      return '' if region.nil?

      start = region.index('class="BodyTextContainer"')
      return '' unless start

      start = region.index('>', start)
      return '' unless start

      start += 1
      stop = region.index('<div class="SoloMediaContainer', start) ||
             region.index('<div class="MediaScrollContainer', start) ||
             region.index('<div class="QuotePostContainer"', start) ||
             region.index('<div class="ActionBarContainer"', start) ||
             region.length

      raw = region[start...stop]
      raw = raw.sub(%r{(?:\s*</(?:span|div)>)+\s*\z}, '')
      clean_text(raw)
    end

    def self.markup_text(html, exclude)
      texts = html.scan(/"__html":"((?:[^"\\]|\\.)*)"/m).flatten.filter_map do |raw|
        begin
          decoded = JSON.parse(%("#{raw}"))
        rescue JSON::ParserError
          next
        end
        next unless decoded.include?('BodyTextContainer')

        value = clean_text(decoded)
        value unless value.empty? || value == exclude
      end

      texts.last.to_s
    end

    def self.slice_between(text, start_marker, end_markers)
      return nil if text.nil?

      start = text.index(start_marker)
      return nil unless start

      stop = end_markers.filter_map do |marker|
        text.index(marker, start + start_marker.length)
      end.min || text.length
      text[start...stop]
    end

    def self.clean_text(raw)
      return '' if raw.nil?

      value = raw.gsub(/<br\s*\/?>/i, "\n").gsub(/<[^>]+>/m, '')
      value = CGI.unescapeHTML(value)
      value.gsub(/\r\n?/, "\n")
           .gsub(/[ \t]+\n/, "\n")
           .gsub(/\n{3,}/, "\n\n")
           .strip
    end

    def self.format_date(raw)
      value = raw.to_s.strip
      return '' if value.empty?

      match = value.match(/([A-Z][a-z]{2})\s+(\d{1,2}),\s+(\d{4})/)
      return value unless match

      "#{match[2]} #{MONTHS.fetch(match[1], match[1])} #{match[3]}"
    end

    def self.fallback_data(url)
      handle = url.to_s[%r{threads\.(?:com|net)/@([^/]+)}, 1].to_s
      {
        'id' => post_id(url),
        'url' => url.to_s,
        'name' => handle,
        'handle' => handle,
        'avatar' => '',
        'text' => 'Pratinjau postingan ini tidak tersedia. Buka di Threads untuk melihat isinya.',
        'date' => '',
        'photos' => [],
        'video' => false,
        'quote' => nil,
        'unavailable' => true
      }
    end

    def self.post_id(url)
      url.to_s[%r{/(?:post|t)/([^/?#]+)}, 1].to_s
    end

    def self.first_match(html, regex)
      value = html[regex, 1]
      value && CGI.unescapeHTML(value).strip
    end

    def self.proxy(url, width, height = nil)
      source = CGI.unescapeHTML(url.to_s)
      return '' if source.empty?

      encoded = URI.encode_www_form_component(source).gsub('+', '%20')
      params = ["url=#{encoded}", "w=#{width}", 'q=85']
      params << "h=#{height}" << 'fit=cover' if height
      "https://wsrv.nl/?#{params.join('&')}"
    end

    def self.escape(value)
      CGI.escapeHTML(value.to_s)
    end
  end
end

Jekyll::Hooks.register :documents, :post_render do |document|
  Jekyll::ThreadsEmbed.transform(document)
end

Jekyll::Hooks.register :pages, :post_render do |page|
  Jekyll::ThreadsEmbed.transform(page)
end
