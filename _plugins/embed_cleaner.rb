# Membuang pemuat widget X/Threads. Kutipan tetap tampil sebagai tautan,
# lalu dirapikan oleh assets/js/metro.js menjadi kartu bergaya tema.
module MetroTheme
  module EmbedCleaner
    WIDGET = %r{
      <script\b[^>]*\bsrc\s*=\s*["']https?://
      (?:
        platform\.(?:twitter|x)\.com/widgets\.js
        |
        (?:www\.)?threads\.(?:com|net)/embed\.js
      )[^>]*>\s*</script>
    }ix.freeze

    def self.apply(document)
      return unless document.output_ext == ".html"

      document.output = document.output.gsub(WIDGET, "")
    end
  end
end

Jekyll::Hooks.register :documents, :post_render do |document|
  MetroTheme::EmbedCleaner.apply(document)
end

Jekyll::Hooks.register :pages, :post_render do |page|
  MetroTheme::EmbedCleaner.apply(page)
end
