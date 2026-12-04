(function () {
  "use strict";

  var ORIGIN = location.origin;
  var SKIP_PREFIXES = ["/assets/", "/coretan.json", "/tiles.json", "/search.json", "/atom.xml", "/feed.json", "/robots.txt"];
  var KEEP_SCRIPTS = ["metro.js", "ajax-nav.js", "tweet-fallback.js"];
  var DUR_OUT = 240;
  var DUR_IN = 480;
  var EASE = "cubic-bezier(0.1, 0.9, 0.2, 1)";
  var navigating = false;
  var visited = [location.pathname + location.search];
  var currentKey = location.pathname + location.search;

  var style = document.createElement("style");
  style.textContent = [
    "@keyframes mNavFadeOut{from{opacity:1}to{opacity:0}}",
    "@keyframes mNavFadeIn{from{opacity:0}to{opacity:1}}",
    "@keyframes mNavTitleOut{from{opacity:1;transform:translate3d(0,0,0)}to{opacity:0;transform:translate3d(0,-0.35em,0)}}",
    "@keyframes mNavTitleIn{from{opacity:0;transform:translate3d(0,0.55em,0)}to{opacity:1;transform:translate3d(0,0,0)}}",
    "#main.m-nav-out .app-main > :not(.pivot){animation:" + DUR_OUT + "ms " + EASE + " both}",
    "#main.m-nav-in .app-main > :not(.pivot){animation:" + DUR_IN + "ms " + EASE + " 40ms both}",
    "#main.m-nav-out .app-main > :not(.pivot){animation-name:mNavFadeOut}",
    "#main.m-nav-in .app-main > :not(.pivot){animation-name:mNavFadeIn}",
    "#main.m-nav-out>.page-title{animation-name:mNavTitleOut}",
    "#main.m-nav-in>.page-title{animation-name:mNavTitleIn}",
    "@media (prefers-reduced-motion:reduce){#main.m-nav-out .app-main>*,#main.m-nav-in .app-main>*{animation:none!important}}"
  ].join("\n");
  document.head.appendChild(style);

  function reduced() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function shouldAjax(raw) {
    try {
      var url = new URL(raw, ORIGIN);
      if (url.origin !== ORIGIN) return false;
      for (var i = 0; i < SKIP_PREFIXES.length; i += 1) {
        if (url.pathname.indexOf(SKIP_PREFIXES[i]) === 0) return false;
      }
      return true;
    } catch (error) {
      return false;
    }
  }

  function isDetail(path) {
    return /^\/(esai|coretan)\/\d{4}\/\d{2}\/\d{2}\//.test(path) ||
      /^\/coretan\/\d+\//.test(path);
  }

  /* Halaman daftar berhalaman: /esai, /esai/2/, /coretan/3/, dst. */
  function listPage(path) {
    var match = path.match(/^\/(esai|coretan)(?:\/(\d+))?\/?$/);
    if (!match) return null;
    return {
      section: match[1],
      page: match[2] ? parseInt(match[2], 10) : 1
    };
  }

  function wait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  /* Beri wallpaper transisi hanya saat pindah halaman, bukan saat menggeser
     beranda supaya parallax tetap mengikuti petak tanpa jeda. */
  var wallTimer = 0;
  function wallTransition(ms) {
    var root = document.documentElement;
    root.classList.add("wall-transition");
    window.clearTimeout(wallTimer);
    wallTimer = window.setTimeout(function () {
      root.classList.remove("wall-transition");
    }, ms || 1000);
  }

  /* Kembali ke puncak halaman dengan gerak naik yang halus. */
  function scrollUp() {
    var start = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (start <= 0 || reduced()) {
      window.scrollTo(0, 0);
      return;
    }
    var began = performance.now();
    var duration = 480;
    function frame(now) {
      var p = Math.min(1, (now - began) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      window.scrollTo(0, start * (1 - eased));
      if (p < 1) window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
  }

  function clearClasses() {
    main.classList.remove("m-nav-out", "m-nav-in");
  }

  function loadPageAssets(doc) {
    document.querySelectorAll("[data-page-asset]").forEach(function (old) { old.remove(); });
    if (!doc) return;
    Array.prototype.slice.call(doc.querySelectorAll("link[rel='stylesheet'], style")).forEach(function (old) {
      if (old.tagName === "LINK") {
        var href = old.getAttribute("href") || "";
        if (href.indexOf("metro.css") !== -1) return;
        if (document.head.querySelector('link[rel="stylesheet"][href="' + href + '"]')) return;
      }
      var clone = old.cloneNode(true);
      clone.setAttribute("data-page-asset", "");
      document.head.appendChild(clone);
    });
  }

  function loadPageScripts(doc) {
    document.querySelectorAll("script[data-page-script]").forEach(function (old) { old.remove(); });
    if (!doc) return;
    var scripts = Array.prototype.slice.call(doc.querySelectorAll("body > script[src]"));
    scripts.forEach(function (old) {
      var src = old.getAttribute("src") || "";
      if (KEEP_SCRIPTS.some(function (name) { return src.indexOf(name) !== -1; })) return;
      var script = document.createElement("script");
      script.src = src;
      script.defer = true;
      script.setAttribute("data-page-script", "");
      document.body.appendChild(script);
    });

    Array.prototype.slice.call(doc.querySelectorAll("body > script:not([src])")).forEach(function (old) {
      var script = document.createElement("script");
      script.textContent = old.textContent;
      script.setAttribute("data-page-script", "");
      document.body.appendChild(script);
    });
  }

  var main = document.getElementById("main");
  var homeCache = null;

  function scatterHome(hold) {
    var tiles = Array.prototype.slice.call(main.querySelectorAll(".tile"));
    var titles = Array.prototype.slice.call(main.querySelectorAll(".group__title, .starthead__title"));
    if (!tiles.length) return Promise.resolve();
    var reset = function () {
      tiles.forEach(function (tile) {
        tile.style.removeProperty("opacity");
        tile.style.removeProperty("transform");
        tile.style.removeProperty("transform-origin");
      });
      titles.forEach(function (title) {
        title.style.removeProperty("opacity");
        title.style.removeProperty("transform");
        title.style.removeProperty("transform-origin");
      });
    };

    if (reduced() || typeof tiles[0].animate !== "function") {
      if (!hold) reset();
      return Promise.resolve();
    }

    var pan = main.querySelector("[data-pan]");
    var box = pan ? pan.getBoundingClientRect() : main.getBoundingClientRect();
    var hingeX = box.left - box.width * 0.3;
    var viewX = box.left + box.width / 2;
    var viewY = window.innerHeight / 2;
    var perspective = Math.max(420, box.width);
    var rects = new Map(tiles.map(function (tile) { return [tile, tile.getBoundingClientRect()]; }));
    var rows = new Map();
    var row = -1;
    var lastTop = null;

    tiles.forEach(function (tile) {
      var top = rects.get(tile).top;
      if (lastTop === null || Math.abs(top - lastTop) > 8) {
        row += 1;
        lastTop = top;
      }
      rows.set(tile, row);
    });

    function swing(rect, angle, scale) {
      return "translate(" + (viewX - rect.left) + "px," + (viewY - rect.top) + "px) " +
        "perspective(" + perspective + "px) " +
        "translate(" + (rect.left - viewX) + "px," + (rect.top - viewY) + "px) " +
        "translate(" + (hingeX - rect.left) + "px,0) rotateY(" + angle + "deg) " +
        "translate(" + (rect.left - hingeX) + "px,0) scale(" + scale + ")";
    }

    var maxRow = row;
    var outEase = "cubic-bezier(.45,0,1,1)";
    var tileAnims = tiles.map(function (tile) {
      var rect = rects.get(tile);
      var delay = Math.max(0, maxRow - rows.get(tile)) * 33;

      tile.style.transformOrigin = "0 0";
      return tile.animate([
        { transform: swing(rect, 0, 1), opacity: 1 },
        { transform: swing(rect, -16, 1), opacity: 0.75, offset: 0.55 },
        { transform: swing(rect, -32, 1), opacity: 0 }
      ], { duration: 150, delay: delay, easing: outEase, fill: "forwards" });
    });

    /* Judul grup ikut memudar dan bergeser keluar bersama petaknya. */
    var titleAnims = titles.map(function (title, i) {
      title.style.transformOrigin = "0 50%";
      return title.animate([
        { opacity: 1, transform: "translateX(0)" },
        { opacity: 0, transform: "translateX(-28px)" }
      ], { duration: 180, delay: i * 35, easing: outEase, fill: "forwards" });
    });

    var anims = tileAnims.concat(titleAnims);

    /* Tunggu Animation-nya, bukan promise-nya: anim.cancel() hanya ada di Animation. */
    return Promise.all(anims.map(function (anim) {
      return anim.finished.catch(function () {});
    })).then(function () {
      if (hold) {
        window.metroRestoreHome = function () {
          anims.forEach(function (anim) { anim.cancel(); });
          reset();
          tiles.forEach(function (tile) { tile.style.opacity = "1"; });
          if (window.metroReplayIntro) window.metroReplayIntro(true, true);
          window.metroRestoreHome = null;
        };
        return;
      }
      anims.forEach(function (anim) { anim.cancel(); });
      reset();
    });
  }

  window.metroScatterHome = scatterHome;

  function closeCharm() {
    var charm = document.querySelector("[data-search-charm]");
    if (!charm) return;
    charm.classList.remove("is-open");
    charm.setAttribute("aria-hidden", "true");
    var open = document.querySelector("[data-search-open]");
    if (open) open.setAttribute("aria-expanded", "false");
  }

  async function navigate(raw, push) {
    if (navigating || !main) return;
    navigating = true;
    closeCharm();

    try {
      var url = new URL(raw, ORIGIN);
      var path = url.pathname;
      var key = path + url.search;
      /* Tautan daftar isi dan footnote hanya mengubah hash. Itu urusan
         browser (gulir ke anchor), bukan pindah halaman — jangan geser. */
      if (key === currentKey) return;
      var seen = visited.indexOf(key);
      var goingBack = !push || seen >= 0;
      if (goingBack) {
        if (seen >= 0) visited.length = seen + 1;
        else if (visited.length > 1) visited.pop();
      } else {
        visited.push(key);
      }

      /* Halaman daftar: arah geser mengikuti nomor halaman, bukan riwayat.
         Tanpa ini, "Selanjutnya" kadang hanya memudar tanpa geseran. */
      var fromList = listPage(location.pathname);
      var toList = listPage(path);
      var paging = !!(fromList && toList &&
        fromList.section === toList.section && fromList.page !== toList.page);
      if (paging) goingBack = toList.page < fromList.page;

      window.metroDirection = goingBack ? -1 : 1;
      var slide = isDetail(path);
      var fromDetail = isDetail(location.pathname);
      var leavingHome = document.body.classList.contains("is-home");
      var toHome = path === "/";
      var contentSlide = !leavingHome && !toHome &&
        (slide || goingBack || fromDetail || paging);

      var freshHome = toHome && !homeCache;
      var restoreHomeScroll = toHome && !freshHome && !url.hash &&
        homeCache && homeCache.scrollTop > 0;
      if (leavingHome) {
        var cachedPan = main.querySelector("[data-pan]");
        homeCache = {
          children: Array.prototype.slice.call(main.childNodes),
          bodyClass: document.body.className,
          title: document.title,
          panLeft: cachedPan ? cachedPan.scrollLeft : 0,
          scrollTop: window.pageYOffset || document.documentElement.scrollTop || 0
        };
      }

      var doc = null;
      var incoming = null;
      if (!toHome || freshHome) {
        var response = await fetch(raw, { credentials: "same-origin" });
        if (!response.ok) throw new Error("HTTP " + response.status);
        doc = new DOMParser().parseFromString(await response.text(), "text/html");
        incoming = doc.getElementById("main");
        if (!incoming) throw new Error("no #main");
      }

      /* Pindah tab: halaman lama tetap terlihat selagi isi bergeser keluar. */
      var pivotNav = null;
      var oldPivot = main.querySelector(".pivot");
      var newActive = doc && doc.querySelector(".pivot__item.is-active");
      if (oldPivot && newActive) {
        var wanted = newActive.textContent.replace(/\d+$/, "").trim();
        var oldActive = oldPivot.querySelector(".pivot__item.is-active");
        var current = oldActive ? oldActive.textContent.replace(/\d+$/, "").trim() : "";
        if (wanted !== current) {
          var oldItems = Array.prototype.slice.call(oldPivot.querySelectorAll(".pivot__item"));
          var at = -1;
          for (var pi = 0; pi < oldItems.length; pi += 1) {
            if (oldItems[pi].textContent.replace(/\d+$/, "").trim() === wanted) {
              at = pi;
              break;
            }
          }
          if (at >= 0) pivotNav = { strip: oldPivot, at: at };
        }
      }

      clearClasses();
      if (leavingHome) {
        wallTransition(1100);
        await scatterHome();
      } else if (toHome && window.metroHingeOut) {
        window.metroHingeOut(main);
        if (!reduced()) await wait(300);
      } else if (pivotNav && window.metroPivotOut) {
        var pivotOut = window.metroPivotOut(pivotNav.strip, pivotNav.at);
        pivotNav.going = pivotOut.going;
        if (!reduced() && pivotOut.duration) await wait(pivotOut.duration);
      } else if (contentSlide && window.metroContentOut) {
        var contentOut = window.metroContentOut(main, goingBack);
        if (!reduced() && contentOut.duration) await wait(contentOut.duration);
      } else {
        main.classList.add("m-nav-out");
        if (!reduced()) await wait(DUR_OUT);
      }

      if (toHome) {
        wallTransition(1100);
        loadPageAssets(null);
        document.title = freshHome ? doc.title : homeCache.title;
        document.body.className = freshHome ? doc.body.className : homeCache.bodyClass;
        document.documentElement.classList.remove("wall-pending");
        if (freshHome) {
          main.replaceChildren.apply(main, Array.prototype.map.call(
            incoming.childNodes,
            function (node) { return document.importNode(node, true); }
          ));
          homeCache = {
            children: Array.prototype.slice.call(main.childNodes),
            bodyClass: document.body.className,
            title: document.title,
            panLeft: 0,
            scrollTop: 0
          };
          if (window.metroInitHome) window.metroInitHome();
          if (window.metroInitQuote) window.metroInitQuote();
          if (window.metroSyncWallLink) window.metroSyncWallLink();
        } else {
          main.replaceChildren.apply(main, homeCache.children);
          var cachedPan = main.querySelector("[data-pan]");
          if (cachedPan && window.metroSetPan) {
            window.metroSetPan(homeCache.panLeft || 0);
            window.requestAnimationFrame(function () {
              window.metroSetPan(homeCache.panLeft || 0);
            });
          } else if (cachedPan) {
            cachedPan.scrollLeft = homeCache.panLeft || 0;
          }
          if (restoreHomeScroll) {
            var savedScroll = homeCache.scrollTop;
            /* Pulihkan dulu sebelum metroReplayIntro mengukur petak yang
               terlihat. Kalau ditunda ke rAF, animasi diukur saat halaman
               masih di atas dan petak yang kembali terlihat tidak beranimasi. */
            window.scrollTo(0, savedScroll);
            window.requestAnimationFrame(function () {
              window.scrollTo(0, savedScroll);
              window.requestAnimationFrame(function () {
                window.scrollTo(0, savedScroll);
              });
            });
          }
        }
        if (window.metroParallax) window.metroParallax();
        if (window.metroReplayIntro) {
          if (freshHome) {
            window.setTimeout(function () { window.metroReplayIntro(); }, 60);
          } else {
            window.metroReplayIntro(true);
          }
        }
      } else {
        loadPageAssets(doc);
        document.title = doc.title;
        document.body.className = doc.body.className;
        document.documentElement.classList.remove("wall-pending");
        main.replaceChildren.apply(main, Array.prototype.map.call(
          incoming.childNodes,
          function (node) { return document.importNode(node, true); }
        ));
        if (window.metroParallax) window.metroParallax();
        if (window.metroInitToc) window.metroInitToc();
      }

      if (pivotNav && pivotNav.going && window.metroPivotIn) {
        window.metroPivotIn(main, pivotNav.going);
      } else if (!toHome && leavingHome) {
        /* Masuk subdirektori dari beranda: hinge, seperti petak. */
        if (window.metroReplayPivot) window.metroReplayPivot(main);
        if (window.metroPlayContent) window.metroPlayContent(main);
      } else if (contentSlide && window.metroSlideContent) {
        /* Buka esai/coretan: geser masuk seperti pindah tab. */
        window.metroSlideContent(main, goingBack);
      }

      if (!url.hash && !restoreHomeScroll) scrollUp();
      clearClasses();
      if (!toHome && !pivotNav && !leavingHome && !contentSlide) {
        main.classList.add("m-nav-in");
      }
      var inDone = reduced() ? Promise.resolve() : wait(pivotNav ? 680 : contentSlide ? 820 : DUR_IN + 40);

      if (!toHome) loadPageScripts(doc);
      else loadPageScripts(null);
      currentKey = key;
      if (push) history.pushState(null, "", raw);
      if (url.hash) {
        var target = document.getElementById(url.hash.slice(1));
        if (target) target.scrollIntoView();
      }

      await inDone;
      clearClasses();
    } catch (error) {
      console.error("ajax-nav:", error);
      location.href = raw;
    } finally {
      navigating = false;
    }
  }

  document.addEventListener("click", function (event) {
    var link = event.target.closest("a[href]");
    if (!link || event.defaultPrevented) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download")) return;

    var raw = link.getAttribute("href");
    if (!raw || raw.charAt(0) === "#" || /^(mailto:|tel:|javascript:)/.test(raw)) return;
    var target = new URL(raw, ORIGIN);
    var full = target.href;
    if (!shouldAjax(full) || full === location.href) return;
    /* Hash pada halaman yang sama ditangani browser,包括 tautan yang
       ditulis dengan URL lengkap bukan sekadar "#...". */
    if (target.pathname + target.search === currentKey) return;

    event.preventDefault();
    event.stopPropagation();
    navigate(full, true);
  });

  window.addEventListener("popstate", function () {
    if (!shouldAjax(location.href)) {
      location.reload();
      return;
    }
    navigate(location.href, false);
  });

  history.replaceState(null, "", location.href);
})();
