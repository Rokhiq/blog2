# Membaca daftar kutipan acak dari kutipan.md di akar repo.
# Satu baris = satu kutipan; baris kosong, heading (#), dan tanda daftar
# dibuang. Hasilnya tersedia sebagai site.data.kutipan untuk layout.
module Kutipan
  FILE = "kutipan.md".freeze
  BULLET = /\A(?:[-*+>]\s+|\d+[.)]\s+)/.freeze

  Jekyll::Hooks.register :site, :post_read do |site|
    path = site.in_source_dir(FILE)
    next unless File.file?(path)

    text = File.read(path, :encoding => "UTF-8")
    text = text.sub(/\A---\s*\n.*?\n---\s*\n/m, "")
    text = text.gsub(/<!--.*?-->/m, "")

    site.data["kutipan"] = text.lines.map(&:strip).reject do |line|
      line.empty? || line.start_with?("#")
    end.map { |line| line.sub(BULLET, "").strip }.reject(&:empty?)
  end
end
