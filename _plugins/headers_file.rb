require "fileutils"

# Cloudflare Pages membaca _headers dari akar hasil build, sedangkan Jekyll
# melewati berkas yang namanya diawali garis bawah. Salin setelah build.
module MetroTheme
  module HeadersFile
    def self.copy(site)
      source = File.join(site.source, "_headers")
      return unless File.file?(source)

      FileUtils.cp(source, File.join(site.dest, "_headers"))
    end
  end
end

Jekyll::Hooks.register :site, :post_write do |site|
  MetroTheme::HeadersFile.copy(site)
end
