# Isi thumbnail dari gambar pertama di isi tulisan bila front matter kosong.
# Hook berjalan setelah konversi Markdown, sebelum layout, jadi yang dipindai
# hanya isi tulisan — bukan logo atau gambar dari layout.
module ThumbnailFallback
  FIRST_IMAGE = /<img\b[^>]*\bsrc=["']([^"']+)["']/i
  COLLECTIONS = %w[posts coretan].freeze

  Jekyll::Hooks.register :documents, :post_convert do |doc|
    next unless doc.collection && COLLECTIONS.include?(doc.collection.label)

    thumb = doc.data["thumbnail"]
    next if thumb && !thumb.to_s.strip.empty?

    match = doc.content.to_s.match(FIRST_IMAGE)
    next unless match

    src = match[1].strip
    next if src.empty? || src.start_with?("data:")

    doc.data["thumbnail"] = src
  end
end
