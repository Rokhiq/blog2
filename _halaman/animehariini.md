---
layout: page
title: Anime Hari Ini
eyebrow: AniList
section: Anime
section_key: anime
wide: true
scripts:
  - /assets/js/anime.js
---

<div class="anime-app" data-anime-app>
  <p class="anime-intro">
    Jadwal anime musim ini, judul yang tayang perdana hari ini, yang tamat hari ini,
    dan karakter yang berulang tahun. Data diambil langsung dari AniList.
  </p>

  <div class="anime-tabs" role="tablist" aria-label="Pilihan data anime">
    <button class="anime-tab is-active" type="button" role="tab" aria-selected="true" data-anime-tab="season">Musim Ini</button>
    <button class="anime-tab" type="button" role="tab" aria-selected="false" data-anime-tab="premiere">Tayang Perdana</button>
    <button class="anime-tab" type="button" role="tab" aria-selected="false" data-anime-tab="finished">Tamat</button>
    <button class="anime-tab" type="button" role="tab" aria-selected="false" data-anime-tab="birthday">Ulang Tahun</button>
  </div>

  <p class="anime-date"><span data-anime-date></span> <span class="anime-clock" data-anime-clock></span></p>

  <div class="anime-panel" data-anime-panel>
    <p class="anime-count" data-anime-count></p>
    <div class="anime-grid" data-anime-grid></div>
    <p class="anime-loading" data-anime-loading>Memuat data…</p>
    <p class="anime-error" data-anime-error hidden>Data gagal dimuat. Coba lagi nanti.</p>
    <p class="anime-note" data-anime-note hidden></p>
    <button class="anime-more" type="button" data-anime-more hidden>Muat lebih banyak</button>
  </div>
</div>
