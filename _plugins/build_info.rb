# Informasi build untuk kaki beranda: kode commit dan waktu build.
module BuildInfo
  class Generator < Jekyll::Generator
    def generate(site)
      sha = ""
      begin
        sha = IO.popen(["git", "rev-parse", "--short", "HEAD"],
                       err: File::NULL, chdir: site.source, &:read).strip
      rescue StandardError
        sha = ""
      end

      site.data["build"] = {
        "sha" => sha.empty? ? "tanpa-git" : sha,
        "time" => Time.now.getlocal("+07:00").strftime("%d.%m.%Y %H:%M WIB")
      }
    end
  end
end
