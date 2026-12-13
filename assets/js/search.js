(function () {
  "use strict";

  var page = document.querySelector("[data-search-page]");
  if (!page) return;

  var input = page.querySelector("#search-input");
  var status = page.querySelector("[data-search-status]");
  var list = page.querySelector("[data-search-results]");

  if (!input || !status || !list) return;

  var documents = null;
  var request = null;
  var timer = null;

  function loadIndex() {
    if (documents) return Promise.resolve(documents);
    if (request) return request;

    // Indeks direvalidasi tiap kali panel dibuka: tanpa ini browser memakai
    // /search.json lama dari cache (max-age=3600 di GitHub Pages) sehingga
    // coretan yang baru terbit tidak ketemu pencarian.
    request = fetch("/search.json", { credentials: "same-origin", cache: "no-cache" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (data) {
        documents = Array.isArray(data) ? data : [];
        return documents;
      })
      .finally(function () {
        request = null;
      });

    return request;
  }

  function score(document, query) {
    var title = (document.title || "").toLowerCase();
    var tags = (document.tags || "").toLowerCase();
    var content = (document.content || "").toLowerCase();
    var value = 0;

    if (title === query) value += 100;
    if (title.indexOf(query) !== -1) value += 40;
    if (tags.indexOf(query) !== -1) value += 16;
    if (content.indexOf(query) !== -1) value += 6;

    return value;
  }

  function excerpt(document, query) {
    var text = (document.content || "").replace(/\s+/g, " ").trim();
    if (!text) return "";

    var at = text.toLowerCase().indexOf(query);
    var start = at > 70 ? at - 70 : 0;
    var slice = text.slice(start, start + 170);

    return (start > 0 ? "…" : "") + slice + (start + 170 < text.length ? "…" : "");
  }

  function typeLabel(type) {
    if (type === "coretan") return "Coretan";
    if (type === "post") return "Esai";
    return "Halaman";
  }

  function render(query) {
    list.textContent = "";

    if (!query) {
      status.textContent = "Ketik kata kunci untuk mulai mencari.";
      return;
    }

    var found = documents
      .map(function (document) {
        return { document: document, score: score(document, query) };
      })
      .filter(function (entry) {
        return entry.score > 0;
      })
      .sort(function (a, b) {
        return b.score - a.score;
      })
      .slice(0, 40);

    status.textContent = found.length
      ? found.length + " hasil untuk “" + query + "”"
      : "Tidak ada hasil untuk “" + query + "”.";

    found.forEach(function (entry) {
      var doc = entry.document;
      var item = document.createElement("li");
      var link = document.createElement("a");
      link.href = doc.url;

      var title = document.createElement("span");
      title.className = "search-results__title";
      title.textContent = doc.title || "(tanpa judul)";

      var meta = document.createElement("span");
      meta.className = "search-results__meta";
      var snippet = excerpt(doc, query);
      meta.textContent = snippet || doc.tags || "";

      var type = document.createElement("span");
      type.className = "search-results__type";
      type.textContent = typeLabel(doc.type);

      var main = document.createElement("span");
      main.appendChild(title);
      if (snippet) main.appendChild(meta);

      link.appendChild(main);
      link.appendChild(type);
      item.appendChild(link);
      list.appendChild(item);
    });
  }

  function search() {
    var query = input.value.trim().toLowerCase();

    if (!query) {
      render("");
      return;
    }

    if (documents) {
      render(query);
      return;
    }

    status.textContent = "Memuat indeks…";

    loadIndex()
      .then(function () {
        render(query);
      })
      .catch(function () {
        status.textContent = "Indeks pencarian gagal dimuat.";
      });
  }

  input.addEventListener("input", function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(search, 140);
  });

  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter") {
      window.clearTimeout(timer);
      search();
    }
  });
})();
