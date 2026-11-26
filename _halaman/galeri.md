---
layout: page
title: Galeri Arsip
eyebrow: Arsip
section: Galeri
section_key: galeri
wide: true
scripts:
  - /assets/js/galeri.js
---

<div class="gallery-app" data-gallery>
  <p>
    Untuk membuka file HTML yang dihasilkan skrip Tampermonkey yang mengarsipkan
    postingan X atau art Pixiv (hanya mendukung gambar).
  </p>

  <p>
    Unduh skrip
    <a href="http://cdn.rokhiq.com/Post%20Archiver%20(X%20+%20Pixiv)-0.2.user.js">Tampermonkey</a>.
  </p>

  <div class="gallery-controls">
    <label class="metro-button">
      <span>Pilih folder</span>
      <input type="file" data-gallery-files webkitdirectory directory multiple>
    </label>
    <input class="metro-input" type="search" data-gallery-search placeholder="Cari caption / nama author…" autocomplete="off">
  </div>

  <p class="gallery-status" data-gallery-status>Belum ada file dimuat. Pilih folder arsip untuk mulai.</p>

  <div class="gallery-grid" data-gallery-grid></div>
  <p class="gallery-empty" data-gallery-empty hidden>Tidak ada hasil yang cocok.</p>

  <div class="gallery-modal" data-gallery-modal hidden>
    <div class="gallery-modal__box" role="dialog" aria-modal="true" aria-label="Detail arsip">
      <button class="gallery-modal__close" type="button" data-gallery-close aria-label="Tutup">✕</button>
      <div class="gallery-modal__content" data-gallery-modal-content></div>
    </div>
  </div>
</div>
