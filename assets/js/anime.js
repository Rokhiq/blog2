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
    birthdayNote: false,
    loading: false,
    token: 0
  };

  var CACHE_TTL = {
    season: 6 * 60 * 60 * 1000,
    premiere: 24 * 60 * 60 * 1000,
    finished: 24 * 60 * 60 * 1000,
    birthday: 24 * 60 * 60 * 1000
  };

  function cacheKey(mode) {
    return "blog2-anime-v4:" + mode;
  }

  function readCache(mode) {
    try {
      var raw = window.localStorage.getItem(cacheKey(mode));
      if (!raw) return null;
      var entry = JSON.parse(raw);
      if (!entry || !Array.isArray(entry.items)) return null;
      return entry;
    } catch (error) {
      return null;
    }
  }

  function writeCache(mode, items, extra) {
    try {
      var entry = { savedAt: Date.now(), items: items, day: dayKey(new Date()) };
      if (extra) Object.keys(extra).forEach(function (key) { entry[key] = extra[key]; });
      window.localStorage.setItem(cacheKey(mode), JSON.stringify(entry));
    } catch (error) {}
  }

  var now = new Date();
  var month = String(now.getMonth() + 1).padStart(2, "0");
  var day = String(now.getDate()).padStart(2, "0");

  var monthNames = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  var noteLabel = app.querySelector("[data-anime-note]");

  /* AniList menghitung "hari ini" menurut JST (UTC+9). Di WIB, JST mendahului
     dua jam, jadi antara 22.00–23.59 tanggalnya berbeda. Data ulang tahun
     hanya dianggap "hari ini" kalau kedua tanggal sama; kalau tidak, pakai
     cache yang disimpan lebih awal hari itu. */
  function dayKey(date) {
    return String(date.getFullYear()) +
      String(date.getMonth() + 1).padStart(2, "0") +
      String(date.getDate()).padStart(2, "0");
  }

  function jstKey() {
    try {
      var parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(new Date());
      var value = function (type) {
        return parts.filter(function (part) { return part.type === type; })[0].value;
      };
      return value("year") + value("month") + value("day");
    } catch (error) {
      return dayKey(new Date());
    }
  }

  function daysAligned() {
    return dayKey(new Date()) === jstKey();
  }

  function formatDay(key) {
    var year = Number(key.slice(0, 4));
    var monthNumber = Number(key.slice(4, 6));
    var dayNumber = Number(key.slice(6, 8));
    return dayNumber + " " + monthNames[monthNumber - 1] + " " + year;
  }

  function updateDateLabel() {
    if (!dateLabel) return;
    var key = dayKey(new Date());
    var cached = readCache("birthday");
    var localData = state.mode === "birthday" && cached && cached.day === key &&
      Array.isArray(cached.items) && cached.items.length;
    dateLabel.textContent = localData && !daysAligned()
      ? formatDay(key)
      : "Hari ini, " + formatDay(key);
  }

  updateDateLabel();

  var clockLabel = app.querySelector("[data-anime-clock]");
  function tickAnimeClock() {
    if (!clockLabel) return;
    clockLabel.textContent = new Date().toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
  }
  tickAnimeClock();
  window.setInterval(tickAnimeClock, 1000);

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

  function still() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function tabIndex(mode) {
    var at = -1;
    tabs.forEach(function (tab, index) {
      if (tab.getAttribute("data-anime-tab") === mode) at = index;
    });
    return at;
  }

  function findTab(mode) {
    return tabs.filter(function (tab) {
      return tab.getAttribute("data-anime-tab") === mode;
    })[0];
  }

  function domTabs() {
    var strip = app.querySelector(".anime-tabs");
    return strip ? Array.prototype.slice.call(strip.children) : [];
  }

  function domIndex(mode) {
    var list = domTabs();
    for (var index = 0; index < list.length; index += 1) {
      if (list[index].getAttribute("data-anime-tab") === mode) return index;
    }
    return -1;
  }

  /* Pivot kecil memakai gerak yang sama dengan pivot besar: pita bergeser
     ke kiri, tab sebelum yang dipilih memudar lalu muncul lagi di belakang. */
  function slideTabsOut(mode) {
    var strip = app.querySelector(".anime-tabs");
    if (!strip) return { going: [], duration: 0 };
    var at = domIndex(mode);
    var current = domTabs();

    /* Hentikan transisi yang masih berjalan supaya tidak menumpuk. */
    strip.getAnimations().forEach(function (anim) { anim.cancel(); });
    tabs.forEach(function (tab) {
      tab.getAnimations().forEach(function (anim) { anim.cancel(); });
      tab.style.removeProperty("opacity");
      tab.style.removeProperty("transform");
    });
    if (at <= 0 || still() || typeof strip.animate !== "function") {
      return { going: [], duration: 0 };
    }

    /* Geser strip seperti semula; selama animasi isinya dirender di luar
       kotak supaya kata yang lewat tidak terpotong. Strip tetap bisa
       digeser saat diam. */
    var prep = window.metroPrepareStripSlide
      ? window.metroPrepareStripSlide(strip)
      : { scroll: 0, contentLeft: strip.getBoundingClientRect().left };
    var rects = current.map(function (tab) { return tab.getBoundingClientRect(); });
    var shift = prep.contentLeft - rects[at].left;
    var going = current.slice(0, at).map(function (tab) {
      return tab.getAttribute("data-anime-tab");
    });

    strip.animate([
      { transform: "translateX(" + (-prep.scroll) + "px)" },
      { transform: "translateX(" + shift + "px)" }
    ], { duration: 320, easing: "cubic-bezier(.45,0,.15,1)", fill: "forwards" });

    current.slice(0, at).forEach(function (tab) {
      tab.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 170,
        easing: "cubic-bezier(.7,0,1,.5)",
        fill: "forwards"
      });
    });

    return { going: going, duration: 320 };
  }

  function reorderTabs(mode) {
    var strip = app.querySelector(".anime-tabs");
    if (!strip) return;
    var at = tabIndex(mode);
    var desired = tabs.map(function (_, index) { return tabs[(at + index) % tabs.length]; });
    var current = domTabs();
    if (current.length === desired.length && current.every(function (tab, index) {
      return tab === desired[index];
    })) return;
    desired.forEach(function (tab) { strip.appendChild(tab); });
    /* Tab aktif selalu pertama sesudah diurutkan; kembalikan geseran strip
       supaya tidak tertinggal di posisi tab lama di ponsel. */
    strip.style.removeProperty("overflow");
    strip.scrollLeft = 0;
  }

  function animateTabsIn(going) {
    if (!going.length || still()) return;
    var strip = app.querySelector(".anime-tabs");
    if (!strip || typeof strip.animate !== "function") return;
    strip.getAnimations().forEach(function (anim) { anim.cancel(); });
    tabs.forEach(function (tab) {
      tab.getAnimations().forEach(function (anim) { anim.cancel(); });
    });
    going.forEach(function (key, index) {
      var tab = findTab(key);
      if (!tab) return;
      tab.animate([
        { transform: "translateX(" + (90 + index * 40) + "px)", opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: "translateX(0)", opacity: 1 }
      ], {
        duration: 480,
        delay: index * 30,
        easing: "cubic-bezier(.1,.9,.2,1)",
        fill: "backwards"
      });
    });
  }

  function animateOut(cards) {
    if (!cards.length || still() || typeof cards[0].animate !== "function") return 0;
    var far = Math.min(window.innerWidth * 0.6, 720);
    cards.forEach(function (card, index) {
      var step = Math.min(index, 14);
      card.animate([
        { transform: "translateX(0)", opacity: 1 },
        { transform: "translateX(" + (-far) + "px)", opacity: 0 }
      ], {
        duration: 240,
        delay: step * 12,
        easing: "cubic-bezier(.7,0,1,.5)",
        fill: "forwards"
      });
    });
    return 260 + Math.min(cards.length - 1, 14) * 12;
  }

  function animateIn(cards) {
    if (!cards.length || still() || typeof window.metroSlideIn !== "function") return;
    cards.forEach(function (card, index) {
      window.metroSlideIn(card, false, Math.min(index, 14) * 26);
    });
  }

  /* Tautan luar: kartu memakai animasi beranda yang sama — swing keluar
     lewat engsel kiri, tab baru dibuka setelahnya, lalu swing masuk cepat
     saat pengguna kembali. */
  var externalOut = null;
  var externalPending = false;
  var externalOpened = false;
  var externalReturned = false;

  function clearCardAnims(elements) {
    elements.forEach(function (el) {
      if (!el) return;
      if (typeof el.getAnimations === "function") {
        el.getAnimations().forEach(function (anim) { anim.cancel(); });
      }
      el.style.removeProperty("opacity");
      el.style.removeProperty("transform");
      el.style.removeProperty("transform-origin");
      el.style.removeProperty("overflow");
      el.style.removeProperty("backdrop-filter");
      el.style.removeProperty("-webkit-backdrop-filter");
      el.style.removeProperty("will-change");
      el.style.removeProperty("backface-visibility");
    });
  }

  /* Selama swing, kartu tidak boleh mengklip isinya sendiri atau memakai
     backdrop-filter: kombinasi overflow:hidden + blur latar membuat teks di
     tepi kartu (apalagi yang separuh di luar viewport) terlihat terpotong.
     will-change + backface-visibility menaikkan kartu ke lapisan sendiri
     supaya putaran 3D-nya tidak patah-patah seperti petak beranda. */
  function armCardHinge(card) {
    card.style.transformOrigin = "0 0";
    card.style.overflow = "visible";
    card.style.backdropFilter = "none";
    card.style.webkitBackdropFilter = "none";
    card.style.willChange = "transform, opacity";
    card.style.backfaceVisibility = "hidden";
  }

  function disarmCardHinge(card) {
    card.style.removeProperty("transform-origin");
    card.style.removeProperty("overflow");
    card.style.removeProperty("backdrop-filter");
    card.style.removeProperty("-webkit-backdrop-filter");
    card.style.removeProperty("will-change");
    card.style.removeProperty("backface-visibility");
  }

  /* Bagian "kepala" halaman yang ikut berayun keluar/masuk: pita pivot di
     atas, judul, pita tab, dan tanggal. Di beranda seluruh layar memang
     dikosongkan saat tautan luar ditekan, jadi di sini pun begitu. */
  function chromeEls() {
    var els = [document.querySelector(".pivot")];
    [".anime-title", ".anime-tabs", ".anime-date"].forEach(function (selector) {
      els.push(app.querySelector(selector));
    });
    return els.filter(Boolean);
  }

  /* Elemen kecil di luar grid yang ikut memudar saat keluar: hitungan,
     catatan, tombol muat, status memuat, dan pesan galat. */
  function extraEls() {
    return [count, noteLabel, more, loading, error].filter(function (el) {
      return el && !el.hidden;
    });
  }

  /* Saat kembali, kepala halaman masuk dengan irama judul beranda:
     gelombang 0,35s / 0,55s / 0,6s / 0,85s, durasi 0,7–0,8s, geser -18/-24px.
     Pita pivot hanya memudar — kalau ikut digeser dari -18px huruf pertamanya
     terpotong di tepi kiri selama hampir satu detik. */
  var CHROME_IN_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

  function chromeWaveIn(elements, delay, duration, shift) {
    elements.filter(Boolean).forEach(function (el) {
      el.getAnimations().forEach(function (anim) { anim.cancel(); });
      el.animate([
        { opacity: 0, transform: shift ? "translate3d(" + shift + "px, 0, 0)" : "none" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" }
      ], {
        duration: duration || 700,
        delay: delay,
        easing: CHROME_IN_EASE,
        fill: "backwards"
      });
    });
  }

  function replayChromeIn() {
    if (still() || typeof Element.prototype.animate !== "function") return;
    chromeWaveIn([document.querySelector(".pivot")], 350, 700, 0);
    chromeWaveIn([app.querySelector(".anime-title")], 550, 800, -24);
    chromeWaveIn([app.querySelector(".anime-tabs")], 600);
    chromeWaveIn([app.querySelector(".anime-date")], 850);
    chromeWaveIn(extraEls(), 850);
  }

  /* Visibilitas untuk animasi masuk, mengikuti measure() beranda: di ponsel
     ada toleransi dua petak kecil, di desktop hanya yang di viewport. */
  var CARD_CELL = 96;
  function nearerCards(cards, rects) {
    var mobile = window.innerWidth < 720;
    return cards.filter(function (card) {
      var rect = rects.get(card);
      if (mobile) {
        return rect.bottom >= -CARD_CELL * 2 &&
          rect.top < window.innerHeight + CARD_CELL * 2 &&
          rect.right >= 0 && rect.left < window.innerWidth;
      }
      return rect.bottom >= 0 && rect.top < window.innerHeight &&
        rect.right >= 0 && rect.left < window.innerWidth;
    });
  }

  function scatterCards(hold) {
    var cards = Array.prototype.slice.call(grid.children);
    /* Kepala halaman dan elemen kecil memakai gerak judul beranda; kartu
       memakai gerak petak. Urutannya judul dulu, lalu elemen kecil. */
    var titles = chromeEls().concat(extraEls());
    if (!cards.length) return Promise.resolve();

    clearCardAnims(cards.concat(titles));
    if (still() || typeof cards[0].animate !== "function") {
      if (!hold) clearCardAnims(cards.concat(titles));
      return Promise.resolve();
    }

    /* Sama persis dengan beranda: mesin ayun bersama di metro.js. Tidak ada
       lagi salinan rumus di berkas ini, jadi geraknya tidak bisa menyimpang. */
    var anims = window.metroSwingOut(cards, {
      cell: CARD_CELL,
      step: 33,
      cap: 10,
      prepare: armCardHinge
    }).concat(window.metroSwingChromeOut(titles));

    return Promise.all(anims.map(function (anim) {
      return anim.finished.catch(function () {});
    })).then(function () {
      if (hold) {
        externalOut = anims;
        return;
      }
      anims.forEach(function (anim) { anim.cancel(); });
      clearCardAnims(cards.concat(titles));
    });
  }

  function replayCardsIn(cards) {
    if (!cards.length || still() || typeof cards[0].animate !== "function") return;

    /* Kembali dari tautan luar memakai jalur cepat mesin ayun bersama,
       persis metroReplayIntro(true, true) di beranda. */
    clearCardAnims(cards);
    var rects = new Map(cards.map(function (card) {
      return [card, card.getBoundingClientRect()];
    }));
    var near = nearerCards(cards, rects);

    cards.forEach(function (card) {
      card.style.opacity = "1";
    });
    window.metroSwingIn(near, {
      cell: CARD_CELL,
      offset: 40,
      prepare: armCardHinge,
      finish: function (card, anim) {
        card.style.opacity = "1";
        card.style.transform = "none";
        disarmCardHinge(card);
        anim.cancel();
      }
    });
  }

  function restoreExternalCards() {
    if (externalOut) {
      externalOut.forEach(function (anim) {
        try { anim.cancel(); } catch (error) {}
      });
      externalOut = null;
    }
    var cards = Array.prototype.slice.call(grid.children);
    /* Bersihkan semua yang sempat dianimasikan: kartu, kepala halaman,
       dan elemen kecil, lalu putar ulang masuknya seperti beranda. */
    clearCardAnims(cards.concat(chromeEls(), extraEls()));
    cards.forEach(function (card) { card.style.opacity = "1"; });
    replayCardsIn(cards);
    replayChromeIn();
  }

  function detachExternalListeners() {
    window.removeEventListener("focus", onExternalFocus);
    document.removeEventListener("visibilitychange", onExternalVisible);
  }

  function tryRestoreExternal() {
    if (!externalPending || !externalOpened || !externalReturned) return;
    externalPending = false;
    detachExternalListeners();
    restoreExternalCards();
  }

  function markExternalReturned() {
    externalReturned = true;
    tryRestoreExternal();
  }

  function onExternalFocus() {
    markExternalReturned();
  }

  function onExternalVisible() {
    if (!document.hidden) markExternalReturned();
  }

  grid.addEventListener("click", function (event) {
    if (!event.target || typeof event.target.closest !== "function") return;
    var link = event.target.closest("a.anime-card");
    if (!link || event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (link.target !== "_blank") return;
    if (externalPending) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    /* Pasang pendengar sebelum animasi keluar selesai, seperti di beranda:
       kalau pengguna kembali cepat, kartu selalu dipulihkan. */
    externalPending = true;
    externalOpened = false;
    externalReturned = false;
    window.addEventListener("focus", onExternalFocus);
    document.addEventListener("visibilitychange", onExternalVisible);

    function openExternal() {
      externalOpened = true;
      externalReturned = false;
      if (!document.contains(link)) {
        externalPending = false;
        detachExternalListeners();
        externalOut = null;
        return;
      }
      var opened = null;
      try {
        opened = window.open(link.href, "_blank");
      } catch (error) {
        opened = null;
      }
      if (opened) {
        try { opened.opener = null; } catch (error) {}
      } else {
        window.location.href = link.href;
        return;
      }
      tryRestoreExternal();
    }

    scatterCards(true).then(openExternal, openExternal);
  });

  window.addEventListener("pageshow", function (event) {
    if (!event.persisted || !externalPending) return;
    externalOpened = true;
    markExternalReturned();
  });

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

  function airingScheduleQuery() {
    var today = new Date();
    var start = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0);
    var end = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59);

    return (
      "query { Page(page: 1, perPage: 50) { airingSchedules(" +
      "airingAt_greater: " + Math.floor(start.getTime() / 1000) + ", " +
      "airingAt_lesser: " + Math.floor(end.getTime() / 1000) + ", " +
      "sort: TIME_DESC) { airingAt episode media { id " +
      "title { romaji english native } format episodes siteUrl popularity isAdult " +
      "coverImage { medium large } } } } }"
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

    return Promise.all(chunks.map(function (chunk) {
      return graphql(dateQuery(field, chunk)).then(function (data) {
        var found = [];
        Object.keys(data).forEach(function (key) {
          var page = data[key];
          if (page && Array.isArray(page.media)) {
            found = found.concat(page.media);
          }
        });
        return found;
      });
    })).then(function (groups) {
      var collected = [];
      groups.forEach(function (group) { collected = collected.concat(group); });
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
      "characters(isBirthday: true, sort: FAVOURITES_DESC) { id name { first middle last full native } " +
      "image { medium large } favourites siteUrl } } }"
    );
  }

  function fetchMode(mode) {
    if (state.cache[mode]) return Promise.resolve(state.cache[mode]);

    if (mode === "season") {
      return graphql(airingScheduleQuery()).then(function (data) {
        var schedules = ((data.Page || {}).airingSchedules) || [];
        var seen = new Set();
        var items = schedules.filter(function (schedule) {
          if (!schedule.media || schedule.media.isAdult || seen.has(schedule.media.id)) return false;
          seen.add(schedule.media.id);
          return true;
        }).map(function (schedule) {
          var media = schedule.media;
          media._airingAt = schedule.airingAt;
          media._episode = schedule.episode;
          return media;
        });

        /* Jam tayang memakai waktu lokal pengguna. Yang belum tayang di depan
           (berurutan dari yang terdekat), yang sudah tayang di belakang. */
        var stamp = Math.floor(Date.now() / 1000);
        var upcoming = items.filter(function (item) {
          return item._airingAt > stamp;
        }).sort(function (a, b) { return a._airingAt - b._airingAt; });
        var aired = items.filter(function (item) {
          return item._airingAt <= stamp;
        }).sort(function (a, b) { return b._airingAt - a._airingAt; });

        return upcoming.concat(aired);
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

  /* Data lama langsung dipakai supaya tab terasa instan; penyegaran berjalan
     di belakang tanpa menahan tampilan. */
  function load(mode) {
    if (state.cache[mode]) return Promise.resolve(state.cache[mode]);

    var local = dayKey(new Date());
    var cached = readCache(mode);
    var usable = cached && cached.day === local && Array.isArray(cached.items);

    /* Cache dari hari lain jangan dipakai: tanggal tayang perdana/tamat
       berubah setiap hari, jadi data kemarin hari ini sudah salah. */
    if (usable) {
      state.cache[mode] = cached.items;
      if (Date.now() - cached.savedAt < CACHE_TTL[mode]) {
        return Promise.resolve(cached.items);
      }
      var token = state.token;
      fetchMode(mode).then(function (items) {
        if (token !== state.token) return;
        state.cache[mode] = items;
        writeCache(mode, items);
        if (state.mode === mode) render(true);
      }).catch(function () {});
      return Promise.resolve(cached.items);
    }

    return fetchMode(mode).then(function (items) {
      state.cache[mode] = items;
      writeCache(mode, items);
      return items;
    });
  }

  function loadBirthday() {
    var local = dayKey(new Date());
    var aligned = daysAligned();
    var cached = readCache("birthday");
    var usable = cached && cached.day === local && Array.isArray(cached.items);

    if (usable) {
      state.birthdayNote = false;
      state.cache.birthday = cached.items;
      state.birthdayPage = cached.page || 1;
      state.birthdayHasNext = cached.hasNext !== false;
      if (aligned && Date.now() - cached.savedAt > CACHE_TTL.birthday) {
        var token = state.token;
        graphql(birthdayQuery(1)).then(function (data) {
          if (token !== state.token) return;
          var items = data.Page.characters || [];
          state.cache.birthday = items;
          state.birthdayPage = 1;
          state.birthdayHasNext = Boolean(data.Page.pageInfo && data.Page.pageInfo.hasNextPage);
          writeCache("birthday", items, {
            page: 1, hasNext: state.birthdayHasNext, day: local
          });
          if (state.mode === "birthday") render(true);
        }).catch(function () {});
      }
      return Promise.resolve(cached.items);
    }

    /* JST sudah berganti hari tapi cache lokal belum ada: jangan ambil data
       AniList yang sebenarnya untuk tanggal besok. */
    if (!aligned) {
      state.birthdayNote = true;
      state.cache.birthday = [];
      state.birthdayPage = 0;
      state.birthdayHasNext = false;
      return Promise.resolve([]);
    }

    return graphql(birthdayQuery(1)).then(function (data) {
      var items = data.Page.characters || [];
      state.birthdayNote = false;
      state.cache.birthday = items;
      state.birthdayPage = 1;
      state.birthdayHasNext = Boolean(data.Page.pageInfo && data.Page.pageInfo.hasNextPage);
      writeCache("birthday", items, {
        page: 1, hasNext: state.birthdayHasNext, day: local
      });
      return items;
    });
  }

  function titleOf(item, mode) {
    if (mode === "birthday") {
      var name = item.name || {};
      /* AniList menyimpan nama Barat (Chino Kafuu). Untuk ulang tahun,
         susun ulang jadi urutan Jepang:家族 → nama depan. */
      if (name.last) {
        var first = [name.last, name.first, name.middle]
          .filter(function (part) { return part; }).join(" ");
        return first;
      }
      return name.full || name.native || "Tanpa nama";
    }

    var title = item.title || {};
    return title.english || title.romaji || title.native || "Tanpa judul";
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

    if (mode === "season" && item._airingAt) {
      var time = new Date(item._airingAt * 1000).toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      });
      return "Tayang pukul " + time + (item._episode ? " · Eps " + item._episode : "");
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
    link.href = item.siteUrl ||
      (item.id ? "https://anilist.co/" +
        (mode === "birthday" ? "character/" : "anime/") + item.id : "#");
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
    var added = [];

    if (reset) {
      visible.forEach(function (item) {
        var card = makeCard(item, state.mode);
        grid.appendChild(card);
        added.push(card);
      });
    } else {
      var start = grid.children.length;
      items.slice(start, shown).forEach(function (item) {
        var card = makeCard(item, state.mode);
        grid.appendChild(card);
        added.push(card);
      });
    }

    animateIn(added);

    if (state.mode === "birthday") {
      if (state.birthdayNote) {
        count.textContent = "Belum tersedia untuk " + formatDay(dayKey(new Date()));
      } else {
        count.textContent = items.length + " karakter";
      }
    } else {
      count.textContent = visible.length + " dari " + items.length + " judul";
    }

    if (noteLabel) {
      noteLabel.hidden = !(state.mode === "birthday" && state.birthdayNote);
      if (!noteLabel.hidden) {
        noteLabel.textContent = "Data ulang tahun AniList memakai tanggal JST. Data " + formatDay(dayKey(new Date())) + " hanya tersedia jika halaman dibuka sebelum pukul 22.00 WIB.";
      }
    }

    more.hidden = !(shown < items.length || (state.mode === "birthday" && state.birthdayHasNext));
    loading.hidden = true;
    error.hidden = true;
  }

  async function setMode(mode) {
    var token = ++state.token;
    var dataPromise = mode === "birthday" ? loadBirthday() : load(mode);

    var cardOut = animateOut(Array.prototype.slice.call(grid.children));
    var tabOut = slideTabsOut(mode);
    var outMs = Math.max(cardOut, tabOut.duration);

    state.mode = mode;
    updateDateLabel();
    state.shown[mode] = state.shown[mode] || PAGE_SIZE;

    tabs.forEach(function (tab) {
      var active = tab.getAttribute("data-anime-tab") === mode;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (outMs) await wait(outMs);
    if (token !== state.token) return;

    /* Pita tab baru diurutkan setelah geseran keluar selesai. Kalau DOM
       diurutkan lebih awal, label langsung bertukar tempat sebelum animasi
       berjalan — itu yang terlihat seperti tersendat. Transform pita
       dilepas di frame yang sama supaya posisi tab sesudah yang dipilih
       tidak melompat. */
    var strip = app.querySelector(".anime-tabs");
    if (strip) {
      strip.getAnimations().forEach(function (anim) { anim.cancel(); });
    }
    reorderTabs(mode);
    animateTabsIn(tabOut.going);
    grid.textContent = "";
    count.textContent = "";
    more.hidden = true;
    error.hidden = true;
    loading.hidden = false;
    loading.textContent = "Memuat data…";

    try {
      await dataPromise;
      if (token !== state.token) return;
      reorderTabs(mode);
      render(true);
    } catch (error) {
      if (token !== state.token) return;
      loading.hidden = true;
      error.hidden = false;
    }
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
