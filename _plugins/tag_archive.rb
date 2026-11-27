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
      docs = site.posts.docs + site.collections["coretan"].docs
      counts = Hash.new(0)

      docs.each do |doc|
        (doc.data["tags"] || []).each { |tag| counts[tag] += 1 }
      end

      site.data["tag_counts"] = counts

      counts.each_key do |tag|
        site.pages << TagArchive.new(site, tag)
      end
    end
  end
end
