(function () {
  "use strict";

  var root = document.documentElement;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Pola balik live tile di ponsel: sudut kunci yang meniru gerak WP 8.1.
     Sisi berganti tepat saat petak tegak lurus (-90°). Ekornya sengaja
     mendekati -180° satu arah saja — pantulan di ujung bikin bayangan/getar
     karena dua wajah sempat saling mendekat sebelum animasi ditutup. */
  var FLIP_PATTERNS = [
    /* Berat: pelan di awal, meluncur melewati -90°, lalu pelan berhenti. */
    [[0, 0], [20, -16], [45, -38], [70, -58], [95, -92], [120, -110],
     [140, -132], [160, -146], [185, -160], [210, -172], [235, -177],
     [265, -179], [300, -179.6], [335, -179.9], [370, -180],
     [410, -180], [450, -180], [490, -180], [530, -180], [570, -180],
     [610, -180], [645, -180], [675, -180], [715, -180], [760, -180],
     [820, -180], [880, -180], [940, -180], [1000, -180], [1060, -180],
     [1110, -180], [1150, -180]],
    /* Ringan: miring ke belakang dulu, lalu berbalik dan mendarat. */
    [[0, 0], [18, 15], [36, 22], [60, 27], [85, 29], [115, 30], [135, 28],
     [155, 24], [180, 15], [205, 3], [225, 0], [255, -34], [285, -60],
     [305, -88], [330, -132], [350, -152], [368, -167], [395, -176],
     [430, -179], [490, -180], [550, -180], [610, -180]],
    /* Pendek: langsung balik, ekor paling cepat. */
    [[0, 0], [30, -24], [60, -52], [90, -80], [120, -108], [150, -140],
     [180, -166], [210, -176], [240, -179], [280, -180],
     [320, -180], [360, -180], [400, -180], [440, -180], [480, -180]]
  ];

  if (!document.body.classList.contains("is-home")) root.classList.remove("wall-pending");

  /* Pivot: teks bagian masuk memakai engsel kiri yang sama dengan petak. */
  function playPivotIntro(scope) {
    var items = Array.prototype.slice.call(
      (scope || document).querySelectorAll(".pivot__item")
    );
    if (!items.length) return;

    items.forEach(function (item) {
      item.getAnimations().forEach(function (anim) { anim.cancel(); });
    });

    function clear(item) {
      item.style.removeProperty("opacity");
      item.style.removeProperty("transform");
      item.style.removeProperty("transform-origin");
    }

    if (reduceMotion || typeof items[0].animate !== "function") {
      items.forEach(clear);
      return;
    }

    items.forEach(function (item, index) {
      var rect = item.getBoundingClientRect();
      var w = window.innerWidth;
      var distance = Math.max(900, w * 2);
      var origin = (w / 2 - rect.left) + "px " + (window.innerHeight / 2 - rect.top) + "px";

      function at(deg, opacity) {
        return {
          transformOrigin: origin,
          transform: "perspective(" + distance + "px) translateX(" + (-w / 2) + "px) " +
            "rotateY(" + deg + "deg) translateX(" + (w / 2) + "px)",
          opacity: opacity
        };
      }

      item.style.transformOrigin = origin;
      var anim = item.animate([
        at(80, 0),
        { opacity: 1, offset: 0.2 },
        at(0, 1)
      ], {
        duration: 520,
        delay: index * 55,
        easing: "cubic-bezier(0.1, 0.9, 0.2, 1)",
        fill: "both"
      });
      anim.finished.then(function () {
        clear(item);
        anim.cancel();
      }, function () { clear(item); });
    });
  }

  window.metroReplayPivot = playPivotIntro;
  playPivotIntro();
  playContentBlocks(document);

  /* Tautan keluar (target _blank): kinematika luarnya sama dengan yang
     sudah hidup — beranda di bawah .start memakai scatterHome (hinge
     mengikuti posisi petak), selain itu memakai blok konten pagina. */
  document.addEventListener("click", function (event) {
    var link = event.target.closest("a[target='_blank']");
    if (!link || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var isHomeTile = link.closest(".start a.tile");
    var isAnimeCard = link.closest(".anime-card");
    if (isAnimeCard) return; /* anime.js yang menangani tab barunya sendiri */
    if (reduceMotion || typeof Element.prototype.animate !== "function") return;

    var hasScatter = isHomeTile && window.metroScatterHome;
    var hasContent = !isHomeTile && window.metroHingeOut && typeof window.metroHingeOut === "function";
    if (!hasScatter && !hasContent) return;

    event.preventDefault();
    event.stopPropagation();

    /* Pasang pendengar segera, bukan setelah animasi keluar selesai. Kalau
       pengguna kembali lebih cepat dari durasi scatter, focus event lama
       hilang dan petak tetap tak terlihat. */
    var returned = false;
    var opened = false;

    function tryRestore() {
      if (!returned) return;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      if (window.metroRestoreHome) {
        var homeRestore = window.metroRestoreHome;
        window.metroRestoreHome = null;
        homeRestore();
      } else if (window.metroRestoreContent) {
        var contentRestore = window.metroRestoreContent;
        window.metroRestoreContent = null;
        contentRestore();
      }
    }

    function onFocus() {
      returned = true;
      tryRestore();
    }

    function onVisible() {
      if (document.hidden) return;
      returned = true;
      tryRestore();
    }

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);

    function open() {
      if (opened) return;
      opened = true;
      var win = null;
      try {
        win = window.open(link.href, "_blank");
      } catch (error) {
        win = null;
      }
      if (win) {
        try { win.opener = null; } catch (error) {}
      } else {
        window.location.href = link.href;
      }
    }

    if (hasScatter) {
      window.metroScatterHome(true).then(function () {
        open();
        tryRestore();
      }, function () {
        open();
        tryRestore();
      });
    } else if (hasContent) {
      window.metroHingeOut(document.getElementById("main") || document);
      window.setTimeout(function () {
        open();
        tryRestore();
      }, 300);
    }
  });

  /* Pindah tab ala pivot Windows Phone:
     yang lama geser ke kiri, tab di depannya memudar dan putar ke belakang;
     halaman baru muncul dengan tab yang berputar masuk dari kanan. */
  function pivotLabel(el) {
    return (el.textContent || "").replace(/\d+$/, "").trim();
  }

  /* Satu "blok" konten: butir daftar, paragraf, tag, dan seterusnya —
     bukan seluruh daftar sekaligus. */
  function contentBlocks(scope) {
    var selector = ".list__item, .coretan-list > *, .pagination > *, " +
      ".tag-chip, .post > *, .coretan-single > *, .prose > *, " +
      ".pivot-lead, .page-head, .search-field, .search-results > *";
    var found = Array.prototype.slice.call(
      (scope || document).querySelectorAll(selector)
    );
    var blocks = found.filter(function (el) {
      return !found.some(function (other) {
        return other !== el && el.contains(other);
      });
    });
    if (!blocks.length) {
      blocks = Array.prototype.slice.call(
        (scope || document).querySelectorAll(".app-main > :not(.pivot)")
      );
    }
    blocks.sort(function (a, b) {
      var ra = a.getBoundingClientRect();
      var rb = b.getBoundingClientRect();
      return ra.top - rb.top || ra.left - rb.left;
    });
    return blocks;
  }

  /* Blok konten masuk dengan hinge yang sama seperti petak: engsel di kiri
     layar, berputar dari 80°, satu blok menyusul blok lain. */
  function playContentBlocks(scope) {
    if (reduceMotion || typeof Element.prototype.animate !== "function") return;
    var blocks = contentBlocks(scope);
    if (!blocks.length) return;

    var w = window.innerWidth;
    var distance = Math.max(900, w * 2);

    blocks.forEach(function (el, i) {
      var rect = el.getBoundingClientRect();
      var origin = (w / 2 - rect.left) + "px " +
        (window.innerHeight / 2 - rect.top) + "px";

      function at(deg, opacity) {
        return {
          transformOrigin: origin,
          transform: "perspective(" + distance + "px) translateX(" + (-w / 2) + "px) " +
            "rotateY(" + deg + "deg) translateX(" + (w / 2) + "px)",
          opacity: opacity
        };
      }

      var step = Math.min(i, 14);
      el.animate([at(80, 0), { opacity: 1, offset: 0.2 }, at(0, 1)], {
        duration: 520,
        delay: 50 + step * 26,
        easing: "cubic-bezier(.1,.9,.2,1)",
        fill: "backwards"
      });
    });
  }

  window.metroPlayContent = playContentBlocks;

  /* Beranda ditekan: seluruh halaman dibalik keluar lewat engsel kiri.
     Dipakai juga untuk tautan keluar di halaman non-beranda; saat kembali,
     metro.js memainkan ulang bloknya seperti di beranda. */
  window.metroHingeOut = function (scope) {
    var blocks = contentBlocks(scope).concat(
      Array.prototype.slice.call((scope || document).querySelectorAll(".pivot__item"))
    );
    if (reduceMotion || typeof Element.prototype.animate !== "function") return;
    var w = window.innerWidth;
    var distance = Math.max(900, w * 2);
    var anims = blocks.map(function (el, i) {
      var rect = el.getBoundingClientRect();
      var origin = (w / 2 - rect.left) + "px " + (window.innerHeight / 2 - rect.top) + "px";
      function at(deg, opacity) {
        return {
          transformOrigin: origin,
          transform: "perspective(" + distance + "px) translateX(" + (-w / 2) + "px) " +
            "rotateY(" + deg + "deg) translateX(" + (w / 2) + "px)",
          opacity: opacity
        };
      }
      return el.animate([at(0, 1), at(-50, 0)], {
        duration: 260,
        delay: Math.min(i, 12) * 12,
        easing: "cubic-bezier(.7,0,1,.5)",
        fill: "forwards"
      });
    });

    window.metroRestoreContent = function () {
      anims.forEach(function (anim) {
        try { anim.cancel(); } catch (error) {}
      });
      blocks.forEach(function (el) {
        el.style.removeProperty("opacity");
        el.style.removeProperty("transform");
        el.style.removeProperty("transform-origin");
      });
      window.metroRestoreContent = null;
      playContentBlocks(scope);
      if (window.metroReplayPivot) window.metroReplayPivot(scope);
    };
  };

  /* Satu mesin ayun untuk semua halaman. Beranda dan halaman lain memanggil
     fungsi yang sama, jadi geraknya tidak bisa lagi menyimpang: engsel 30%
     di kiri panggung, 0 → -32 derajat dalam 150ms, jeda merambat dari
     kanan-bawah; masuk dari 72 derajat / skala 0,96 dalam 520ms. */
  var swingEaseOut = "cubic-bezier(.45,0,1,1)";
  var swingEaseIn = "cubic-bezier(0.1, 0.9, 0.2, 1)";

  function swingStage(stage) {
    var el = stage || document.getElementById("main") || document.body;
    return el.getBoundingClientRect();
  }

  function swingRect(rect, box, angle, scale, hinge, perspective) {
    var viewX = box.left + box.width / 2;
    var viewY = window.innerHeight / 2;
    return "translate(" + (viewX - rect.left) + "px," + (viewY - rect.top) + "px) " +
      "perspective(" + perspective + "px) " +
      "translate(" + (rect.left - viewX) + "px," + (rect.top - viewY) + "px) " +
      "translate(" + (hinge - rect.left) + "px,0) rotateY(" + angle + "deg) " +
      "translate(" + (rect.left - hinge) + "px,0) scale(" + scale + ")";
  }

  /* Jeda per elemen: jarak diagonal dari kanan-bawah dalam satuan sel.
     Rumus inilah yang membuat petak beranda tidak pernah bergerak serentak;
     halaman lain memakai rumus yang sama supaya rambatannya identik. */
  function swingDelays(items, rects, box, cell, step, cap) {
    var bottom = window.innerHeight;
    items.forEach(function (el) {
      bottom = Math.max(bottom, Math.min(rects.get(el).bottom, window.innerHeight));
    });
    return items.map(function (el) {
      var rect = rects.get(el);
      var reach = (bottom - Math.min(rect.bottom, window.innerHeight)) / cell +
        (box.right - rect.right) / cell * 0.6;
      return Math.min(Math.max(0, reach), cap) * step;
    });
  }

  window.metroSwingOut = function (items, options) {
    var opts = options || {};
    if (!items.length) return [];
    var box = swingStage(opts.stage);
    var cell = opts.cell || 96;
    var step = opts.step == null ? 33 : opts.step;
    var cap = opts.cap == null ? 10 : opts.cap;
    var rects = new Map(items.map(function (el) {
      return [el, el.getBoundingClientRect()];
    }));
    var delays = swingDelays(items, rects, box, cell, step, cap);
    var hinge = box.left - box.width * 0.3;
    var perspective = Math.max(420, box.width);

    return items.map(function (el, index) {
      var rect = rects.get(el);
      if (opts.prepare) opts.prepare(el, rect);
      el.style.transformOrigin = "0 0";
      return el.animate([
        { transform: swingRect(rect, box, 0, 1, hinge, perspective), opacity: 1 },
        { transform: swingRect(rect, box, -16, 1, hinge, perspective), opacity: 0.75, offset: 0.55 },
        { transform: swingRect(rect, box, -32, 1, hinge, perspective), opacity: 0 }
      ], {
        duration: 150,
        delay: delays[index],
        easing: swingEaseOut,
        fill: "forwards"
      });
    });
  };

  window.metroSwingIn = function (items, options) {
    var opts = options || {};
    if (!items.length) return [];
    var box = swingStage(opts.stage);
    var cell = opts.cell || 96;
    var step = opts.step == null ? 22 : opts.step;
    var cap = opts.cap == null ? 8 : opts.cap;
    var rects = new Map(items.map(function (el) {
      return [el, el.getBoundingClientRect()];
    }));
    var delays = swingDelays(items, rects, box, cell, step, cap);
    /* Halaman dengan kepala tinggi (mis. anime) punya baris pertama yang
       lebih dekat ke lipatan layar, sehingga rambatan jedanya terasa lebih
       pendek daripada beranda. Offset menggeser seluruh gelombang tanpa
       mengubah urutannya; batasnya tetap cap × step. */
    if (opts.offset) {
      delays = delays.map(function (delay) {
        return Math.min(delay + opts.offset, cap * step);
      });
    }
    var hinge = box.left - 16;
    var perspective = Math.max(460, box.width * 1.1);

    return items.map(function (el, index) {
      var rect = rects.get(el);
      if (opts.prepare) opts.prepare(el, rect);
      el.style.transformOrigin = "0 0";
      var anim = el.animate([
        { transform: swingRect(rect, box, 72, 0.96, hinge, perspective), opacity: 0 },
        { opacity: 1, offset: 0.12 },
        { transform: swingRect(rect, box, 0, 1, hinge, perspective), opacity: 1 }
      ], {
        duration: 520,
        delay: delays[index],
        easing: swingEaseIn,
        fill: "both"
      });
      if (opts.finish) {
        anim.finished.then(function () { opts.finish(el, anim); },
          function () { opts.finish(el, anim); });
      }
      return anim;
    });
  };

  /* Judul/blok keluar: memudar dan bergeser 28px ke kiri, satu menyusul
     yang lain — gerak judul kelompok beranda. */
  window.metroSwingChromeOut = function (elements) {
    if (!elements.length) return [];
    return elements.map(function (el, i) {
      el.style.transformOrigin = "0 50%";
      return el.animate([
        { opacity: 1, transform: "translateX(0)" },
        { opacity: 0, transform: "translateX(-28px)" }
      ], { duration: 180, delay: i * 35, easing: swingEaseOut, fill: "forwards" });
    });
  };

  /* Pindah tab: konten geser masuk dari kanan seperti sebelumnya. */
  function slideContentBlocks(scope, reverse) {
    if (reduceMotion || typeof Element.prototype.animate !== "function") return;
    var blocks = contentBlocks(scope);
    if (!blocks.length) return;
    var far = Math.min(window.innerWidth * 0.6, 720) * (reverse ? -1 : 1);
    blocks.forEach(function (el, i) {
      window.metroSlideIn(el, reverse, Math.min(i, 14) * 18);
    });
  }

  /* Satu elemen masuk dengan gerak yang sama dengan blok konten. Dipakai
     untuk kartu embed yang muncul belakangan setelah isi halaman tampil. */
  window.metroSlideIn = function (el, reverse, delay) {
    if (!el || reduceMotion || typeof el.animate !== "function") return;
    var far = Math.min(window.innerWidth * 0.6, 720) * (reverse ? -1 : 1);
    el.animate([
      { transform: "translateX(" + far + "px)", opacity: 0 },
      { opacity: 1, offset: 0.3 },
      { transform: "translateX(0)", opacity: 1 }
    ], {
      duration: 560,
      delay: delay || 0,
      easing: "cubic-bezier(.1,.9,.2,1)",
      fill: "backwards"
    });
  };

  window.metroSlideContent = slideContentBlocks;

  /* Buka esai/coretan dari daftar: isi lama geser keluar ke kiri,
     lalu isi baru masuk dari kanan — gerak yang sama dengan pindah tab. */
  window.metroContentOut = function (scope, reverse) {
    if (reduceMotion || typeof Element.prototype.animate !== "function") {
      return { duration: 0 };
    }
    var blocks = contentBlocks(scope);
    if (!blocks.length) return { duration: 0 };
    var far = Math.min(window.innerWidth * 0.6, 720) * (reverse ? -1 : 1);
    blocks.forEach(function (el, i) {
      var step = Math.min(i, 14);
      el.animate([
        { transform: "translateX(0)", opacity: 1 },
        { transform: "translateX(" + (-far) + "px)", opacity: 0 }
      ], {
        duration: 260,
        delay: step * 12,
        easing: "cubic-bezier(.7,0,1,.5)",
        fill: "forwards"
      });
    });
    return { duration: 260 + Math.min(blocks.length - 1, 14) * 12 };
  };

  /* Strip yang bisa digeser tetap harus merender isinya di luar kotak selama
     animasi. scrollLeft disimpan untuk mengimbangi lompatan saat overflow
     dilepas; paddingLeft jadi titik tujuan kata yang diklik. */
  window.metroPrepareStripSlide = function (strip) {
    var scroll = strip.scrollLeft || 0;
    var pad = parseFloat(getComputedStyle(strip).paddingLeft) || 0;
    strip.style.overflow = "visible";
    return { scroll: scroll, contentLeft: strip.getBoundingClientRect().left + pad };
  };

  window.metroPivotOut = function (strip, at) {
    var items = Array.prototype.slice.call(strip.querySelectorAll(".pivot__item"));
    if (at <= 0 || !items[at]) return { going: [], duration: 0 };
    var going = items.slice(0, at).map(pivotLabel);
    if (reduceMotion || typeof strip.animate !== "function") {
      return { going: going, duration: 0 };
    }
    var prep = window.metroPrepareStripSlide(strip);
    var rects = items.map(function (el) { return el.getBoundingClientRect(); });
    var shift = prep.contentLeft - rects[at].left;
    var bright = getComputedStyle(items[0]).color;
    var dim = getComputedStyle(items[at]).color;
    strip.animate([
      { transform: "translateX(" + (-prep.scroll) + "px)" },
      { transform: "translateX(" + shift + "px)" }
    ], { duration: 320, easing: "cubic-bezier(.45,0,.15,1)", fill: "forwards" });
    items[at].animate([{ color: dim }, { color: bright }], {
      duration: 260, easing: "ease-in-out", fill: "forwards"
    });
    items.slice(0, at).forEach(function (el) {
      el.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 170, easing: "cubic-bezier(.7,0,1,.5)", fill: "forwards"
      });
    });

    /* Isi yang sedang tampil ikut bergeser ke kiri, lalu disambung isi baru. */
    var far = Math.min(window.innerWidth * 0.6, 720);
    contentBlocks(strip.parentElement).forEach(function (el, i) {
      var step = Math.min(i, 14);
      el.animate([
        { transform: "translateX(0)", opacity: 1 },
        { transform: "translateX(" + (-far) + "px)", opacity: 0 }
      ], {
        duration: 260,
        delay: step * 12,
        easing: "cubic-bezier(.7,0,1,.5)",
        fill: "forwards"
      });
    });

    return { going: going, duration: 320 };
  };

  window.metroPivotIn = function (scope, going) {
    var strip = (scope || document).querySelector(".pivot");
    if (!strip || reduceMotion || typeof strip.animate !== "function") return;
    var items = Array.prototype.slice.call(strip.querySelectorAll(".pivot__item"));
    var entering = items.filter(function (el) { return going.indexOf(pivotLabel(el)) !== -1; });
    if (!entering.length) entering = items.slice(1);

    entering.forEach(function (el, i) {
      el.animate([
        { transform: "translateX(" + (90 + i * 40) + "px)", opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { transform: "translateX(0)", opacity: 1 }
      ], { duration: 480, delay: i * 30, easing: "cubic-bezier(.1,.9,.2,1)", fill: "backwards" });
    });

    slideContentBlocks(scope);
  };

  var tileColors = [
    "#d911d9", "#0050ef", "#00aba9", "#008a00", "#fa6800",
    "#6a00ff", "#a20025", "#e51400", "#76608a", "#1d71f2"
  ];

  /* Jam dan tanggal */
  var timeFormat = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });

  var dateFormat = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });

  var dayFormat = new Intl.DateTimeFormat("id-ID", { weekday: "long" });
  var dateBigFormat = new Intl.DateTimeFormat("id-ID", { day: "2-digit" });
  var dateMonthFormat = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric" });

  function tickClock() {
    var now = new Date();
    var time = timeFormat.format(now);
    var date = dateFormat.format(now);

    document.querySelectorAll("[data-clock]").forEach(function (node) {
      node.textContent = time;
    });

    document.querySelectorAll("[data-date]").forEach(function (node) {
      node.textContent = date;
    });

    document.querySelectorAll("[data-date-big]").forEach(function (node) {
      node.textContent = dateBigFormat.format(now);
    });

    document.querySelectorAll("[data-date-month]").forEach(function (node) {
      node.textContent = dateMonthFormat.format(now);
    });

    document.querySelectorAll("[data-day]").forEach(function (node) {
      node.textContent = dayFormat.format(now);
    });
  }

  tickClock();
  window.setInterval(tickClock, 1000);

  /* Tile kalender: bergantian antara jam (dengan detik) dan tanggal */
  var calendarTile = document.querySelector("[data-calendar]");

  if (calendarTile) {
    var calendarLive = calendarTile.querySelector("[data-calendar-live]");
    var calendarChanging = false;
    var showingCalendarTime = true;

    function calendarMarkup(mode) {
      if (mode === "date") {
        return '<span class="tile__day" data-day></span>' +
          '<span class="tile__date-big" data-date-big></span>' +
          '<span class="tile__date-month" data-date-month></span>' +
          '<span class="tile__label">Tanggal</span>';
      }
      return '<span class="tile__clock"><span data-clock>--:--:--</span></span>' +
        '<span class="tile__label">Waktu</span>';
    }

    function renderCalendar(target) {
      target.innerHTML = calendarMarkup(target.getAttribute("data-calendar-face"));
      tickClock();
    }

    function toggleCalendar() {
      if (!calendarLive || calendarChanging || document.hidden) return;
      calendarChanging = true;
      showingCalendarTime = !showingCalendarTime;
      var mode = showingCalendarTime ? "time" : "date";
      var faces = calendarLive.querySelectorAll(".tile__face");

      faces.forEach(function (face) {
        face.setAttribute("data-calendar-face", mode);
      });

      updateLive(calendarLive, renderCalendar, function () {
        calendarChanging = false;
      });
    }

    window.setInterval(toggleCalendar, 5000);
  }

  /* Search charm: panel geser dari kanan */
  var charm = document.querySelector("[data-search-charm]");

  if (charm) {
    var charmInput = charm.querySelector("[data-search-input]");
    var charmStatus = charm.querySelector("[data-search-status]");
    var charmList = charm.querySelector("[data-search-results]");
    var charmSubmit = charm.querySelector("[data-search-submit]");
    var charmDocs = null;
    var charmRequest = null;
    var charmTimer = null;

    function openCharm() {
      if (window.metroResetPan) window.metroResetPan();
      charm.classList.add("is-open");
      charm.setAttribute("aria-hidden", "false");
      document.querySelectorAll("[data-search-open]").forEach(function (node) {
        node.setAttribute("aria-expanded", "true");
      });
      if (charmInput) window.setTimeout(function () { charmInput.focus(); }, 120);
    }

    function closeCharm() {
      charm.classList.remove("is-open");
      charm.setAttribute("aria-hidden", "true");
      document.querySelectorAll("[data-search-open]").forEach(function (node) {
        node.setAttribute("aria-expanded", "false");
      });
    }

    document.addEventListener("click", function (event) {
      var opener = event.target.closest("[data-search-open]");
      if (!opener) return;
      event.preventDefault();
      openCharm();
    });
    charm.querySelectorAll("[data-search-close]").forEach(function (node) {
      node.addEventListener("click", closeCharm);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && charm.classList.contains("is-open")) closeCharm();
    });

    function charmLoad() {
      if (charmDocs) return Promise.resolve(charmDocs);
      if (charmRequest) return charmRequest;

      // Indeks direvalidasi tiap panel dibuka: tanpa ini browser memakai
      // /search.json lama dari cache (max-age=3600) sehingga coretan yang
      // baru terbit tidak ketemu pencarian.
      charmRequest = fetch("/search.json", { credentials: "same-origin", cache: "no-cache" })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (data) {
          charmDocs = Array.isArray(data) ? data : [];
          return charmDocs;
        })
        .finally(function () {
          charmRequest = null;
        });

      return charmRequest;
    }

    function charmScore(doc, query) {
      var title = (doc.title || "").toLowerCase();
      var tags = (doc.tags || "").toLowerCase();
      var content = (doc.content || "").toLowerCase();
      var value = 0;

      if (title === query) value += 100;
      if (title.indexOf(query) !== -1) value += 40;
      if (tags.indexOf(query) !== -1) value += 16;
      if (content.indexOf(query) !== -1) value += 6;

      return value;
    }

    function charmExcerpt(doc, query) {
      var text = (doc.content || "").replace(/\s+/g, " ").trim();
      if (!text) return "";
      var at = text.toLowerCase().indexOf(query);
      var start = at > 70 ? at - 70 : 0;
      var slice = text.slice(start, start + 170);
      return (start > 0 ? "…" : "") + slice + (start + 170 < text.length ? "…" : "");
    }

    function charmType(type) {
      if (type === "coretan") return "Coretan";
      if (type === "post") return "Esai";
      return "Halaman";
    }

    function charmRender(query) {
      charmList.textContent = "";

      if (!query) {
        charmStatus.textContent = "Ketik kata kunci untuk mulai mencari.";
        return;
      }

      var found = charmDocs
        .map(function (doc) { return { doc: doc, score: charmScore(doc, query) }; })
        .filter(function (entry) { return entry.score > 0; })
        .sort(function (a, b) { return b.score - a.score; })
        .slice(0, 40);

      charmStatus.textContent = found.length
        ? found.length + " hasil untuk “" + query + "”"
        : "Tidak ada hasil untuk “" + query + "”.";

      found.forEach(function (entry) {
        var doc = entry.doc;
        var li = document.createElement("li");
        var link = document.createElement("a");
        link.href = doc.url;

        var isCoretan = doc.type === "coretan";
        var snippet = charmExcerpt(doc, query);
        var main = document.createElement("span");
        main.className = "search-charm__results__title";

        if (isCoretan) {
          /* Coretan memakai isi sebagai tampilan; judul hanya untuk `<head>`
             dan live tile. */
          main.textContent = snippet ||
            (doc.content || "").replace(/\s+/g, " ").trim().slice(0, 150) ||
            "(coretan)";
          link.appendChild(main);
        } else {
          main.textContent = doc.title || "(tanpa judul)";
          link.appendChild(main);
          if (snippet) {
            var meta = document.createElement("span");
            meta.className = "search-charm__results__meta";
            meta.textContent = snippet;
            link.appendChild(meta);
          }
        }

        var type = document.createElement("span");
        type.className = "search-charm__results__type";
        type.textContent = charmType(doc.type);
        link.appendChild(type);

        li.appendChild(link);
        charmList.appendChild(li);
      });
    }

    function charmSearch() {
      var query = charmInput ? charmInput.value.trim().toLowerCase() : "";
      if (!query) {
        charmRender("");
        return;
      }
      if (charmDocs) {
        charmRender(query);
        return;
      }
      charmStatus.textContent = "Memuat indeks…";
      charmLoad()
        .then(function () { charmRender(query); })
        .catch(function () { charmStatus.textContent = "Indeks pencarian gagal dimuat."; });
    }

    if (charmInput) {
      charmInput.addEventListener("input", function () {
        window.clearTimeout(charmTimer);
        charmTimer = window.setTimeout(charmSearch, 140);
      });

      charmInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          window.clearTimeout(charmTimer);
          charmSearch();
        }
      });
    }

    if (charmSubmit) charmSubmit.addEventListener("click", charmSearch);
  }

  /* Tile hitung: esai dan coretan bergantian di satu petak lebar */
  var countSwitch = document.querySelector("[data-count-switch]");

  if (countSwitch) {
    var countLive = countSwitch.querySelector("[data-count-live]");
    var firstFace = countLive ? countLive.querySelector(".tile__face") : null;
    var postUrl = countSwitch.getAttribute("data-post-url");
    var noteUrl = countSwitch.getAttribute("data-note-url");
    var postCount = firstFace ? firstFace.querySelector("[data-count-switch-number]").textContent.trim() : "";
    var noteCount = postCount;
    var showingNote = false;
    var countChanging = false;

    var noteCountAttr = countSwitch.getAttribute("data-note-count");
    if (noteCountAttr) noteCount = noteCountAttr.trim();

    function renderCountFace(target) {
      if (!target) return;
      var number = target.querySelector("[data-count-switch-number]");
      var label = target.querySelector("[data-count-switch-label]");
      var glyph = target.querySelector(".tile__glyph");

      if (number) number.textContent = showingNote ? noteCount : postCount;
      if (label) label.textContent = showingNote ? "Coretan" : "Esai";
      if (glyph) glyph.innerHTML = showingNote
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16.5 3.5l4 4L9 19z"/><path d="M14.5 5.5l4 4"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3.5h10l4 4v13H5z"/><path d="M15 3.5v4h4"/><path d="M8.5 12h7M8.5 15.5h7M8.5 8.5h3"/></svg>';
      countSwitch.setAttribute("href", showingNote ? noteUrl : postUrl);
    }

    function changeCount() {
      if (!countLive || countChanging) return;
      countChanging = true;
      showingNote = !showingNote;
      updateLive(countLive, renderCountFace, function () {
        countChanging = false;
      });
    }

    window.setInterval(changeCount, 6000);
  }

  /* Kutipan acak: ganti tiap beberapa detik, memakai animasi live tile biasa. */
  var quoteTimer = 0;
  var lastQuote = -1;

  function initQuote() {
    window.clearTimeout(quoteTimer);
    var live = document.querySelector("[data-quote-live]");
    if (!live) return;
    if (!live.querySelector("[data-quote]")) return;
    var quotes = [];
    var pool = document.querySelector("[data-quote-pool]");
    if (pool) {
      try {
        quotes = JSON.parse(pool.getAttribute("data-quote-pool")) || [];
      } catch (err) {
        quotes = [];
      }
    }
    quotes = quotes.filter(function (quote) {
      return typeof quote === "string" && quote.trim();
    });
    if (!quotes.length) {
      quotes = ["Nulis yang penting, tidak. Yang penting nulis, iya."];
    }

    function renderQuote() {
      var index = Math.floor(Math.random() * quotes.length);
      if (index === lastQuote && quotes.length > 1) index = (index + 1) % quotes.length;
      lastQuote = index;
      updateLive(live, function (face) {
        var target = face.querySelector("[data-quote]");
        if (target) target.textContent = quotes[index];
      });

      quoteTimer = window.setTimeout(renderQuote, 9000 + Math.random() * 3000);
    }

    renderQuote();
  }

  window.metroInitQuote = initQuote;
  initQuote();

  /* Cap build di kaki beranda: relatif dulu, waktu penuh lewat title. */
  function updateBuildStamp() {
    var el = document.querySelector("[data-build-ago]");
    if (!el || !el.getAttribute("data-build-at")) return;
    var at = Date.parse(el.getAttribute("data-build-at"));
    if (!isFinite(at)) return;

    var stamp = el.closest(".build-stamp");
    if (stamp) {
      var built = new Date(at);
      var pad = function (n) { return String(n).padStart(2, "0"); };
      var zone = "";
      try {
        zone = new Intl.DateTimeFormat("id-ID", { timeZoneName: "short" })
          .formatToParts(built)
          .filter(function (part) { return part.type === "timeZoneName"; })
          .map(function (part) { return part.value; })[0] || "";
      } catch (error) {}
      stamp.title =
        pad(built.getDate()) + "." + pad(built.getMonth() + 1) + "." + built.getFullYear() +
        " " + pad(built.getHours()) + "." + pad(built.getMinutes()) +
        (zone ? " " + zone : "");
    }

    var minutes = Math.max(0, Math.floor((Date.now() - at) / 60000));
    var text;
    if (minutes < 1) text = "baru saja";
    else if (minutes < 60) text = minutes + " menit yang lalu";
    else if (minutes < 1440) text = Math.floor(minutes / 60) + " jam yang lalu";
    else if (minutes < 10080) text = Math.floor(minutes / 1440) + " hari yang lalu";
    else if (minutes < 43200) text = Math.floor(minutes / 10080) + " minggu yang lalu";
    else text = Math.floor(minutes / 43200) + " bulan yang lalu";
    el.textContent = text;
  }

  window.metroUpdateBuildStamp = updateBuildStamp;
  updateBuildStamp();
  window.setInterval(updateBuildStamp, 60000);

  function parallax() {
    var scroll = window.scrollY || window.pageYOffset || 0;
    var starthead = document.querySelector("[data-starthead]");
    var pan = document.querySelector("[data-pan]");
    var horizontal = pan ? pan.scrollLeft : 0;
    var maxScroll = pan ? Math.max(1, pan.scrollWidth - pan.clientWidth) : 1;
    var progress = Math.max(0, Math.min(1, horizontal / maxScroll));
    var pageHeight = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    var scrollRange = Math.max(1, pageHeight - window.innerHeight);
    var verticalProgress = Math.max(0, Math.min(1, scroll / scrollRange));

    var vertical = Math.round(-verticalProgress * 100);
    var backgroundX = Math.round(-progress * 120);
    var titleX = Math.round(-progress * 220);

    root.style.setProperty("--parallax-y", vertical + "px");
    root.style.setProperty("--parallax-x", backgroundX + "px");

    if (starthead) {
      starthead.style.setProperty("--head-y", Math.round(vertical * 0.55) + "px");
      starthead.style.setProperty("--head-x", titleX + "px");
    }
  }

  document.addEventListener("scroll", parallax, { passive: true, capture: true });
  window.addEventListener("resize", parallax);
  parallax();
  window.metroParallax = parallax;

  /* Pindah breakpoint: lepas state balik ponsel. Wajah yang sedang tampil
     dijadikan sisi depan yang tegak, pasangannya jadi belakang — berlaku
     dua arah, supaya desktop tidak mewarisi rotateX(180deg) dari ponsel
     dan ponsel tidak mewarisi wajah tersembunyi dari geser desktop. */
  function normalizeLive(live) {
    if (!live) return;
    if (live._flipping) {
      live._normalizePending = true;
      return;
    }
    var inner = live.querySelector(".tile__in");
    var faces = live.querySelectorAll(".tile__face");
    if (faces.length < 2) return;
    var displayed = live.querySelector(".tile__face.is-current") ||
      live.querySelector(".tile__face:not(.is-hidden)") || faces[0];
    if (inner) {
      if (typeof inner.getAnimations === "function") {
        inner.getAnimations().forEach(function (anim) { anim.cancel(); });
      }
      inner.style.transform = "";
      inner.removeAttribute("data-angle");
    }
    Array.prototype.forEach.call(faces, function (face) {
      face.classList.remove("is-back", "is-hidden", "is-current");
    });
    displayed.classList.add("is-current");
    (faces[0] === displayed ? faces[1] : faces[0]).classList.add("is-back", "is-hidden");
    live.removeAttribute("data-flip-ready");
  }

  var liveBreakpoint = window.matchMedia("(max-width: 719px)");
  function onLiveBreakpoint() {
    /* Semua petak live (tulisan, anime, kutipan, hitung, kalender)
       memakai .tile__live sebagai wadah updateLive. */
    Array.prototype.forEach.call(document.querySelectorAll(".tile__live"), normalizeLive);
  }
  if (typeof liveBreakpoint.addEventListener === "function") {
    liveBreakpoint.addEventListener("change", onLiveBreakpoint);
  } else if (typeof liveBreakpoint.addListener === "function") {
    liveBreakpoint.addListener(onLiveBreakpoint);
  }

  /* Wajah aktif naik; wajah berikutnya sudah dimuat dan berada di bawahnya. */
  function slideUpdate(live, makeContent, done) {
    var faces = live.querySelectorAll(".tile__face");

    if (faces.length < 2 || reduceMotion || document.hidden) {
      makeContent(faces[0]);
      if (done) done();
      return;
    }

    normalizeLive(live);
    var current = live.querySelector(".tile__face.is-current") || faces[0];
    var next = faces[0] === current ? faces[1] : faces[0];

    next.innerHTML = current.innerHTML;
    next.style.cssText = current.style.cssText;
    makeContent(next);

    live.classList.add("is-next");

    window.setTimeout(function () {
      live.classList.add("no-motion");
      current.classList.remove("is-current");
      next.classList.add("is-current");
      live.classList.remove("is-next");
      void live.offsetWidth;
      live.classList.remove("no-motion");
      if (done) done();
    }, 850);
  }

  /* Di ponsel live tile membalik; di desktop tetap geser naik. */
  function updateLive(live, makeContent, done) {
    if (window.innerWidth < 720 && typeof Element.prototype.animate === "function") {
      flipUpdate(live, makeContent, done);
    } else {
      slideUpdate(live, makeContent, done);
    }
  }

  function flipUpdate(live, makeContent, done) {
    var inner = live.querySelector(".tile__in");
    var faces = live.querySelectorAll(".tile__face");
    var visible = live.querySelector(".tile__face:not(.is-hidden)") || faces[0];

    if (!inner || faces.length < 2 || reduceMotion || document.hidden || typeof inner.animate !== "function") {
      makeContent(visible);
      if (done) done();
      return;
    }

    /* Sisi depan adalah wajah yang sedang terlihat; belakang pasangannya. */
    if (!live.getAttribute("data-flip-ready")) {
      var front = live.querySelector(".tile__face:not(.is-hidden)") || faces[0];
      var back = faces[0] === front ? faces[1] : faces[0];
      front.classList.remove("is-back", "is-hidden");
      back.classList.add("is-back", "is-hidden");
      inner.setAttribute("data-angle", "0");
      live.setAttribute("data-flip-ready", "1");
    }

    if (live._flipping) return;
    live._flipping = true;

    var current = live.querySelector(".tile__face:not(.is-hidden)") || faces[0];
    var next = faces[0] === current ? faces[1] : faces[0];
    var base = parseFloat(inner.getAttribute("data-angle") || "0") || 0;

    next.innerHTML = current.innerHTML;
    next.style.cssText = current.style.cssText;
    makeContent(next);

    next.classList.add("is-hidden");
    current.classList.remove("is-hidden");

    var pattern = FLIP_PATTERNS[Math.floor(Math.random() * FLIP_PATTERNS.length)];
    var total = pattern[pattern.length - 1][0];
    var frames = pattern.map(function (point) {
      return {
        offset: point[0] / total,
        transform: "rotateX(" + (base + point[1]) + "deg)"
      };
    });

    inner.style.transform = "rotateX(" + base + "deg)";
    var anim = inner.animate(frames, {
      duration: total,
      easing: "linear",
      fill: "forwards"
    });

    /* Waktu saat sudut melewati -90°: di situ wajah ditukar. */
    var swapAt = total * 0.5;
    for (var i = 1; i < pattern.length; i++) {
      var a0 = pattern[i - 1][1];
      var a1 = pattern[i][1];
      if (a0 > -90 && a1 <= -90) {
        swapAt = pattern[i - 1][0] +
          (pattern[i][0] - pattern[i - 1][0]) * (-90 - a0) / (a1 - a0);
        break;
      }
    }

    window.setTimeout(function () {
      current.classList.add("is-hidden");
      next.classList.remove("is-hidden");
    }, swapAt);

    function finish() {
      var end = ((base - 180) % 360 + 360) % 360;
      anim.cancel();
      inner.style.transform = "rotateX(" + end + "deg)";
      inner.setAttribute("data-angle", String(end));
      current.classList.add("is-hidden");
      next.classList.remove("is-hidden");
      current.classList.remove("is-current");
      next.classList.add("is-current");
      live._flipping = false;
      if (live._normalizePending) {
        live._normalizePending = false;
        if (window.innerWidth >= 720) normalizeLive(live);
      }
      if (done) done();
    }

    anim.finished.then(finish, function () {
      live._flipping = false;
    });
  }

  /* Tunggu gambar benar-benar selesai didekode, bukan hanya mulai dimuat. */
  function preload(url, ready, failed) {
    if (!url) {
      if (failed) failed();
      return;
    }

    var done = false;
    function finish(ok) {
      if (done) return;
      done = true;
      if (ok) ready();
      else if (failed) failed();
    }

    var image = new Image();
    image.onload = function () {
      if (typeof image.decode === "function") {
        image.decode().then(function () { finish(true); }, function () { finish(true); });
      } else {
        finish(true);
      }
    };
    image.onerror = function () { finish(false); };
    image.src = url;
    if (image.complete && image.naturalWidth) image.onload();
  }

  /* Layar mulai: geseran halus, roda, tepi layar, dan seret dengan mouse.
     Bisa dipanggil ulang setelah beranda dimuat lewat AJAX. */
  function initHome() {
    updateBuildStamp();
    var pan = document.querySelector("[data-pan]");
    if (!pan) return;

    var target = pan.scrollLeft;
    var current = target;
    var velocity = 0;
    var edge = 0;
    var frame = null;
    var dragging = false;
    var dragOrigin = 0;
    var dragScroll = 0;
    var lastPointerX = 0;
    var moved = false;

    function limit(value) {
      var max = Math.max(0, pan.scrollWidth - pan.clientWidth);
      return Math.max(0, Math.min(max, value));
    }

    function draw() {
      if (!dragging) {
        if (edge) target += edge * 24;
        if (velocity) {
          target += velocity;
          velocity *= 0.93;
          if (Math.abs(velocity) < 0.08) velocity = 0;
        }
      }

      target = limit(target);
      current += (target - current) * (reduceMotion ? 1 : 0.14);

      if (Math.abs(target - current) < 0.4) current = target;
      pan.scrollLeft = current;
      parallax();

      if (current !== target || edge || velocity) {
        frame = window.requestAnimationFrame(draw);
      } else {
        frame = null;
      }
    }

    function kick() {
      if (!frame) frame = window.requestAnimationFrame(draw);
    }

    window.metroResetPan = function () {
      edge = 0;
      velocity = 0;
      target = current;
    };

    /* Posisi lintasan bisa diubah dari luar (misal saat beranda dipulihkan
       dari cache). Sinkronkan juga keadaan inertia supaya tidak melompat. */
    window.metroSetPan = function (value) {
      var next = limit(Number(value) || 0);
      edge = 0;
      velocity = 0;
      target = next;
      current = next;
      pan.scrollLeft = next;
    };

    pan.addEventListener("wheel", function (event) {
      if (window.innerWidth < 720) return;
      if (charm && charm.classList.contains("is-open")) return;
      if (pan.scrollWidth <= pan.clientWidth) return;
      if (dragging) return;

      var delta = Math.abs(event.deltaY) > Math.abs(event.deltaX)
        ? event.deltaY
        : event.deltaX;

      event.preventDefault();
      velocity += delta * (event.deltaMode === 1 ? 7 : 0.32);
      kick();
    }, { passive: false });

    document.addEventListener("mousemove", function (event) {
      if (window.innerWidth < 720 || dragging || reduceMotion) return;
      if (charm && charm.classList.contains("is-open")) {
        edge = 0;
        return;
      }
      if (event.target && typeof event.target.closest === "function" &&
          event.target.closest("input, textarea, select, button, .search-charm")) {
        edge = 0;
        return;
      }

      var margin = Math.min(220, window.innerWidth * 0.2);
      if (event.clientX < margin) {
        edge = -(1 - Math.max(0, event.clientX) / margin);
      } else if (event.clientX > window.innerWidth - margin) {
        edge = 1 - Math.max(0, window.innerWidth - event.clientX) / margin;
      } else {
        edge = 0;
      }

      kick();
    });

    document.addEventListener("mouseleave", function () {
      edge = 0;
    });

    var pendingDrag = null;

    /* Jangan langsung mengubah target menjadi drag saat pointer turun. Kalau
       pengguna cuma mengklik petak, pointer capture di pan bisa mengubah
       sasaran click dan tautan jadi tidak jalan. Drag baru dimulai setelah
       gerakan melewati ambang batas. */
    pan.addEventListener("pointerdown", function (event) {
      if (window.innerWidth < 720 || reduceMotion) return;
      if (charm && charm.classList.contains("is-open")) return;
      if (event.pointerType === "touch" || event.button !== 0) return;

      pendingDrag = {
        id: event.pointerId,
        x: event.clientX,
        scroll: target
      };
      moved = false;
    });

    document.addEventListener("pointermove", function (event) {
      if (!pendingDrag || dragging || event.pointerId !== pendingDrag.id) return;

      var distance = event.clientX - pendingDrag.x;
      if (Math.abs(distance) <= 8) return;

      dragging = true;
      moved = true;
      dragOrigin = pendingDrag.x;
      dragScroll = pendingDrag.scroll;
      lastPointerX = event.clientX;
      velocity = 0;
      edge = 0;
      pendingDrag = null;
      pan.classList.add("is-dragging");
      if (pan.setPointerCapture) pan.setPointerCapture(event.pointerId);
    });

    pan.addEventListener("pointermove", function (event) {
      if (!dragging) return;

      var distance = event.clientX - dragOrigin;
      target = limit(dragScroll - distance);
      current = target;
      pan.scrollLeft = current;

      velocity = -(event.clientX - lastPointerX) * 0.5;
      lastPointerX = event.clientX;
    });

    function endDrag(event) {
      if (pendingDrag && event && event.pointerId === pendingDrag.id) pendingDrag = null;
      if (!dragging) return;
      dragging = false;
      pan.classList.remove("is-dragging");
      if (event && pan.hasPointerCapture && pan.hasPointerCapture(event.pointerId)) {
        pan.releasePointerCapture(event.pointerId);
      }
      kick();
    }

    document.addEventListener("pointerup", endDrag);
    document.addEventListener("pointercancel", endDrag);

    pan.addEventListener("click", function (event) {
      if (!moved) return;
      event.preventDefault();
      event.stopPropagation();
      moved = false;
    }, true);

    document.addEventListener("keydown", function (event) {
      if (window.innerWidth < 720) return;
      if (charm && charm.classList.contains("is-open")) return;
      if (event.target.closest("input, textarea, select")) return;
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;

      event.preventDefault();
      target = limit(target + (event.key === "ArrowRight" ? 1 : -1) * pan.clientWidth * 0.72);
      velocity = 0;
      kick();
    });

    /* Petak memakai potongan wallpaper yang sama */
    var tiles = Array.prototype.slice.call(pan.querySelectorAll(".tile"));
    var cell = 96;
    var panBox = pan.getBoundingClientRect();
    var rects = new Map();
    var visibleTiles = [];
    var maxBottom = window.innerHeight;
    var hingeX = 0;
    var viewX = 0;
    var viewY = 0;
    var perspective = 0;

    /* Ukur ulang tiap kali animasi masuk diputar, supaya kembali dari
       halaman lain (DOM beranda dipakai lagi) tetap memakai posisi terbaru. */
    function measure() {
      var smallTile = pan.querySelector(".tile--s");
      cell = smallTile ? smallTile.getBoundingClientRect().height : 96;
      panBox = pan.getBoundingClientRect();
      rects = new Map();

      var mobile = window.innerWidth < 720;

      visibleTiles = tiles.filter(function (tile) {
        var rect = tile.getBoundingClientRect();
        rects.set(tile, rect);
        if (mobile) {
          /* Di ponsel beranda digulir vertikal. Petak yang sedang terlihat
             atau baru saja lewat layar tetap ikut animasi masuk. */
          return rect.bottom >= -cell * 2 && rect.top < window.innerHeight + cell * 2 &&
            rect.right >= 0 && rect.left < window.innerWidth;
        }
        return rect.bottom >= 0 && rect.top < window.innerHeight &&
          rect.right >= 0 && rect.left < window.innerWidth;
      });

      maxBottom = visibleTiles.length
        ? Math.max.apply(null, visibleTiles.map(function (tile) {
            return Math.min(rects.get(tile).bottom, window.innerHeight);
          }))
        : window.innerHeight;

      hingeX = panBox.left - 16;
      viewX = panBox.left + panBox.width / 2;
      viewY = window.innerHeight / 2;
      perspective = Math.max(460, panBox.width * 1.1);
    }

    tiles.forEach(function (tile, index) {
      tile.style.setProperty("--i", index % 12);
    });

    var entrancePlayed = false;

    function playEntrance(fast) {
      if (entrancePlayed) return;
      entrancePlayed = true;
      measure();

      var step = fast ? 22 : 40;
      var cap = fast ? 8 : 14;

      tiles.forEach(function (tile) {
        if (visibleTiles.indexOf(tile) === -1) tile.style.opacity = "1";
      });

      var near = visibleTiles;
      if (!near.length || reduceMotion || typeof near[0].animate !== "function") {
        near.forEach(function (tile) { tile.style.opacity = "1"; });
        return;
      }

      /* Mesin ayun bersama: kode yang sama persis dengan halaman lain. */
      window.metroSwingIn(near, {
        stage: pan,
        cell: cell,
        step: step,
        cap: cap,
        prepare: function (tile) { tile.style.transformOrigin = "0 0"; },
        finish: function (tile, anim) {
          tile.style.opacity = "1";
          tile.style.transform = "none";
          tile.style.transformOrigin = "";
          anim.cancel();
        }
      });
    }

    window.metroReplayIntro = function (force, fast) {
      if (entrancePlayed && !force) return;
      entrancePlayed = false;
      root.classList.remove("wall-pending");
      if (window.metroParallax) window.metroParallax();
      document.querySelectorAll(".group__title, .starthead__title").forEach(function (title) {
        title.style.animation = "none";
        void title.offsetWidth;
        title.style.removeProperty("animation");
      });
      tiles.forEach(function (tile) {
        tile.getAnimations().forEach(function (anim) { anim.cancel(); });
        tile.style.removeProperty("opacity");
        tile.style.removeProperty("transform");
        tile.style.removeProperty("transform-origin");
      });
      playEntrance(Boolean(fast));
    };

    /* Kalau beranda dipulihkan dari cache riwayat (tombol Back), animasi
       keluar bisa tertinggal di keadaan transparan. Putar ulang animasi masuk. */
    window.addEventListener("pageshow", function (event) {
      if (event.persisted) {
        window.metroReplayIntro(true);
        playPivotIntro();
      }
    });

    var wallSource = getComputedStyle(root).getPropertyValue("--wall").match(/url\(["']?([^"')]+)["']?\)/);
    var wallImage = new Image();
    var wallReady = false;

    function finishWall() {
      if (wallReady) return;
      wallReady = true;
      root.classList.remove("wall-pending");
      playEntrance();
    }

    wallImage.onload = finishWall;
    wallImage.onerror = finishWall;
    if (wallSource) wallImage.src = wallSource[1];
    else finishWall();
    window.setTimeout(finishWall, 2500);

    /* Semua live tile mengambil dari seluruh arsip, bukan dua rujukan saja */
    var liveTiles = Array.prototype.slice.call(document.querySelectorAll("[data-live-tile]"));

    if (liveTiles.length) {
      fetch("/tiles.json", { credentials: "same-origin" })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (items) {
          var pools = {
            post: items.filter(function (item) { return item.type === "post"; }),
            coretan: items.filter(function (item) { return item.type === "coretan"; }),
            all: items
          };

          function pick(pool) {
            if (!pool.length) return null;
            return pool[Math.floor(Math.random() * pool.length)];
          }

          /* Gambar kutipan X diambil dari FxTwitter lalu dicerminkan lewat
             wsrv.nl, memakai cache yang sama dengan kartuembed di isi tulisan. */
          var coverCache = {};
          var coverRequests = {};

          function wsrv(url) {
            return "https://wsrv.nl/?url=" + encodeURIComponent(url) +
              "&w=600&h=400&fit=cover&q=80";
          }

          function cachedCover(id) {
            try {
              var raw = window.localStorage.getItem("tweet-fallback-v1:" + id);
              if (!raw) return "";
              var entry = JSON.parse(raw);
              if (!entry || !entry.savedAt || !entry.data) return "";
              if (Date.now() - entry.savedAt > 7 * 24 * 60 * 60 * 1000) return "";
              var data = entry.data;
              var url = (data.photos && data.photos[0] && data.photos[0].url) ||
                (data.videos && data.videos[0] && data.videos[0].thumbnail) || "";
              return url ? wsrv(url) : "";
            } catch (error) {
              return "";
            }
          }

          function resolveCover(item, ready) {
            if (item.cover) return ready(item.cover);
            var id = item.embed;
            if (!id || !/^\d+$/.test(id)) return ready("");
            if (Object.prototype.hasOwnProperty.call(coverCache, id)) return ready(coverCache[id]);

            var cached = cachedCover(id);
            if (cached) {
              coverCache[id] = cached;
              return ready(cached);
            }

            if (coverRequests[id]) {
              coverRequests[id].push(ready);
              return;
            }
            coverRequests[id] = [ready];

            var controller = typeof AbortController === "function" ? new AbortController() : null;
            var timer = controller
              ? window.setTimeout(function () { controller.abort(); }, 8000)
              : 0;
            var options = { credentials: "omit" };
            if (controller) options.signal = controller.signal;

            fetch("https://api.fxtwitter.com/i/status/" + id, options)
              .then(function (response) {
                if (!response.ok) throw new Error("HTTP " + response.status);
                return response.json();
              })
              .then(function (payload) {
                var tweet = payload.tweet || {};
                var media = tweet.media || {};
                var photos = media.photos || [];
                var videos = media.videos || [];
                var url = photos[0] && photos[0].url;
                if (!url && videos[0] && videos[0].thumbnail_url) url = videos[0].thumbnail_url;
                coverCache[id] = url ? wsrv(url) : "";
              })
              .catch(function () { coverCache[id] = ""; })
              .then(function () {
                window.clearTimeout(timer);
                var waiting = coverRequests[id] || [];
                delete coverRequests[id];
                waiting.forEach(function (callback) { callback(coverCache[id]); });
              });
          }

          liveTiles.forEach(function (tile) {
            var live = tile.querySelector("[data-live]");
            if (!live) return;

            var face = live.querySelector(".tile__face");
            var kind = tile.getAttribute("data-live-pool") || "all";
            var pool = pools[kind] || pools.all;
            var paused = false;
            var changing = false;

            tile.addEventListener("mouseenter", function () { paused = true; });
            tile.addEventListener("mouseleave", function () { paused = false; });

            function makeContent(target, item, cover) {
              tile.setAttribute("href", item.url);

              var title = target.querySelector(".tile__title");
              var date = target.querySelector(".tile__date");
              var image = target.querySelector(".tile__img");

              if (title) title.textContent = item.title;
              if (date) date.textContent = item.date;

              if (image && cover) {
                tile.style.setProperty("--tile", "#1f1f27");
                target.classList.remove("tile__face--plain");
                target.classList.add("tile__face--image");
                tile.classList.remove("tile--plain");
                image.style.setProperty("--tile-image", "url('" + cover + "')");
                image.style.removeProperty("opacity");
                return;
              }

              var current = tile.style.getPropertyValue("--tile").trim();
              var color = tileColors[Math.floor(Math.random() * tileColors.length)];
              if (color === current && tileColors.length > 1) {
                color = tileColors[(tileColors.indexOf(color) + 1) % tileColors.length];
              }
              tile.style.setProperty("--tile", color);
              target.classList.remove("tile__face--image");
              target.classList.add("tile__face--plain");
              tile.classList.add("tile--plain");
              if (image) {
                image.style.removeProperty("--tile-image");
                image.style.opacity = 0;
              }
            }

            function schedule() {
              window.setTimeout(change, 8500 + Math.random() * 3500);
            }

            function change() {
              if (changing) return;
              if (paused || document.hidden) {
                schedule();
                return;
              }
              var item = pick(pool);
              if (!item) {
                schedule();
                return;
              }
              changing = true;

              function commit(cover) {
                if (paused || document.hidden) {
                  changing = false;
                  schedule();
                  return;
                }
                updateLive(live, function (target) {
                  makeContent(target, item, cover);
                }, function () {
                  changing = false;
                  schedule();
                });
              }

              function failed() {
                changing = false;
                schedule();
              }

              resolveCover(item, function (cover) {
                if (cover) preload(cover, function () { commit(cover); }, failed);
                else commit("");
              });
            }

            window.setTimeout(change, 1800 + Math.random() * 4000);
          });
        })
        .catch(function () {
          /* indeks gagal dimuat: petak tetap memakai isi bawaan */
        });
    }

    /* Petak Anime Hari Ini: berganti di antara tayang, tamat, perdana, dan ultah */
  var animeTile = document.querySelector("[data-anime-tile]");

  if (animeTile) {
    var animeLive = animeTile.querySelector("[data-anime-live]");
    var todayDate = new Date();
    var stamp = String(todayDate.getFullYear()) +
      String(todayDate.getMonth() + 1).padStart(2, "0") +
      String(todayDate.getDate()).padStart(2, "0");
    var dayStart = Math.floor(new Date(
      todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate()
    ).getTime() / 1000);
    var dayEnd = dayStart + 86399;
    var mediaFields = "id title { english romaji } coverImage { medium large } isAdult siteUrl";

    /* Data yang sama dipakai halaman /animehariini, jadi disimpan di cache
       lokal yang sama supaya berpindah beranda -> ahi tidak mengambil ulang. */
    function remember(key, items, ttl, extra) {
      if (!items || !items.length) return;
      try {
        var entry = { savedAt: Date.now(), items: items, day: stamp };
        if (extra) Object.keys(extra).forEach(function (key) { entry[key] = extra[key]; });
        window.localStorage.setItem("blog2-anime-v4:" + key, JSON.stringify(entry));
      } catch (error) {}
    }

    function fallback() {
      animeTile.querySelectorAll("[data-anime-caption]").forEach(function (el) {
        el.textContent = "anime hari ini";
      });
      animeTile.querySelectorAll("[data-anime-title]").forEach(function (el) {
        el.textContent = "Jadwal & ulang tahun";
      });
    }

    /* go.js hanya memindai href saat memuat; tautan petak ini diubah belakangan
       lewat atribut, jadi perlu disingkat sendiri di sini. */
    function shorten(link, url) {
      fetch("https://go.rokhiq.com/api/resolve?url=" + encodeURIComponent(url), {
        cache: "no-store"
      })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (data && data.shortUrl && link.getAttribute("href") === url) {
            link.href = data.shortUrl;
          }
        })
        .catch(function () {});
    }

    var animeQuery =
      "query { " +
      "airing: Page(page: 1, perPage: 50) { airingSchedules(airingAt_greater: " + dayStart +
      ", airingAt_lesser: " + dayEnd + ", sort: TIME_DESC) { airingAt episode media { " +
      mediaFields + " } } } " +
      "premiere: Page(page: 1, perPage: 30) { media(startDate: " + stamp +
      ", type: ANIME, isAdult: false, sort: POPULARITY_DESC) { " + mediaFields + " } } " +
      "finished: Page(page: 1, perPage: 30) { media(endDate: " + stamp +
      ", type: ANIME, isAdult: false, sort: POPULARITY_DESC) { " + mediaFields + " } } " +
      "birthday: Page(page: 1, perPage: 50) { pageInfo { hasNextPage } " +
      "characters(isBirthday: true, sort: FAVOURITES_DESC) { " +
      "id name { first middle last full native } image { medium large } favourites siteUrl } } " +
      "}";

    fetch("https://graphql.anilist.co", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ query: animeQuery })
    })
      .then(function (response) { return response.json(); })
      .then(function (payload) {
        var data = payload.data || {};
        var airingItems = [];
        var seen = {};
        ((data.airing || {}).airingSchedules || []).forEach(function (schedule) {
          var media = schedule.media;
          if (!media || media.isAdult || seen[media.id]) return;
          seen[media.id] = true;
          media._airingAt = schedule.airingAt;
          media._episode = schedule.episode;
          airingItems.push(media);
        });

        var nowStamp = Math.floor(Date.now() / 1000);
        var upcoming = airingItems.filter(function (item) {
          return item._airingAt > nowStamp;
        }).sort(function (a, b) { return a._airingAt - b._airingAt; });
        var aired = airingItems.filter(function (item) {
          return item._airingAt <= nowStamp;
        }).sort(function (a, b) { return b._airingAt - a._airingAt; });
        var airingToday = upcoming.concat(aired);
        var characters = ((data.birthday || {}).characters) || [];

        remember("season", airingToday, 6 * 60 * 60 * 1000, { day: stamp });
        /* JST mendahului WIB dua jam. Simpan data ulang tahun hanya kalau
           tanggal AniList masih sama dengan tanggal lokal pengunjung. */
        var jst = "";
        try {
          jst = new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit"
          }).format(new Date()).replace(/-/g, "");
        } catch (error) {}
        if (!jst || jst === stamp) {
          remember("birthday", characters, 24 * 60 * 60 * 1000, {
            page: 1,
            hasNext: Boolean(((data.birthday || {}).pageInfo || {}).hasNextPage),
            day: stamp
          });
        }

        var groups = [
          { label: "tayang hari ini", list: airingToday, kind: "anime" },
          { label: "tayang perdana hari ini", list: ((data.premiere || {}).media || []), kind: "anime" },
          { label: "tamat hari ini", list: ((data.finished || {}).media || []), kind: "anime" },
          { label: "ultah hari ini", list: characters, kind: "character" }
        ];

        var entries = [];
        groups.forEach(function (group) {
          group.list.forEach(function (item) {
            /* Petak hanya ~200px, jadi cukup memakai ukuran medium. */
            var picture = group.kind === "character"
              ? (item.image && (item.image.medium || item.image.large))
              : (item.coverImage && (item.coverImage.medium || item.coverImage.large));
            var name = group.kind === "character"
              ? (function () {
                  var n = item.name || {};
                  if (n.last) {
                    return [n.last, n.first, n.middle]
                      .filter(function (part) { return part; }).join(" ");
                  }
                  return n.full || n.native || "Karakter";
                })()
              : ((item.title && (item.title.english || item.title.romaji)) || "Anime");

            if (picture) {
              entries.push({
                picture: picture,
                name: name,
                label: group.label,
                url: "https://anilist.co/" + (group.kind === "character" ? "character/" : "anime/") + item.id
              });
            }
          });
        });

        if (!entries.length) {
          fallback();
          return;
        }

        var animeChanging = false;
        var failedTries = 0;

        function schedule() {
          window.setTimeout(show, 8500 + Math.random() * 3500);
        }

        function show() {
          if (animeChanging) return;
          if (document.hidden) {
            schedule();
            return;
          }
          animeChanging = true;
          var chosen = entries[Math.floor(Math.random() * entries.length)];

          preload(chosen.picture, function () {
            updateLive(animeLive, function (face) {
              var caption = face.querySelector("[data-anime-caption]");
              var title = face.querySelector("[data-anime-title]");
              var image = face.querySelector(".tile__img");

              image.style.setProperty("--tile-image", "url('" + chosen.picture + "')");
              image.style.opacity = 1;
              animeTile.setAttribute("href", chosen.url);
              shorten(animeTile, chosen.url);
              if (caption) caption.textContent = chosen.label;
              if (title) title.textContent = chosen.name;
            }, function () {
              failedTries = 0;
              animeChanging = false;
              schedule();
            });
          }, function () {
            failedTries += 1;
            animeChanging = false;
            if (failedTries >= 3) fallback();
            else schedule();
          });
        }

        show();
      })
      .catch(fallback);
  }
  }

  /* Petak wallpaper mengarah ke halaman daily, bukan berkas gambarnya.
     Parameter mengikuti tampilan: lanskap untuk desktop, potret untuk ponsel. */
  function syncWallLink() {
    var wall = document.querySelector(".tile--wall");
    if (!wall) return;
    var mobile = window.matchMedia("(max-width: 719px)").matches;
    wall.href = mobile
      ? "https://daily.rokhiq.com/?potret&anime"
      : "https://daily.rokhiq.com/?lanskap&anime";
  }
  window.metroSyncWallLink = syncWallLink;

  window.metroInitHome = initHome;
  initHome();
  syncWallLink();

  var wallQuery = window.matchMedia("(max-width: 719px)");
  if (wallQuery.addEventListener) {
    wallQuery.addEventListener("change", syncWallLink);
  } else if (wallQuery.addListener) {
    wallQuery.addListener(syncWallLink);
  }

  /* Daftar isi esai */
  function initToc() {
    var toc = document.querySelector("[data-toc]");
    var article = document.querySelector("[data-article]");
    if (!toc || !article) return;

    var list = toc.querySelector("[data-toc-list]");
    var headings = Array.prototype.slice.call(article.querySelectorAll("h2, h3"));

    if (list && headings.length >= 3) {
      var counters = [0, 0];
      headings.forEach(function (heading, index) {
        if (!heading.id) {
          heading.id = "bagian-" + (index + 1);
        }

        var level = heading.tagName === "H3" ? 1 : 0;
        counters[level] += 1;
        counters.fill(0, level + 1);
        var number = counters.slice(0, level + 1).join(".");
        heading.dataset.tocNumber = number;

        var item = document.createElement("li");
        item.className = "toc__item toc__item--" + heading.tagName.toLowerCase();

        var link = document.createElement("a");
        link.href = "#" + heading.id;
        link.textContent = number + ". " + heading.textContent.trim();
        item.appendChild(link);
        list.appendChild(item);
      });

      toc.hidden = false;
      var currentLabel = toc.querySelector("[data-toc-current]");
      if (currentLabel && headings[0]) {
        currentLabel.textContent = headings[0].textContent.trim();
      }

      /* Panel daftar isi melayang; cukup fade + geser tipis, tidak perlu
         menganimasikan tinggi (itu hanya perlu saat panel mendorong isi).
         Animasi selalu mulai dari keadaan awal yang disembunyikan, jadi
         saat selesai/cancel tidak ada sisa CSS yang tertinggal. */
      var tocBody = toc.querySelector(".toc__body");
      var tocSummary = toc.querySelector("summary");
      var tocClosing = false;

      tocBody.hidden = true;

      if (tocBody && tocSummary && typeof tocBody.animate === "function" && !reduceMotion) {
        tocSummary.addEventListener("click", function (event) {
          event.preventDefault();
          if (tocClosing) return;
          var opening = !toc.open;
          if (opening) {
            toc.open = true;
            tocBody.hidden = false;
            tocBody.animate([
              { opacity: 0, transform: "translateY(-6px)" },
              { opacity: 1, transform: "translateY(0)" }
            ], { duration: 220, easing: "cubic-bezier(0.1, 0.9, 0.2, 1)" });
          } else {
            tocClosing = true;
            var stray = tocBody.getAnimations();
            stray.forEach(function (anim) { anim.cancel(); });
            var anim = tocBody.animate([
              { opacity: 1, transform: "translateY(0)" },
              { opacity: 0, transform: "translateY(-6px)" }
            ], { duration: 220, easing: "cubic-bezier(0.1, 0.9, 0.2, 1)" });
            anim.finished.then(function () {
              if (tocClosing) {
                toc.removeAttribute("open");
                tocBody.hidden = true;
                tocClosing = false;
              }
            }, function () { tocClosing = false; });
          }
        });
      }

      if ("IntersectionObserver" in window) {
        var links = Array.prototype.slice.call(list.querySelectorAll("a"));
        var currentLabel = toc.querySelector("[data-toc-current]");
        var currentIndex = 0;
        var labelAnim = null;

        function setSectionLabel(index, fromScroll) {
          if (!currentLabel || index === currentIndex) return;
          var goingDown = index > currentIndex;
          currentIndex = index;
          currentLabel.textContent = headings[index].textContent.trim();
          if (fromScroll && !reduceMotion && typeof currentLabel.animate === "function") {
            if (labelAnim) labelAnim.cancel();
            labelAnim = currentLabel.animate([
              { transform: "translateY(" + (goingDown ? "110%" : "-110%") + ")", opacity: 0.2 },
              { transform: "translateY(0)", opacity: 1 }
            ], {
              duration: 260,
              easing: "cubic-bezier(.1,.9,.2,1)"
            });
          }
        }

        headings.forEach(function (heading, index) {
          heading.dataset.tocIndex = index;
        });

        var observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            var index = Number(entry.target.dataset.tocIndex);
            links.forEach(function (link) {
              link.classList.toggle("is-active", link.getAttribute("href") === "#" + entry.target.id);
            });
            setSectionLabel(index, true);
          });
        }, { rootMargin: "-8% 0px -70% 0px" });
        headings.forEach(function (heading) { observer.observe(heading); });
      }

      list.addEventListener("click", function (event) {
        var link = event.target.closest("a");
        if (!link) return;
        link.classList.add("is-active");
        var body = toc.querySelector(".toc__body");
        var label = toc.querySelector("[data-toc-current]");
        if (label) label.textContent = link.textContent.replace(/^\d+(\.\d+)?\.\s*/, "");
        if (body) body.hidden = true;
        toc.removeAttribute("open");
      });
    }
  }

  window.metroInitToc = initToc;
  initToc();

  /* Lompatan catatan kaki: scroll-margin saja tidak cukup. Saat target
     sudah berada di atas ambang margin (mis. panah balik dari bawah),
     browser tidak mau scroll balik sejauh itu dan target tetap tertutup
     bar daftar isi yang sticky. Jadi lompatan footnote digeser sendiri
     supaya target berhenti tepat di bawah bar. */
  (function () {
    var article = document.querySelector("[data-article]");
    if (!article) return;

    function footnoteTarget(hash) {
      if (!hash || hash.indexOf("#fn") !== 0) return null;
      return document.getElementById(hash.slice(1));
    }

    function jumpTo(target) {
      var toc = document.querySelector(".toc");
      var stickyBottom = 0;
      if (toc && !toc.hidden) {
        var tocRect = toc.getBoundingClientRect();
        if (tocRect.height > 0) stickyBottom = tocRect.bottom;
      }
      var rect = target.getBoundingClientRect();
      var y = window.scrollY + rect.top - (stickyBottom + 12);
      if (y < 0) y = 0;
      /* Sekali lompat: animasi scroll yang panjang membuat target sempat
         terlihat tertutup bar selama perjalanan. */
      window.scrollTo({ top: y, behavior: "auto" });
      if (history.pushState) {
        try { history.pushState(null, "", "#" + target.id); } catch (error) {}
      }
    }

    article.addEventListener("click", function (event) {
      var link = event.target.closest("a[href^='#fn']");
      if (!link) return;
      var target = footnoteTarget(link.getAttribute("href"));
      if (!target) return;
      event.preventDefault();
      jumpTo(target);
    });

    if (location.hash && location.hash.indexOf("#fn") === 0) {
      var initial = footnoteTarget(location.hash);
      if (initial) {
        window.setTimeout(function () { jumpTo(initial); }, 60);
      }
    }
  })();

  /* Gambar di dalam isi: biarkan gambar pertama dimuat langsung */
  var articleForImages = document.querySelector("[data-article]");

  if (articleForImages) {
    var images = articleForImages.querySelectorAll("img");
    images.forEach(function (image, index) {
      if (index === 0) return;
      if (!image.hasAttribute("loading")) image.setAttribute("loading", "lazy");
      if (!image.hasAttribute("decoding")) image.setAttribute("decoding", "async");
    });
  }

  /* Kutipan X/Threads dirapikan oleh assets/js/tweet-fallback.js */

  /* Tautan isi esai/halaman dibuka di tab baru dan ditandai kotak panah. */
  function tandaiTautanIsi(scope) {
    var links = (scope || document).querySelectorAll(".prose a[href]");
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      if (a.classList.contains("tautan-tab-baru")) continue;
      var href = a.getAttribute("href");
      if (!href || href.charAt(0) === "#") continue;
      a.setAttribute("target", "_blank");
      a.setAttribute("rel", "noopener noreferrer");
      a.classList.add("tautan-tab-baru");
    }
  }

  tandaiTautanIsi();

  /* Intai #main, bukan .app-main: navigasi AJAX mengganti isi #main
     (node .app-main ikut terbuang), jadi observer lama tidak melihat
     halaman baru. #main sendiri tidak pernah diganti. */
  var isiUtama = document.getElementById("main") || document.querySelector(".app-main");
  if (isiUtama) {
    var tungguSunting = 0;
    new MutationObserver(function () {
      if (tungguSunting) return;
      tungguSunting = window.requestAnimationFrame(function () {
        tungguSunting = 0;
        tandaiTautanIsi(isiUtama);
      });
    }).observe(isiUtama, { childList: true, subtree: true });
  }

  /* Tombol "/" untuk fokus ke kolom pencarian */
  var searchInput = document.querySelector("#search-input");

  if (searchInput) {
    document.addEventListener("keydown", function (event) {
      if (event.key !== "/") return;
      if (event.target.closest("input, textarea, select")) return;

      event.preventDefault();
      searchInput.focus();
    });
  }

  /* Tombol kembali ke atas di kaki esai. Delegasi supaya tetap jalan
     setelah halaman diganti lewat navigasi AJAX. */
  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-to-top]");
    if (!button) return;
    event.preventDefault();

    var start = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (start <= 0 || reduceMotion) {
      window.scrollTo(0, 0);
      return;
    }

    var began = performance.now();
    function frame(now) {
      var p = Math.min(1, (now - began) / 600);
      var eased = 1 - Math.pow(1 - p, 3);
      window.scrollTo(0, start * (1 - eased));
      if (p < 1) window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
  });
})();
