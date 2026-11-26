(function () {
  "use strict";

  var root = document.querySelector("[data-gallery]");
  if (!root) return;

  var fileInput = root.querySelector("[data-gallery-files]");
  var searchInput = root.querySelector("[data-gallery-search]");
  var status = root.querySelector("[data-gallery-status]");
  var grid = root.querySelector("[data-gallery-grid]");
  var empty = root.querySelector("[data-gallery-empty]");
  var modal = root.querySelector("[data-gallery-modal]");
  var modalContent = root.querySelector("[data-gallery-modal-content]");
  var closeButton = root.querySelector("[data-gallery-close]");

  var entries = [];
  var loadedFiles = new Set();
  var DB_NAME = "metro-galeri";
  var DB_VERSION = 1;
  var SESSION_KEY = "metro-galeri-session";

  function openDatabase() {
    return new Promise(function (resolve, reject) {
      var request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains("entries")) {
          database.createObjectStore("entries", { keyPath: "id", autoIncrement: true });
        }
        if (!database.objectStoreNames.contains("meta")) {
          database.createObjectStore("meta", { keyPath: "key" });
        }
      };

      request.onsuccess = function () {
        resolve(request.result);
      };

      request.onerror = function () {
        reject(request.error);
      };
    });
  }

  function readAll(database, storeName) {
    return new Promise(function (resolve) {
      var transaction = database.transaction(storeName, "readonly");
      var request = transaction.objectStore(storeName).getAll();
      request.onsuccess = function () {
        resolve(request.result || []);
      };
      request.onerror = function () {
        resolve([]);
      };
    });
  }

  function writeAll(database, records, fileNames) {
    return new Promise(function (resolve) {
      var transaction = database.transaction(["entries", "meta"], "readwrite");
      var entryStore = transaction.objectStore("entries");
      var metaStore = transaction.objectStore("meta");

      entryStore.clear();
      records.forEach(function (record) {
        entryStore.put(record);
      });
      metaStore.put({ key: "files", value: Array.from(fileNames) });

      transaction.oncomplete = function () {
        resolve();
      };
      transaction.onerror = function () {
        resolve();
      };
    });
  }

  function clearDatabase(database) {
    return new Promise(function (resolve) {
      var transaction = database.transaction(["entries", "meta"], "readwrite");
      transaction.objectStore("entries").clear();
      transaction.objectStore("meta").clear();
      transaction.oncomplete = resolve;
      transaction.onerror = resolve;
    });
  }

  function restoreSession() {
    if (sessionStorage.getItem(SESSION_KEY) !== "1") {
      openDatabase()
        .then(clearDatabase)
        .catch(function () {
          /* abaikan; mulai dari kosong */
        });
      return;
    }

    openDatabase()
      .then(function (database) {
        return Promise.all([readAll(database, "entries"), readAll(database, "meta")]).then(function (result) {
          database.close();

          entries = result[0].sort(function (a, b) {
            return b.modified - a.modified;
          });

          var meta = result[1].find(function (item) {
            return item.key === "files";
          });

          if (meta && Array.isArray(meta.value)) {
            meta.value.forEach(function (name) {
              loadedFiles.add(name);
            });
          }

          if (entries.length) {
            status.textContent = entries.length + " arsip dimuat dari sesi sebelumnya";
            render();
          }
        });
      })
      .catch(function () {
        sessionStorage.removeItem(SESSION_KEY);
      });
  }

  function safeUrl(value) {
    try {
      var url = new URL(String(value), window.location.href);
      return url.protocol === "http:" || url.protocol === "https:" ? url.href : "";
    } catch (error) {
      return "";
    }
  }

  function parseArchive(text, fileName) {
    var document = new DOMParser().parseFromString(text, "text/html");
    var card = document.querySelector(".card");
    if (!card) return null;

    function textOf(selector) {
      var node = card.querySelector(selector);
      return node ? node.textContent.trim() : "";
    }

    var sourceLink = card.querySelector(".source a");

    return {
      author: textOf(".author") || "(tanpa nama)",
      handle: textOf(".handle"),
      caption: textOf(".caption"),
      source: sourceLink ? safeUrl(sourceLink.href || sourceLink.getAttribute("href")) : "",
      images: Array.from(card.querySelectorAll("img"))
        .map(function (image) {
          return safeUrl(image.getAttribute("src") || image.src);
        })
        .filter(Boolean),
      fileName: fileName
    };
  }

  function render() {
    var query = (searchInput.value || "").trim().toLowerCase();
    var visible = query
      ? entries.filter(function (entry) {
          return (entry.author + " " + entry.handle + " " + entry.caption).toLowerCase().indexOf(query) !== -1;
        })
      : entries;

    grid.textContent = "";
    empty.hidden = !(entries.length > 0 && visible.length === 0);

    visible.forEach(function (entry) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "gallery-card";

      var thumbnail = entry.images.length ? entry.images[0] : "";
      if (thumbnail) {
        var image = document.createElement("img");
        image.src = thumbnail;
        image.alt = entry.author;
        image.loading = "lazy";
        image.decoding = "async";
        card.appendChild(image);
      } else {
        var placeholder = document.createElement("span");
        placeholder.className = "gallery-card__placeholder";
        card.appendChild(placeholder);
      }

      var info = document.createElement("span");
      info.className = "gallery-card__info";

      var author = document.createElement("span");
      author.className = "gallery-card__author";
      author.textContent = entry.author;

      var caption = document.createElement("span");
      caption.className = "gallery-card__caption";
      caption.textContent = entry.caption || entry.handle;

      info.appendChild(author);
      info.appendChild(caption);
      card.appendChild(info);

      card.addEventListener("click", function () {
        openModal(entry);
      });

      grid.appendChild(card);
    });
  }

  function openModal(entry) {
    modalContent.textContent = "";

    var author = document.createElement("p");
    author.className = "gallery-modal__author";
    author.textContent = entry.author;

    var handle = document.createElement("p");
    handle.className = "gallery-modal__handle";
    handle.textContent = entry.handle;

    modalContent.appendChild(author);
    if (entry.handle) modalContent.appendChild(handle);

    entry.images.forEach(function (source) {
      var image = document.createElement("img");
      image.src = source;
      image.alt = entry.caption || entry.author;
      image.loading = "lazy";
      image.decoding = "async";
      modalContent.appendChild(image);
    });

    if (entry.caption) {
      var caption = document.createElement("p");
      caption.className = "gallery-modal__caption";
      caption.textContent = entry.caption;
      modalContent.appendChild(caption);
    }

    if (entry.source) {
      var source = document.createElement("p");
      source.className = "gallery-modal__source";
      source.appendChild(document.createTextNode("Sumber: "));

      var link = document.createElement("a");
      link.href = entry.source;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = entry.source;
      source.appendChild(link);
      modalContent.appendChild(source);
    }

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    closeButton.focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  function saveSession() {
    openDatabase()
      .then(function (database) {
        return writeAll(database, entries, loadedFiles).then(function () {
          database.close();
        });
      })
      .catch(function () {
        /* penyimpanan lokal tidak wajib berhasil */
      });
  }

  if (fileInput) {
    fileInput.addEventListener("change", function () {
      var files = Array.from(fileInput.files || []).filter(function (file) {
        return /\.html?$/i.test(file.name);
      });

      if (!files.length) return;

      var added = 0;
      var duplicate = 0;
      var skipped = 0;

      Promise.all(
        files.map(function (file) {
          if (loadedFiles.has(file.name)) {
            duplicate += 1;
            return null;
          }

          return file
            .text()
            .then(function (text) {
              var parsed = parseArchive(text, file.name);
              if (!parsed) {
                skipped += 1;
                return null;
              }

              parsed.modified = file.lastModified || Date.now();
              loadedFiles.add(file.name);
              added += 1;
              return parsed;
            })
            .catch(function () {
              skipped += 1;
              return null;
            });
        })
      ).then(function (results) {
        results.forEach(function (result) {
          if (result) entries.push(result);
        });

        entries.sort(function (a, b) {
          return b.modified - a.modified;
        });

        var message = entries.length + " arsip dimuat";
        if (duplicate) message += ", " + duplicate + " sudah ada";
        if (skipped) message += ", " + skipped + " dilewati";

        status.textContent = message;
        fileInput.value = "";
        sessionStorage.setItem(SESSION_KEY, "1");
        render();
        saveSession();
      });
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", render);
  }

  if (closeButton) {
    closeButton.addEventListener("click", closeModal);
  }

  if (modal) {
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && modal && !modal.hidden) closeModal();
  });

  restoreSession();
})();
