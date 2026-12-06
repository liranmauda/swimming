#!/bin/bash
set -u
remain="${1:-10800}"
echo "sleeping $remain"
sleep "$remain"
echo "resuming"
mkdir -p /tmp/champ

fetch() {
  url="$1"
  dest="$2"
  marker="$3"
  if [ -f "$dest" ] && grep -q "$marker" "$dest"; then
    echo "have $dest"
    return 0
  fi
  while true; do
    tmp=$(mktemp)
    code=$(curl -sL -A "Mozilla/5.0" -b /tmp/loglig.ck -o "$tmp" -w "%{http_code}" --max-time 40 "$url")
    if grep -q "$marker" "$tmp"; then
      mv "$tmp" "$dest"
      echo "ok $dest $code"
      sleep 1.5
      return 0
    fi
    rm -f "$tmp"
    echo "pause $dest code $code"
    sleep 10800
  done
}

run_year() {
  year="$1"
  echo "START $year"
  if [ "$year" != "2015" ]; then
    while IFS= read -r id; do
      [ -z "$id" ] && continue
      fetch "https://loglig.com:2053/LeagueTable/AthleticsDisciplineResults/${id}?isModal=True" "/tmp/champ/${id}.html" "/Players/Details/"
    done < <(python3 /tmp/list_added.py pages "$year")
  fi
  if ! python3 /tmp/list_added.py list "$year"; then
    echo "MISMATCH $year"
    exit 1
  fi
  while IFS= read -r id; do
    [ -z "$id" ] && continue
    fetch "https://loglig.com:2053/Players/Details/${id}" "/tmp/players/${id}.html" "שנת לידה"
  done < "/tmp/added_ids_${year}.txt"
  python3 /tmp/merge_added_pbs.py "$year" || return 1
  echo "YEAR_${year}_DONE"
}

run_year 2015 || exit 1
rm -f "/Users/liranmauda/github/swimming/arena-2026-added-2015.md"
echo "removed 2015 list"
echo "wait 20 min"
sleep 1200
run_year 2014
echo "wait 20 min"
sleep 1200
run_year 2013
echo "MERGE_DONE"
