---
layout: page
title: Cari
eyebrow: Pencarian
section: Cari
section_key: cari
wide: true
scripts:
  - /assets/js/search.js
---

<div class="search-page" data-search-page>
  <label class="search-field" for="search-input">
    <span class="search-field__icon">{% include icon.html name="search" %}</span>
    <input id="search-input" type="search" placeholder="Cari esai dan coretan…" autocomplete="off" spellcheck="false">
  </label>

  <p class="search-status" data-search-status>Ketik kata kunci untuk mulai mencari.</p>
  <ol class="search-results" data-search-results></ol>
</div>
