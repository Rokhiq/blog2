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

      built = Time.now.getlocal("+07:00")
      site.data["build"] = {
        "sha" => sha.empty? ? "tanpa-git" : sha,
        "time" => built.strftime("%d.%m.%Y %H:%M WIB"),
        "iso" => built.strftime("%Y-%m-%dT%H:%M:%S+07:00")
      }
    end
  end
end
