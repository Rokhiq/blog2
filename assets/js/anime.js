(function () {
  "use strict";

  var app = document.querySelector("[data-anime-app]");
  if (!app) return;

  var ENDPOINT = "https://graphql.anilist.co";
  var PAGE_SIZE = 20;
  /* Dua belas tahun terakhir cukup untuk "tayang perdana/tamat hari ini"
     dan menjaga jumlah permintaan tetap di bawah batas AniList. */
  var YEARS = (function () {
    var list = [];
    var latest = new Date().getFullYear();
    for (var year = latest - 11; year <= latest; year += 1) list.push(year);
    return list;
  })();

  var tabs = Array.prototype.slice.call(app.querySelectorAll("[data-anime-tab]"));
  var panel = app.querySelector("[data-anime-panel]");
  var grid = app.querySelector("[data-anime-grid]");
  var count = app.querySelector("[data-anime-count]");
  var loading = app.querySelector("[data-anime-loading]");
  var error = app.querySelector("[data-anime-error]");
  var more = app.querySelector("[data-anime-more]");
  var dateLabel = app.querySelector("[data-anime-date]");

  var state = {
    mode: "season",
    cache: {},
    shown: {},
    birthdayPage: 0,
    birthdayHasNext: true,
    loading: false
  };

  var now = new Date();
  var month = String(now.getMonth() + 1).padStart(2, "0");
  var day = String(now.getDate()).padStart(2, "0");

  var monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  if (dateLabel) {
    dateLabel.textContent = "Hari ini, " + now.getDate() + " " + monthNames[now.getMonth()] + " " + now.getFullYear();
  }

  function seasonName() {
    var value = now.getMonth() + 1;
    if (value <= 3) return "WINTER";
    if (value <= 6) return "SPRING";
    if (value <= 9) return "SUMMER";
    return "FALL";
  }

  function wait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  function graphql(query, attempt) {
    attempt = attempt || 0;
    return fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({ query: query })
    })
      .then(function (response) {
        if (response.status === 429 && attempt < 2) {
          return wait(1600 * (attempt + 1)).then(function () {
            return graphql(query, attempt + 1);
          });
        }
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (payload) {
        if (payload.errors && payload.errors.length) {
          throw new Error(payload.errors[0].message || "Kesalahan AniList");
        }
        return payload.data;
      });
  }

  var MEDIA_FIELDS = [
    "id",
    "title { romaji english native }",
    "format",
    "episodes",
    "coverImage { medium large }",
    "siteUrl",
    "popularity",
    "startDate { year month day }",
    "endDate { year month day }"
  ].join(" ");

  function seasonQuery() {
    return (
      "query { Page(page: 1, perPage: 50) { media(" +
      "season: " + seasonName() + ", seasonYear: " + now.getFullYear() +
      ", type: ANIME, isAdult: false, sort: POPULARITY_DESC) { " + MEDIA_FIELDS + " } } }"
    );
  }

  function dateQuery(field, years) {
    var blocks = years.map(function (year) {
      return (
        "y" + year + ": Page(page: 1, perPage: 50) { media(" +
        field + ": " + year + month + day +
        ", type: ANIME, isAdult: false, sort: POPULARITY_DESC) { " + MEDIA_FIELDS + " } }"
      );
    });

    return "query { " + blocks.join("\n") + " }";
  }

  function fetchByDate(field) {
    var chunks = [];
    for (var index = 0; index < YEARS.length; index += 6) {
      chunks.push(YEARS.slice(index, index + 6));
    }

    var collected = [];

    return chunks.reduce(function (chain, chunk) {
      return chain.then(function () {
        return wait(350).then(function () {
          return graphql(dateQuery(field, chunk));
        }).then(function (data) {
          Object.keys(data).forEach(function (key) {
            var page = data[key];
            if (page && Array.isArray(page.media)) {
              collected = collected.concat(page.media);
            }
          });
        });
      });
    }, Promise.resolve()).then(function () {
      var seen = new Set();
      return collected
        .filter(function (item) {
          if (!item || seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        })
        .sort(function (a, b) {
          return (b.popularity || 0) - (a.popularity || 0);
        });
    });
  }

  function birthdayQuery(page) {
    return (
      "query { Page(page: " + page + ", perPage: 50) { pageInfo { hasNextPage } " +
      "characters(isBirthday: true, sort: FAVOURITES_DESC) { id name { full native } " +
      "image { medium large } favourites siteUrl } } }"
    );
  }

  function load(mode) {
    if (state.cache[mode]) return Promise.resolve(state.cache[mode]);

    if (mode === "season") {
      return graphql(seasonQuery()).then(function (data) {
        return data.Page.media || [];
      });
    }

    if (mode === "premiere") {
      return fetchByDate("startDate");
    }

    if (mode === "finished") {
      return fetchByDate("endDate");
    }

    return Promise.resolve([]);
  }

  function titleOf(item, mode) {
    if (mode === "birthday") {
      return (item.name && (item.name.full || item.name.native)) || "Tanpa nama";
    }

    var title = item.title || {};
    return title.romaji || title.english || title.native || "Tanpa judul";
  }

  function formatOf(value) {
    if (!value) return "Anime";
    return String(value).replace(/_/g, " ").toLowerCase().replace(/\b\w/g, function (letter) {
      return letter.toUpperCase();
    });
  }

  function imageOf(item, mode) {
    if (mode === "birthday") {
      return (item.image && (item.image.large || item.image.medium)) || "";
    }

    return (item.coverImage && (item.coverImage.large || item.coverImage.medium)) || "";
  }

  function metaOf(item, mode) {
    if (mode === "birthday") {
      var favourites = item.favourites ? item.favourites.toLocaleString("id-ID") : "0";
      return favourites + " favorit";
    }

    var parts = [formatOf(item.format)];
    if (item.episodes) parts.push(item.episodes + " eps");

    var date = mode === "premiere" ? item.startDate : item.endDate;
    if (date && date.year) parts.push(String(date.year));

    return parts.join(" · ");
  }

  function makeCard(item, mode) {
    var link = document.createElement("a");
    link.className = "anime-card" + (mode === "birthday" ? " anime-card--character" : "");
    link.href = item.siteUrl || "#";
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    var image = document.createElement("img");
    image.className = "anime-card__cover";
    image.loading = "lazy";
    image.decoding = "async";
    image.alt = titleOf(item, mode);
    image.src = imageOf(item, mode);
    link.appendChild(image);

    var body = document.createElement("span");
    body.className = "anime-card__body";

    var title = document.createElement("span");
    title.className = "anime-card__title";
    title.textContent = titleOf(item, mode);

    var meta = document.createElement("span");
    meta.className = "anime-card__meta";
    meta.textContent = metaOf(item, mode);

    body.appendChild(title);
    body.appendChild(meta);
    link.appendChild(body);

    return link;
  }

  function render(reset) {
    var items = state.cache[state.mode] || [];
    var shown = state.shown[state.mode] || PAGE_SIZE;

    if (reset) {
      grid.textContent = "";
      shown = PAGE_SIZE;
      state.shown[state.mode] = shown;
    }

    var visible = items.slice(0, shown);

    if (reset) {
      visible.forEach(function (item) {
        grid.appendChild(makeCard(item, state.mode));
      });
    } else {
      var start = grid.children.length;
      items.slice(start, shown).forEach(function (item) {
        grid.appendChild(makeCard(item, state.mode));
      });
    }

    if (state.mode === "birthday") {
      count.textContent = items.length + " karakter";
    } else {
      count.textContent = visible.length + " dari " + items.length + " judul";
    }

    more.hidden = !(shown < items.length || (state.mode === "birthday" && state.birthdayHasNext));
    loading.hidden = true;
    error.hidden = true;
  }

  function setMode(mode) {
    if (state.loading) return;

    state.mode = mode;
    state.loading = true;
    state.shown[mode] = state.shown[mode] || PAGE_SIZE;

    tabs.forEach(function (tab) {
      var active = tab.getAttribute("data-anime-tab") === mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });

    grid.textContent = "";
    count.textContent = "";
    more.hidden = true;
    error.hidden = true;
    loading.hidden = false;
    loading.textContent = "Memuat data…";

    if (mode === "birthday" && !state.cache.birthday) {
      state.birthdayPage = 0;
      state.birthdayHasNext = true;

      graphql(birthdayQuery(1))
        .then(function (data) {
          state.cache.birthday = data.Page.characters || [];
          state.birthdayHasNext = Boolean(data.Page.pageInfo && data.Page.pageInfo.hasNextPage);
          state.birthdayPage = 1;
          state.loading = false;
          render(true);
        })
        .catch(function () {
          state.loading = false;
          loading.hidden = true;
          error.hidden = false;
        });

      return;
    }

    load(mode)
      .then(function (items) {
        state.cache[mode] = items;
        state.loading = false;
        render(true);
      })
      .catch(function () {
        state.loading = false;
        loading.hidden = true;
        error.hidden = false;
      });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      var mode = tab.getAttribute("data-anime-tab");
      if (mode && mode !== state.mode) setMode(mode);
    });
  });

  more.addEventListener("click", function () {
    if (state.mode === "birthday") {
      if (!state.birthdayHasNext || state.loading) return;

      state.loading = true;
      more.hidden = true;
      loading.hidden = false;
      loading.textContent = "Memuat karakter…";

      graphql(birthdayQuery(state.birthdayPage + 1))
        .then(function (data) {
          state.cache.birthday = state.cache.birthday.concat(data.Page.characters || []);
          state.birthdayHasNext = Boolean(data.Page.pageInfo && data.Page.pageInfo.hasNextPage);
          state.birthdayPage += 1;
          state.loading = false;
          state.shown.birthday = state.cache.birthday.length;
          render(false);
        })
        .catch(function () {
          state.loading = false;
          loading.hidden = true;
          error.hidden = false;
        });

      return;
    }

    state.shown[state.mode] = (state.shown[state.mode] || PAGE_SIZE) + PAGE_SIZE;
    render(false);
  });

  setMode("season");
})();
