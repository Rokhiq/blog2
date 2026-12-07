#!/usr/bin/env bash
# Kirim URL ke IndexNow (Bing, Yandex, Naver, Seznam).
#
# Pakai:
#   bash assets/indexnow.sh                         # hanya yang baru/berubah (delta)
#   bash assets/indexnow.sh --all                   # semua URL dari sitemap
#   bash assets/indexnow.sh https://rokhiq.com/...  # URL tertentu saja
#   bash assets/indexnow.sh --strict ...            # gagal jika semua endpoint menolak
#
# Mode delta membandingkan sitemap hasil build (_site/sitemap.xml) dengan
# sitemap yang sedang live. Hanya URL baru atau yang lastmod-nya lebih baru
# yang dikirim. Ini sesuai anjuran IndexNow: kirim yang berubah, bukan seluruh situs.
#
# Di Cloudflare Pages, skrip ini hanya berjalan untuk build produksi.
# Preview deployment (branch selain main) dilewati.

set -uo pipefail

KEY="bfaf7f6a2ed4461081f90f4a45b522df"
HOST="rokhiq.com"
KEY_LOCATION="https://${HOST}/${KEY}.txt"
LIVE_SITEMAP="https://${HOST}/sitemap.xml"

ENDPOINTS=(
  "https://api.indexnow.org/indexnow"          # Bing / Microsoft
  "https://yandex.com/indexnow"                # Yandex
  "https://searchadvisor.naver.com/indexnow"   # Naver
  "https://search.seznam.cz/indexnow"          # Seznam
)

STRICT=0
ALL=0
ARGS=()
for arg in "$@"; do
  case "$arg" in
    --strict) STRICT=1 ;;
    --all)    ALL=1 ;;
    *)        ARGS+=("$arg") ;;
  esac
done

# Jangan ping dari preview deployment.
if [ -n "${CF_PAGES_BRANCH:-}" ] && [ "$CF_PAGES_BRANCH" != "main" ]; then
  echo "Lewati IndexNow: bukan build produksi (branch=$CF_PAGES_BRANCH)."
  exit 0
fi

# ---------------------------------------------------------------- kumpulkan URL
TMPDIR_INDEXNOW=$(mktemp -d)
trap 'rm -rf "$TMPDIR_INDEXNOW"' EXIT

# Hasilkan "loc<TAB>lastmod" dari sebuah sitemap.
petakan_sitemap() {
  awk '
    /<loc>/     { gsub(/.*<loc>|<\/loc>.*/, ""); loc = $0; lm = "" }
    /<lastmod>/ { gsub(/.*<lastmod>|<\/lastmod>.*/, ""); lm = $0 }
    /<\/url>/   { if (loc != "") print loc "\t" lm; loc = ""; lm = "" }
  ' "$1"
}

URLS=()

if [ "${#ARGS[@]}" -gt 0 ]; then
  URLS=("${ARGS[@]}")
  echo "Mode: URL tertentu (${#URLS[@]})"

elif [ "$ALL" -eq 1 ]; then
  SITEMAP="_site/sitemap.xml"
  [ -f "$SITEMAP" ] || SITEMAP="sitemap.xml"
  if [ ! -f "$SITEMAP" ]; then
    echo "Sitemap tidak ditemukan; tidak ada yang dikirim." >&2
    exit 0
  fi
  mapfile -t URLS < <(sed -n 's:.*<loc>\(.*\)</loc>.*:\1:p' "$SITEMAP")
  echo "Mode: semua URL dari sitemap (${#URLS[@]})"

else
  BARU="_site/sitemap.xml"
  [ -f "$BARU" ] || BARU="sitemap.xml"
  if [ ! -f "$BARU" ]; then
    echo "Sitemap hasil build tidak ditemukan; tidak ada yang dikirim." >&2
    exit 0
  fi

  if ! curl -sS -m 20 -f "$LIVE_SITEMAP" -o "$TMPDIR_INDEXNOW/live.xml"; then
    echo "Gagal mengambil sitemap live; delta dilewati demi menghindari kiriman boros." >&2
    echo "Jalankan dengan --all jika memang ingin mengirim seluruh sitemap." >&2
    exit 0
  fi

  petakan_sitemap "$BARU" > "$TMPDIR_INDEXNOW/baru.tsv"
  petakan_sitemap "$TMPDIR_INDEXNOW/live.xml" > "$TMPDIR_INDEXNOW/lama.tsv"

  declare -A LAMA
  while IFS=$'\t' read -r loc lm; do
    LAMA["$loc"]="$lm"
  done < "$TMPDIR_INDEXNOW/lama.tsv"

  while IFS=$'\t' read -r loc lm; do
    [ -n "$loc" ] || continue
    if [ -z "${LAMA[$loc]+x}" ]; then
      URLS+=("$loc")                       # URL baru
    elif [ -n "$lm" ] && { [ -z "${LAMA[$loc]}" ] || [[ "$lm" > "${LAMA[$loc]}" ]]; }; then
      URLS+=("$loc")                       # lastmod lebih baru
    fi
  done < "$TMPDIR_INDEXNOW/baru.tsv"

  echo "Mode: delta (${#URLS[@]} URL baru/berubah dari $(wc -l < "$TMPDIR_INDEXNOW/baru.tsv") total)"
fi

if [ "${#URLS[@]}" -eq 0 ]; then
  echo "Tidak ada perubahan; tidak ada yang dikirim."
  exit 0
fi

# ---------------------------------------------------------------- susun payload
JSON_URLS=""
for url in "${URLS[@]}"; do
  esc=${url//\\/\\\\}
  esc=${esc//\"/\\\"}
  if [ -z "$JSON_URLS" ]; then
    JSON_URLS="\"$esc\""
  else
    JSON_URLS="$JSON_URLS,\"$esc\""
  fi
done

PAYLOAD="{\"host\":\"$HOST\",\"key\":\"$KEY\",\"keyLocation\":\"$KEY_LOCATION\",\"urlList\":[$JSON_URLS]}"

echo "Mengirim ${#URLS[@]} URL ke IndexNow..."

gagal=0
for endpoint in "${ENDPOINTS[@]}"; do
  resp="$TMPDIR_INDEXNOW/resp"
  code=$(curl -sS -m 30 -o "$resp" -w '%{http_code}' \
    -X POST "$endpoint" \
    -H 'Content-Type: application/json; charset=utf-8' \
    --data-binary "$PAYLOAD" 2>/dev/null) || code="000"

  if [[ "$code" =~ ^2[0-9][0-9]$ ]]; then
    echo "  OK     $endpoint ($code)"
  else
    pesan=$(tr -d '\r\n' < "$resp" | cut -c1-160)
    echo "  TOLAK  $endpoint ($code) ${pesan:+- $pesan}"
    gagal=$((gagal + 1))
  fi
done

if [ "$gagal" -gt 0 ]; then
  echo "Selesai: $(( ${#ENDPOINTS[@]} - gagal )) dari ${#ENDPOINTS[@]} endpoint menerima."
else
  echo "Selesai: semua endpoint menerima."
fi

if [ "$STRICT" -eq 1 ] && [ "$gagal" -eq "${#ENDPOINTS[@]}" ]; then
  exit 1
fi
