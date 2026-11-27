/*
 * Kartu statis pengganti embed X/Twitter dan Threads.
 * X: data dari api.fxtwitter.com, cache 7 hari, fallback ke teks blockquote
 * kalau API gagal. Threads: datanya disiapkan plugin Jekyll saat build dari
 * halaman /embed, jadi browser tidak perlu menghubungi Threads.
 * Gambar dari CDN X/Threads dilewatkan wsrv.nl agar tahan blokir dan kedaluwarsa.
 */
(function () {
  'use strict';

  var SELECTOR = 'blockquote.twitter-tweet';
  var API = 'https://api.fxtwitter.com/i/status/';
  var MEDIA_PROXY = 'https://wsrv.nl/';
  var CACHE_PREFIX = 'tweet-fallback-v1:';
  var CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
  var FETCH_TIMEOUT = 8000;

  var X_LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>';
  var THREADS_LOGO = '<svg viewBox="0 0 976.98 1082" aria-hidden="true" focusable="false"><path fill="currentColor" d="M770.347,500.347c-1.355-156.85-86.386-251.367-230.025-251.367-95.872,0-176.499,43.362-218.846,112.472l92.823,64.705c24.053-37.942,57.252-69.448,118.231-69.448,68.77,0,104.341,38.281,114.504,109.423-33.2-5.081-66.399-7.791-100.615-7.791-185.646,0-273.049,84.015-273.049,195.131,0,113.149,87.403,179.548,216.136,179.548,141.267,0,225.621-95.194,260.176-213.086,35.91,16.261,60.64,54.203,60.64,111.116,0,152.447-175.822,235.446-324.881,235.446-219.862,0-363.501-144.316-363.501-379.084,0-287.616,190.05-471.907,445.483-471.907,171.418,0,256.11,75.207,313.701,176.16l94.856-66.399C913.308,94.501,773.396,1,563.358,1,228.653,1,.999,238.478.999,583.008c0,315.057,222.911,497.992,488.507,497.992,219.523,0,441.418-128.055,441.418-347.24,0-114.504-65.721-190.389-160.577-233.413ZM485.441,718.854c-48.444,0-91.129-23.036-91.129-65.383,0-66.738,81.983-87.064,162.271-87.064,30.489,0,60.301,2.032,86.725,7.792-18.971,86.725-75.207,144.655-157.867,144.655Z"/></svg>';
  var CHECK = '<svg class="tweet-fallback__badge" viewBox="0 0 24 24" aria-label="Terverifikasi" role="img"><path fill="currentColor" d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81C14.67 2.63 13.43 1.75 12 1.75s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91C2.63 9.33 1.75 10.57 1.75 12s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34zm-11.71 4.2L6.8 12.46l1.41-1.42 2.26 2.26 4.8-5.23 1.47 1.36-6.2 6.77z"/></svg>';
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M8 5.14v13.72L19 12z"/></svg>';
  var CHEVRON_LEFT = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M15 5l-7 7 7 7"/></svg>';
  var CHEVRON_RIGHT = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>';

  var pending = [];      // antrean fetch agar tidak membanjiri API
  var activeFetches = 0;
  var MAX_FETCHES = 2;
  var enhanceFrame = 0;
  var enhanceRoots = [];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function findId(bq) {
    var links = bq.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var match = links[i].getAttribute('href').match(/\/status\/(\d+)/);
      if (match) return match[1];
    }
    var raw = bq.textContent.match(/\/status\/(\d+)/);
    return raw ? raw[1] : null;
  }

  function proxied(url, width, height) {
    if (!url) return '';
    var params = ['url=' + encodeURIComponent(url), 'w=' + (width || 1200), 'q=85'];
    if (height) {
      params.push('h=' + height, 'fit=cover');
    }
    return MEDIA_PROXY + '?' + params.join('&');
  }

  // Coba URL asli dulu; kalau gagal (mis. diblokir Firefox), pakai proxy.
  function loadImage(img, url, proxyUrl, onFail) {
    if (!url) {
      if (onFail) onFail();
      return;
    }

    var triedProxy = false;

    img.addEventListener('load', function () {
      img.classList.add('is-loaded');
    });
    img.addEventListener('error', function () {
      if (!triedProxy && proxyUrl && proxyUrl !== url) {
        triedProxy = true;
        img.src = proxyUrl;
        return;
      }
      if (onFail) onFail();
    });

    img.referrerPolicy = 'no-referrer';
    img.src = url;
  }

  function buildCarousel(items, options) {
    options = options || {};

    var root = el('div', 'media-carousel' + (options.className ? ' ' + options.className : ''));
    root.setAttribute('role', 'region');
    root.setAttribute('aria-roledescription', 'carousel');
    root.setAttribute('aria-label', options.label || 'Galeri gambar');

    var viewport = el('div', 'media-carousel__viewport');
    viewport.tabIndex = 0;
    viewport.setAttribute('aria-label', 'Geser atau gunakan tombol panah kiri dan kanan');

    var track = el('div', 'media-carousel__track');
    items.forEach(function (item) {
      var slide = el('div', 'media-carousel__slide');
      slide.appendChild(item);
      track.appendChild(slide);
    });
    viewport.appendChild(track);
    root.appendChild(viewport);

    var count = items.length;
    var current = 0;
    var counter = el('span', 'media-carousel__count', '1 / ' + count);
    root.appendChild(counter);

    var prev = el('button', 'media-carousel__nav media-carousel__nav--prev');
    prev.type = 'button';
    prev.setAttribute('aria-label', 'Gambar sebelumnya');
    prev.innerHTML = CHEVRON_LEFT;

    var next = el('button', 'media-carousel__nav media-carousel__nav--next');
    next.type = 'button';
    next.setAttribute('aria-label', 'Gambar berikutnya');
    next.innerHTML = CHEVRON_RIGHT;

    root.appendChild(prev);
    root.appendChild(next);

    var dots = [];
    if (count <= 8) {
      var dotsWrap = el('div', 'media-carousel__dots');
      for (var i = 0; i < count; i++) {
        (function (index) {
          var dot = el('button', 'media-carousel__dot');
          dot.type = 'button';
          dot.setAttribute('aria-label', 'Gambar ' + (index + 1));
          dot.addEventListener('click', function () { go(index); });
          dotsWrap.appendChild(dot);
          dots.push(dot);
        })(i);
      }
      root.appendChild(dotsWrap);
    }

    // Posisi snap tiap slide dalam isi yang bisa di-scroll. Dihitung dari
    // posisi layout aslinya (bukan index × lebar yang dibulatkan), jadi target
    // animasi tepat di titik snap dan tidak ada koreksi satu piksel di ujung.
    function slideTarget(index) {
      var slide = track.children[index];
      if (!slide) return 0;
      return slide.getBoundingClientRect().left -
        viewport.getBoundingClientRect().left + viewport.scrollLeft;
    }

    function activeIndex() {
      var best = 0;
      var bestDistance = Infinity;
      for (var i = 0; i < count; i++) {
        var distance = Math.abs(slideTarget(i) - viewport.scrollLeft);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      }
      return best;
    }

    function fitHeight() {
      var slide = track.children[current];
      if (!slide) return;
      var image = slide.querySelector('img');
      var height = image
        ? image.getBoundingClientRect().height
        : slide.getBoundingClientRect().height;
      if (height > 0) viewport.style.height = Math.ceil(height) + 'px';
    }

    function render(index, force) {
      var next = Math.max(0, Math.min(count - 1, index));
      var changed = next !== current;
      current = next;
      counter.textContent = (current + 1) + ' / ' + count;
      dots.forEach(function (dot, dotIndex) {
        dot.classList.toggle('is-active', dotIndex === current);
        if (dotIndex === current) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
      if (changed || force) fitHeight();
    }

    function paint() {
      render(activeIndex(), false);
    }

    // Navigasi tombol/titik pakai geseran halus. Selama animasi berjalan,
    // pembaruan dari event scroll diabaikan agar penghitung dan tinggi frame
    // tidak ikut melompat ke posisi antara.
    var programmaticTarget = null;
    var programmaticTimer = 0;

    function clearProgrammatic() {
      if (programmaticTarget !== null) {
        // Mendarat tepat di posisi slide dulu, baru hidupkan snap lagi.
        // Kalau snap dihidupkan sebelum posisinya pas, browser menambal
        // satu piksel di ujung dan itu yang terlihat seperti getar.
        viewport.scrollLeft = slideTarget(programmaticTarget);
      }
      programmaticTarget = null;
      viewport.style.scrollSnapType = '';
      if (programmaticTimer) {
        window.clearTimeout(programmaticTimer);
        programmaticTimer = 0;
      }
    }

    function go(index) {
      if (index < 0) index = count - 1;
      if (index >= count) index = 0;
      if (index === current) return;

      // Tinggi frame ikut beranimasi lewat transition CSS, sama seperti saat
      // digeser manual.
      render(index, true);

      programmaticTarget = index;
      // Matikan snap selama geseran tombol supaya browser tidak menambal
      // posisi di ujung animasi.
      viewport.style.scrollSnapType = 'none';
      viewport.scrollTo({ left: slideTarget(index), behavior: 'smooth' });

      if (programmaticTimer) window.clearTimeout(programmaticTimer);
      // Jaring pengaman kalau scrollend tidak tersedia/tidak terpicu.
      programmaticTimer = window.setTimeout(clearProgrammatic, 1200);
    }

    if ('onscrollend' in viewport) {
      viewport.addEventListener('scrollend', clearProgrammatic);
    }

    var ticking = false;
    viewport.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        ticking = false;
        // Selama animasi tombol berjalan, abaikan pembaruan supaya penghitung
        // dan tinggi frame tidak ikut melompat ke posisi antara. Posisi akhir
        // sudah pasti, jadi tidak perlu memeriksa jarak di sini.
        if (programmaticTarget !== null) return;
        paint();
      });
    }, { passive: true });

    prev.addEventListener('click', function () { go(current - 1); });
    next.addEventListener('click', function () { go(current + 1); });

    viewport.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(current - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(current + 1);
      }
    });

    // Jangan buka tautan gambar kalau geseran barusan cukup jauh.
    var downX = null;
    viewport.addEventListener('pointerdown', function (event) {
      downX = event.clientX;
      clearProgrammatic();
    });
    viewport.addEventListener('wheel', clearProgrammatic, { passive: true });
    viewport.addEventListener('click', function (event) {
      if (downX !== null && Math.abs(event.clientX - downX) > 8) {
        event.preventDefault();
        event.stopPropagation();
      }
      downX = null;
    }, true);

    window.addEventListener('resize', function () {
      clearProgrammatic();
      viewport.scrollLeft = slideTarget(current);
      fitHeight();
    });

    // Tinggi frame mengikuti gambar aktif, jadi gambar yang belum selesai
    // dimuat perlu memicu pengukuran ulang.
    Array.prototype.forEach.call(root.querySelectorAll('img'), function (image, index) {
      if (image.complete) return;
      image.addEventListener('load', function () {
        if (index === current) fitHeight();
      }, { once: true });
    });

    window.requestAnimationFrame(function () { render(0, true); });
    return root;
  }

  function readCache(id) {
    if (!id) return null;
    try {
      var raw = window.localStorage.getItem(CACHE_PREFIX + id);
      if (!raw) return null;
      var entry = JSON.parse(raw);
      if (!entry || !entry.savedAt || !entry.data) return null;
      if (Date.now() - entry.savedAt > CACHE_TTL) return null;
      return entry.data;
    } catch (error) {
      return null;
    }
  }

  function writeCache(id, data) {
    if (!id || !data) return;
    try {
      window.localStorage.setItem(CACHE_PREFIX + id, JSON.stringify({
        savedAt: Date.now(),
        data: data
      }));
    } catch (error) {
      // Kuota penuh / localStorage dimatikan — abaikan.
    }
  }

  function sizedUrl(url, size) {
    if (!url) return '';
    var value = url.replace(/[?&]name=[^&]*/g, '');
    value = value.replace(/[?&]$/, '');
    return value + (value.indexOf('?') === -1 ? '?' : '&') + 'name=' + size;
  }

  function normalize(tweet, id) {
    if (!tweet) return null;
    var author = tweet.author || {};
    var verification = author.verification || {};
    var media = tweet.media || {};
    var photos = (media.photos || []).slice(0, 4).map(function (photo) {
      return {
        url: sizedUrl(photo.url, 'large'),
        width: photo.width,
        height: photo.height
      };
    });
    var videos = (media.videos || []).slice(0, 1).map(function (video) {
      return {
        thumbnail: sizedUrl(video.thumbnail_url, 'large'),
        url: video.url || '',
        type: video.type || 'video',
        width: video.width || 0,
        height: video.height || 0
      };
    });

    return {
      name: author.name || '',
      handle: author.screen_name || '',
      avatar: author.avatar_url || '',
      verified: !!(verification.verified || author.is_blue_verified),
      text: tweet.text || '',
      date: tweet.created_at || '',
      photos: photos,
      videos: videos,
      sensitive: !!tweet.possibly_sensitive,
      url: tweet.url || ('https://x.com/i/status/' + id)
    };
  }

  function doFetch(url) {
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? window.setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT) : 0;

    return window.fetch(url, {
      signal: controller ? controller.signal : undefined,
      headers: { Accept: 'application/json' },
      credentials: 'omit'
    }).then(function (response) {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      return response.json();
    }).then(function (payload) {
      if (timer) window.clearTimeout(timer);
      if (!payload || payload.code !== 200 || !payload.tweet) throw new Error('Data tidak valid');
      return payload.tweet;
    }).catch(function (error) {
      if (timer) window.clearTimeout(timer);
      throw error;
    });
  }

  function fetchTweet(id) {
    return new Promise(function (resolve, reject) {
      pending.push({ id: id, resolve: resolve, reject: reject });
      pump();
    });
  }

  function pump() {
    while (activeFetches < MAX_FETCHES && pending.length) {
      var task = pending.shift();
      activeFetches++;
      doFetch(API + encodeURIComponent(task.id)).then(function (tweet) {
        activeFetches--;
        pump();
        task.resolve(tweet);
      }, function (error) {
        activeFetches--;
        pump();
        task.reject(error);
      });
    }
  }

  function localText(bq) {
    var paragraph = bq.querySelector('p');
    if (!paragraph) return '';
    var clone = paragraph.cloneNode(true);

    Array.prototype.forEach.call(clone.querySelectorAll('br'), function (br) {
      br.replaceWith(document.createTextNode('\n'));
    });
    Array.prototype.forEach.call(clone.querySelectorAll('a'), function (link) {
      var href = link.getAttribute('href') || '';
      var text = link.textContent || '';
      if (/^pic\.(twitter|x)\.com\//.test(text) || /\/photo\/\d+$/.test(href)) {
        link.remove();
        return;
      }
      link.replaceWith(document.createTextNode(text));
    });

    return clone.textContent
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function localMeta(bq) {
    var text = bq.textContent || '';
    var match = text.match(/—\s*(.+?)\s*\(@([A-Za-z0-9_]+)\)/);
    var links = bq.querySelectorAll('a[href*="/status/"]');
    var statusLink = links.length ? links[0] : null;
    var dateLink = links.length ? links[links.length - 1] : null;
    var dateText = dateLink ? dateLink.textContent.trim() : '';

    // Sebagian blockquote hanya berisi URL status, bukan tanggal.
    if (/^https?:\/\//i.test(dateText)) dateText = '';

    var handle = match ? match[2] : '';
    if (!handle && statusLink) {
      var handleMatch = statusLink.getAttribute('href').match(
        /(?:x|twitter)\.com\/([A-Za-z0-9_]+)\/status\//
      );
      if (handleMatch) handle = handleMatch[1];
    }

    return {
      name: match ? match[1].trim() : '',
      handle: handle,
      dateText: dateText
    };
  }

  function appendTextWithLinks(parent, text) {
    var pattern = /https?:\/\/[^\s<]+/g;
    var lastIndex = 0;
    var match;

    while ((match = pattern.exec(text)) !== null) {
      var url = match[0].replace(/[),.;:!?]+$/, '');
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      if (url) {
        var link = el('a', null, url);
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        parent.appendChild(link);
      } else {
        parent.appendChild(document.createTextNode(match[0]));
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function formatDate(value) {
    if (!value) return '';
    var date = new Date(value);
    if (isNaN(date.getTime())) return value;
    try {
      return date.toLocaleDateString('id-ID', {
        day: 'numeric', month: 'short', year: 'numeric'
      });
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function showPosterLink(container, data, video) {
    container.replaceChildren();
    var link = el('a', 'tweet-fallback__video-link');
    link.href = data.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Lihat video di X');

    if (video.thumbnail) {
      var poster = el('img');
      poster.alt = '';
      poster.loading = 'lazy';
      poster.decoding = 'async';
      if (video.width && video.height) {
        poster.width = video.width;
        poster.height = video.height;
      }
      loadImage(poster, video.thumbnail, proxied(video.thumbnail, 1200), function () {
        poster.remove();
        link.classList.add('tweet-fallback__video-link--text');
        link.textContent = 'Lihat video di X ↗';
      });
      link.appendChild(poster);
    } else {
      link.classList.add('tweet-fallback__video-link--text');
      link.textContent = 'Lihat video di X ↗';
    }

    if (link.querySelector('img')) {
      var play = el('span', 'tweet-fallback__play');
      play.innerHTML = PLAY;
      link.appendChild(play);
    }
    container.appendChild(link);
  }

  function buildPhotoSlide(data, photo, index, total) {
    var link = el('a');
    link.href = data.url + (total > 1 ? '/photo/' + (index + 1) : '');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', total > 1
      ? 'Lihat gambar ' + (index + 1) + ' di X'
      : 'Lihat gambar di X');

    var image = el('img', 'tweet-fallback__photo');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    if (photo.width && photo.height) {
      image.width = photo.width;
      image.height = photo.height;
    }
    loadImage(image, photo.url, proxied(photo.url, 1600), function () {
      link.classList.add('tweet-fallback__media-note');
      link.removeAttribute('aria-label');
      link.textContent = 'Lihat gambar di X ↗';
    });
    link.appendChild(image);
    return link;
  }

  function buildMedia(data, id) {
    var photos = data.photos || [];
    var videos = data.videos || [];
    if (!photos.length && !videos.length) return null;

    var media;

    if (photos.length > 1) {
      // Banyak gambar: carousel, bukan grid, supaya tidak ada ruang kosong
      // dan gambar vertikal tidak memanjang ke bawah.
      var slides = photos.map(function (photo, index) {
        return buildPhotoSlide(data, photo, index, photos.length);
      });
      media = buildCarousel(slides, {
        label: 'Gambar postingan X',
        className: 'media-carousel--tweet'
      });
    } else if (photos.length === 1) {
      media = el('div', 'tweet-fallback__media');
      media.appendChild(buildPhotoSlide(data, photos[0], 0, 1));
    } else {
      media = el('div', 'tweet-fallback__media');
      var video = videos[0];
      var videoBox = el('div', 'tweet-fallback__video');

      if (video.url) {
        var player = el('video', 'tweet-fallback__player');
        if (video.thumbnail) player.poster = proxied(video.thumbnail, 1200);
        player.src = video.url;
        player.controls = video.type !== 'gif';
        player.loop = video.type === 'gif';
        player.muted = video.type === 'gif';
        player.autoplay = video.type === 'gif';
        player.playsInline = true;
        player.preload = 'metadata';
        player.setAttribute('playsinline', '');
        player.setAttribute('referrerpolicy', 'no-referrer');
        player.setAttribute('aria-label', video.type === 'gif' ? 'GIF dari postingan X' : 'Video dari postingan X');
        player.addEventListener('error', function () {
          showPosterLink(videoBox, data, video);
        }, { once: true });
        videoBox.appendChild(player);

        if (video.type === 'gif') {
          videoBox.appendChild(el('span', 'tweet-fallback__gif', 'GIF'));
        }
      } else {
        showPosterLink(videoBox, data, video);
      }

      media.appendChild(videoBox);
    }

    if (data.sensitive) {
      var wrap = el('div', 'tweet-fallback__media-wrap tweet-fallback__media-wrap--sensitive');
      wrap.appendChild(media);
      var reveal = el('button', 'tweet-fallback__reveal', 'Konten sensitif — klik untuk lihat');
      reveal.type = 'button';
      reveal.addEventListener('click', function () {
        wrap.classList.add('is-revealed');
        reveal.remove();
      });
      wrap.appendChild(reveal);
      return wrap;
    }

    return media;
  }

  function buildCard(bq, id, data) {
    var card = el('div', 'tweet-fallback');
    card.setAttribute('data-tweet-id', id || '');

    if (!data) {
      var meta = bq ? localMeta(bq) : { name: '', handle: '', dateText: '' };
      data = {
        name: meta.name,
        handle: meta.handle,
        avatar: '',
        verified: false,
        text: bq ? localText(bq) : '',
        date: '',
        dateText: meta.dateText,
        photos: [],
        videos: [],
        sensitive: false,
        url: id ? 'https://x.com/i/status/' + id : ''
      };
    }

    var head = el('div', 'tweet-fallback__head');

    if (data.avatar) {
      var avatar = el('img', 'tweet-fallback__avatar');
      avatar.alt = '';
      avatar.loading = 'lazy';
      avatar.decoding = 'async';
      loadImage(avatar, data.avatar, proxied(data.avatar, 96, 96), function () {
        avatar.remove();
      });
      head.appendChild(avatar);
    }

    var who = el('div', 'tweet-fallback__who');
    var name = el('span', 'tweet-fallback__name');
    name.appendChild(document.createTextNode(data.name || 'Postingan X'));
    if (data.verified) {
      var badge = el('span', 'tweet-fallback__badge-wrap');
      badge.innerHTML = CHECK;
      name.appendChild(badge);
    }
    who.appendChild(name);
    if (data.handle) who.appendChild(el('span', 'tweet-fallback__handle', '@' + data.handle));
    head.appendChild(who);

    var logo = el('span', 'tweet-fallback__logo');
    logo.innerHTML = X_LOGO;
    head.appendChild(logo);
    card.appendChild(head);

    if (data.text) {
      var text = el('div', 'tweet-fallback__text');
      appendTextWithLinks(text, data.text);
      card.appendChild(text);
    }

    var media = buildMedia(data, id);
    if (media) card.appendChild(media);

    var foot = el('div', 'tweet-fallback__foot');
    var dateText = data.dateText || formatDate(data.date);
    if (dateText) foot.appendChild(el('span', 'tweet-fallback__date', dateText));

    if (data.url) {
      var open = el('a', 'tweet-fallback__open', 'Lihat di X ↗');
      open.href = data.url;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      foot.appendChild(open);
    }
    if (foot.childNodes.length) card.appendChild(foot);

    return card;
  }

  /* Kartu embed dibuat belakangan (setelah isi halaman masuk), jadi ikut
     dianimasikan dengan gerak geser yang sama seperti blok konten. */
  function animateCard(card) {
    if (window.metroSlideIn) {
      window.metroSlideIn(card, window.metroDirection === -1);
    }
  }

  function fallback(bq, id) {
    if (!bq || bq.__twFallback) return;
    bq.__twFallback = true;

    var cached = id ? readCache(id) : null;
    var card = buildCard(bq, id, cached || null);
    bq.replaceWith(card);

    // Tanpa id atau sudah ada cache: kartu final. Kalau ada id, lengkapi
    // dengan data FxTwitter (media, avatar, centang, tanggal).
    if (!id || cached) {
      animateCard(card);
      return;
    }

    fetchTweet(id).then(function (tweet) {
      var data = normalize(tweet, id);
      if (!data) throw new Error('Data kosong');
      writeCache(id, data);
      if (!card.isConnected) return;
      var finalCard = buildCard(null, id, data);
      card.replaceWith(finalCard);
      animateCard(finalCard);
    }).catch(function () {
      // Kartu lokal sudah tampil; biarkan.
    });
  }

  // Data Threads sudah disiapkan plugin Jekyll saat build, jadi browser tidak
  // perlu mengambil apa pun dari Threads. Gambar tetap lewat wsrv.nl karena
  // URL CDN Threads memakai tanda tangan yang cepat kedaluwarsa.
  function buildThreadsPhotoSlide(data, photo, index, total) {
    var link = el('a');
    link.href = data.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', total > 1
      ? 'Lihat gambar ' + (index + 1) + ' di Threads'
      : 'Lihat gambar di Threads');

    var image = el('img', 'tweet-fallback__photo');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    loadImage(image, photo.url, '', function () {
      link.classList.add('tweet-fallback__media-note');
      link.removeAttribute('aria-label');
      link.textContent = 'Lihat gambar di Threads ↗';
    });
    link.appendChild(image);
    return link;
  }

  function buildThreadsVideo(data, photos) {
    var box = el('div', 'tweet-fallback__media');
    var link = el('a', 'tweet-fallback__video-link');
    link.href = data.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Lihat video di Threads');

    var poster = photos[0];
    if (poster) {
      var image = el('img');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      loadImage(image, poster.url, '', function () {
        image.remove();
        link.classList.add('tweet-fallback__video-link--text');
        link.textContent = 'Lihat video di Threads ↗';
      });
      link.appendChild(image);

      var play = el('span', 'tweet-fallback__play');
      play.innerHTML = PLAY;
      link.appendChild(play);
    } else {
      link.classList.add('tweet-fallback__video-link--text');
      link.textContent = 'Lihat video di Threads ↗';
    }

    box.appendChild(link);
    return box;
  }

  function buildThreadsMedia(data) {
    var photos = data.photos || [];
    if (data.video) return buildThreadsVideo(data, photos);
    if (!photos.length) return null;

    if (photos.length > 1) {
      var slides = photos.map(function (photo, index) {
        return buildThreadsPhotoSlide(data, photo, index, photos.length);
      });
      return buildCarousel(slides, {
        label: 'Gambar postingan Threads',
        className: 'media-carousel--tweet'
      });
    }

    var media = el('div', 'tweet-fallback__media');
    media.appendChild(buildThreadsPhotoSlide(data, photos[0], 0, 1));
    return media;
  }

  function hasThreadsQuoteContent(quote) {
    return !!(quote && (quote.text || (quote.photos && quote.photos.length) || quote.video));
  }

  // Caption post sendiri sudah tampil di halaman, jadi kartu quote cukup
  // menampilkan postingan yang dikutip. Bentuknya disamakan dengan kartu
  // Threads biasa. Tautan tetap mengarah ke post utama karena halaman /embed
  // tidak menyertakan permalink postingan yang dikutip.
  function threadsCardData(data) {
    var quote = data.quote;
    if (!hasThreadsQuoteContent(quote)) return data;

    return {
      id: data.id,
      url: data.url,
      name: quote.name,
      handle: quote.handle,
      avatar: quote.avatar,
      text: quote.text,
      date: quote.date,
      photos: quote.photos || [],
      video: !!quote.video,
      quote: null,
      unavailable: false
    };
  }

  function buildThreadsCard(data) {
    data = threadsCardData(data);
    var card = el('div', 'tweet-fallback threads-fallback');
    if (data.id) card.setAttribute('data-threads-id', data.id);

    var head = el('div', 'tweet-fallback__head');
    if (data.avatar) {
      var avatar = el('img', 'tweet-fallback__avatar');
      avatar.alt = '';
      avatar.loading = 'lazy';
      avatar.decoding = 'async';
      loadImage(avatar, data.avatar, '', function () {
        avatar.remove();
      });
      head.appendChild(avatar);
    }

    var handle = data.handle || '';
    var display = data.name || handle || 'Postingan Threads';
    if (handle && display === handle) display = '@' + display;

    var who = el('div', 'tweet-fallback__who');
    who.appendChild(el('span', 'tweet-fallback__name', display));
    if (handle && data.name && data.name.replace(/^@/, '') !== handle) {
      who.appendChild(el('span', 'tweet-fallback__handle', '@' + handle));
    }
    head.appendChild(who);

    var logo = el('span', 'tweet-fallback__logo');
    logo.innerHTML = THREADS_LOGO;
    head.appendChild(logo);
    card.appendChild(head);

    if (data.text) {
      var text = el('div', 'tweet-fallback__text');
      appendTextWithLinks(text, data.text);
      card.appendChild(text);
    }

    var media = buildThreadsMedia(data);
    if (media) card.appendChild(media);

    var foot = el('div', 'tweet-fallback__foot');
    if (data.date) foot.appendChild(el('span', 'tweet-fallback__date', data.date));

    if (data.url) {
      var open = el('a', 'tweet-fallback__open', 'Lihat di Threads ↗');
      open.href = data.url;
      open.target = '_blank';
      open.rel = 'noopener noreferrer';
      foot.appendChild(open);
    }
    if (foot.childNodes.length) card.appendChild(foot);

    return card;
  }

  function threadsFallbackData(node) {
    var url = node.getAttribute('data-threads-url') || '';
    var match = url.match(/threads\.(?:com|net)\/@([^/]+)/);
    var handle = match ? match[1] : '';
    return {
      id: '',
      url: url,
      name: handle,
      handle: handle,
      avatar: '',
      text: 'Pratinjau postingan ini tidak tersedia. Buka di Threads untuk melihat isinya.',
      date: '',
      photos: [],
      video: false,
      quote: null,
      unavailable: true
    };
  }

  function enhanceThreads(root) {
    var nodes = [];

    if (root.nodeType === 1 && root.matches && root.matches('.threads-fallback[data-threads]')) {
      nodes.push(root);
    }
    if (root.querySelectorAll) {
      nodes = nodes.concat(Array.prototype.slice.call(
        root.querySelectorAll('.threads-fallback[data-threads]')
      ));
    }

    nodes.forEach(function (placeholder) {
      if (placeholder.__threadsReady) return;
      placeholder.__threadsReady = true;

      var data = null;
      try {
        data = JSON.parse(placeholder.getAttribute('data-threads') || '');
      } catch (error) {
        data = null;
      }

      var card = buildThreadsCard(data || threadsFallbackData(placeholder));
      placeholder.replaceWith(card);
      animateCard(card);
    });
  }

  function isImageBlock(node) {
    if (!node || node.nodeType !== 1) return false;
    if (node.closest('.media-carousel, .tweet-fallback')) return false;
    if (node.querySelector('video, iframe, blockquote, .media-carousel, .tweet-fallback')) return false;

    var images = node.matches('img')
      ? [node]
      : Array.prototype.slice.call(node.querySelectorAll('img'));
    if (!images.length) return false;

    // Blok harus murni gambar; kalau ada teks (mis. caption), biarkan apa adanya.
    var clone = node.cloneNode(true);
    Array.prototype.forEach.call(clone.querySelectorAll('img'), function (img) {
      img.remove();
    });
    return clone.textContent.trim() === '';
  }

  function collectImageGroups(root) {
    var groups = [];
    var run = [];
    var images = [];

    function flush() {
      if (images.length > 1) groups.push({ nodes: run, images: images });
      run = [];
      images = [];
    }

    Array.prototype.forEach.call(root.childNodes, function (child) {
      if (child.nodeType === 3) {
        if (child.textContent.trim()) flush();
        return;
      }
      if (child.nodeType !== 1) {
        flush();
        return;
      }
      if (isImageBlock(child)) {
        run.push(child);
        Array.prototype.push.apply(images, child.matches('img')
          ? [child]
          : Array.prototype.slice.call(child.querySelectorAll('img')));
      } else {
        flush();
      }
    });
    flush();

    return groups;
  }

  function buildDirectCarousel(images) {
    var slides = images.map(function (img, index) {
      var originalLink = img.closest('a');
      var link = el('a');
      link.href = originalLink ? originalLink.href : (img.currentSrc || img.src);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', 'Lihat gambar ' + (index + 1) + ' ukuran penuh');

      var clone = img.cloneNode(false);
      clone.removeAttribute('id');
      clone.removeAttribute('aria-hidden');
      if (!clone.getAttribute('alt')) clone.alt = '';
      link.appendChild(clone);
      return link;
    });

    return buildCarousel(slides, { label: 'Galeri gambar' });
  }

  function enhanceGalleries(root) {
    var bodies = [];

    if (root.nodeType === 1) {
      if (root.classList && root.classList.contains('coretan-body')) bodies.push(root);
      if (root.closest) {
        var parentBody = root.closest('.coretan-card__body, .prose');
        if (parentBody) bodies.push(parentBody);
      }
    }

    if (root.querySelectorAll) {
      bodies = bodies.concat(Array.prototype.slice.call(root.querySelectorAll('.coretan-card__body, .prose')));
    }

    bodies = bodies.filter(function (body, index) {
      return bodies.indexOf(body) === index;
    });

    bodies.forEach(function (body) {
      collectImageGroups(body).forEach(function (group) {
        var parent = group.nodes[0].parentNode;
        if (!parent) return;

        var carousel = buildDirectCarousel(group.images);
        parent.insertBefore(carousel, group.nodes[0]);
        group.nodes.forEach(function (node) {
          node.remove();
        });
      });
    });
  }

  function enhance(root) {
    if (!root) return;
    var nodes = [];

    if (root.nodeType === 1 && root.matches && root.matches(SELECTOR)) {
      nodes.push(root);
    }
    if (root.querySelectorAll) {
      nodes = nodes.concat(Array.prototype.slice.call(root.querySelectorAll(SELECTOR)));
    }

    nodes.forEach(function (bq) {
      fallback(bq, findId(bq));
    });

    enhanceThreads(root);
    enhanceGalleries(root);
  }

  function scheduleEnhance(root) {
    enhanceRoots.push(root);
    if (enhanceFrame) return;
    enhanceFrame = window.requestAnimationFrame(function () {
      var roots = enhanceRoots;
      enhanceRoots = [];
      enhanceFrame = 0;
      roots.forEach(enhance);
    });
  }

  function start() {
    enhance(document);

    if (typeof MutationObserver !== 'function' || !document.body) return;

    new MutationObserver(function (mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var added = mutations[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType !== 1) continue;

          var relevant = (node.matches && node.matches(SELECTOR)) ||
            (node.querySelector && node.querySelector(SELECTOR)) ||
            (node.matches && node.matches('.threads-fallback')) ||
            (node.querySelector && node.querySelector('.threads-fallback')) ||
            (node.matches && node.matches('.coretan-card__body, .prose')) ||
            (node.querySelector && node.querySelector('.coretan-card__body, .prose')) ||
            (node.closest && node.closest('.coretan-card__body, .prose'));

          if (relevant) scheduleEnhance(node);
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
