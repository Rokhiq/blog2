# Mengubah blockquote `> [!TIPE]` menjadi kotak catatan yang sesuai tema.
module MetroTheme
  module Callout
    TYPES = {
      "CATATAN"    => { title: "Catatan",    icon: "i", css: "catatan" },
      "TIPS"       => { title: "Tips",       icon: "+", css: "tips" },
      "PENTING"    => { title: "Penting",    icon: "!", css: "penting" },
      "PERINGATAN" => { title: "Peringatan", icon: "!", css: "peringatan" },
      "HATI-HATI"  => { title: "Hati-hati",  icon: "!", css: "peringatan" },
      "BACA JUGA"  => { title: "Baca juga",  icon: "→", css: "baca-juga" }
    }.freeze

    BLOCK = %r{
      <blockquote>\s*
      <p>\[!(?<type>[^\]]+)\]
      (?:\s*<br\s*/?>)?
      \s*(?<body>.*?)
      </p>\s*
      </blockquote>
    }mix

    def self.apply(document)
      return unless document.output_ext == ".html"

      document.output = document.output.gsub(BLOCK) do
        meta = TYPES[Regexp.last_match[:type].strip.upcase]
        next Regexp.last_match(0) unless meta

        <<~HTML
          <aside class="callout callout--#{meta[:css]}" role="note">
            <p class="callout__title"><span aria-hidden="true">#{meta[:icon]}</span>#{meta[:title]}</p>
            <div class="callout__body">#{Regexp.last_match[:body]}</div>
          </aside>
        HTML
      end
    end
  end
end

Jekyll::Hooks.register :documents, :post_render do |document|
  MetroTheme::Callout.apply(document)
end

Jekyll::Hooks.register :pages, :post_render do |page|
  MetroTheme::Callout.apply(page)
end
