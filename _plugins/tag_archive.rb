# Halaman arsip per tag: /tag/<nama>/
module MetroTheme
  class TagArchive < Jekyll::PageWithoutAFile
    def initialize(site, tag)
      super(site, site.source, File.join("tag", tag), "index.html")

      self.content = ""
      self.data = {
        "layout" => "tag",
        "title" => "Tag: #{tag}",
        "tag" => tag
      }
    end
  end

  class TagArchiveGenerator < Jekyll::Generator
    safe true
    priority :low

    def generate(site)
      tags = site.posts.docs.flat_map { |post| post.data["tags"] || [] }.uniq

      tags.each do |tag|
        site.pages << TagArchive.new(site, tag)
      end
    end
  end
end
