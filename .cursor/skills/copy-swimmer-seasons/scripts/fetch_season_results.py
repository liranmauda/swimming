#!/usr/bin/env python3
"""Copy one swimmer's season results with the fewest Loglig requests.

A season already stored is not requested again unless it is the current season.
The current season is one request. Only swims on or after the latest stored
date are written. On disk, the season, event, and pool are keys. Each swim is
a date and a time. Relays stay as events whose name contains שליחים.
"""

import importlib.util
import json
import re
from datetime import date
from pathlib import Path
from urllib.parse import urljoin

FIRST_SEASON = {"2014": "2023-2024", "2015": "2024-2025"}


def repo_root():
    for parent in Path(__file__).resolve().parents:
        if (parent / "helpers" / "build_lookup_site.py").exists():
            return parent
    raise SystemExit("repository root not found")


ROOT = repo_root()


def roster_birth_year(player_id):
    for year in ("2013", "2014", "2015"):
        path = ROOT / f"girls-{year}.md"
        if path.exists() and f"/Players/Details/{player_id})" in path.read_text(encoding="utf-8"):
            return year
    return ""


def store_path(birth_year):
    year = str(birth_year)
    if year in FIRST_SEASON:
        return ROOT / f"season-results-{year}.json"
    raise SystemExit(f"no season file for birth year {birth_year}")

spec = importlib.util.spec_from_file_location(
    "fetch_records",
    ROOT / ".cursor/skills/update-swimmer-records/scripts/fetch_records.py",
)
records = importlib.util.module_from_spec(spec)
spec.loader.exec_module(records)


def season_start(label):
    match = re.search(r"(\d{4})", label or "")
    if not match:
        raise SystemExit(f"unrecognized season label: {label}")
    return int(match.group(1))


def date_key(value):
    match = re.fullmatch(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", value or "")
    if not match:
        return (0, 0, 0)
    day, month, year = (int(part) for part in match.groups())
    return (year, month, day)


def swim(result_date, event, pool, time):
    return {
        "date": result_date,
        "event": event,
        "pool": str(pool),
        "time": time,
    }


def identity(row):
    return (row["date"], row["event"], row["pool"], row["time"])


def parse_seasons(html):
    match = re.search(r'id="ddlSeasons"[^>]*>([\s\S]*?)</select>', html, re.I)
    if not match:
        raise SystemExit("season list was not on the player page")
    seasons = []
    selected = None
    for attrs, text in re.findall(r"<option([^>]*)>([\s\S]*?)</option>", match.group(1), re.I):
        value = re.search(r'value="(\d+)"', attrs)
        if not value:
            continue
        season_id = value.group(1)
        seasons.append({"id": season_id, "label": records.clean(text)})
        if re.search(r"\bselected\b", attrs, re.I):
            selected = season_id
    if not seasons or not selected:
        raise SystemExit("season list was empty")
    return seasons, selected


def parse_result_rows(html):
    start = html.find('id="results"')
    if start < 0:
        return []
    end = html.find("<footer", start)
    block = html[start:end if end > 0 else None]
    block = re.sub(r"<script[\s\S]*?</script>", " ", block, flags=re.I)
    rows = []
    for row in re.findall(r"<tr[\s\S]*?</tr>", block, re.I):
        cells = [records.clean(cell) for cell in re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", row, re.I)]
        cells = [cell for cell in cells if cell and not cell.startswith("טוען")]
        if len(cells) < 10 or cells[0] == "תאריך":
            continue
        raw_time = cells[9]
        rows.append(
            swim(
                records.fmt_date(cells[0]),
                cells[2],
                cells[4],
                records.fmt_time(raw_time) or raw_time,
            )
        )
    return sort_results(rows)


def sort_results(rows):
    return sorted(rows, key=lambda row: (date_key(row["date"]), row["event"], row["pool"], row["time"]))


def pack_results(rows):
    buckets = {}
    for row in rows:
        buckets.setdefault(row["event"], {}).setdefault(str(row["pool"]), []).append([row["date"], row["time"]])

    def earliest(event):
        moments = [date_key(pair[0]) for pairs in buckets[event].values() for pair in pairs]
        return (min(moments), event)

    packed = {}
    for event in sorted(buckets, key=earliest):
        pools = {}
        for pool in sorted(buckets[event], key=lambda value: int(value) if value.isdigit() else value):
            pairs = buckets[event][pool]
            pairs.sort(key=lambda pair: (date_key(pair[0]), pair[1]))
            pools[pool] = pairs
        packed[event] = pools
    return packed


def unpack_results(payload):
    if not payload:
        return []
    if isinstance(payload.get("results"), list):
        rows = []
        for row in payload["results"]:
            if isinstance(row, dict) and row.get("event"):
                rows.append(swim(row.get("date") or "", row["event"], row.get("pool") or "", row.get("time") or ""))
        return sort_results(rows)
    rows = []
    for event, pools in payload.items():
        if event == "season_id" or not isinstance(pools, dict):
            continue
        for pool, pairs in pools.items():
            if not isinstance(pairs, list):
                continue
            for pair in pairs:
                if isinstance(pair, list) and len(pair) >= 2:
                    rows.append(swim(pair[0], event, pool, pair[1]))
    return sort_results(rows)


def season_record(season_id, rows):
    packed = {"season_id": season_id}
    packed.update(pack_results(rows))
    return packed


def fetch_page(url, expected_season, so_far):
    status, headers, body = records.request_once(url)
    count = 1
    current = url
    if status in records.REDIRECTS:
        location = urljoin(current, headers.get("location", ""))
        new_season = records.season_of(location)
        if records.same_url(location, current) or not new_season:
            records.fail("player page redirected to itself; refused to follow the loop", so_far + count)
        if expected_season and new_season != expected_season:
            records.fail(f"season {expected_season} redirected to {new_season}", so_far + count)
        current = records.with_season(location, new_season)
        status, headers, body = records.request_once(current)
        count = 2
        if status in records.REDIRECTS:
            records.fail("player page redirected again; stopped", so_far + count)
    html = records.decode(body)
    if "יותר מדי" in html:
        records.fail("Loglig rate limit; stopped", so_far + count)
    if status != 200 or 'id="results"' not in html:
        records.fail(f"player page had no results section (status {status})", so_far + count)
    landed = records.season_of(current)
    if expected_season and landed and landed != expected_season:
        records.fail(f"season {expected_season} came back as {landed}", so_far + count)
    return html, count, current


def load_store(path):
    if not path.exists():
        return {"first_season_by_birth_year": dict(FIRST_SEASON), "swimmers": {}}
    store = json.loads(path.read_text(encoding="utf-8"))
    store.setdefault("first_season_by_birth_year", {})
    store["first_season_by_birth_year"].update(FIRST_SEASON)
    store.setdefault("swimmers", {})
    for swimmer in store["swimmers"].values():
        seasons = swimmer.get("seasons") or {}
        for label, payload in list(seasons.items()):
            seasons[label] = {
                "season_id": payload.get("season_id"),
                "results": unpack_results(payload),
            }
        swimmer.pop("requests", None)
    return store


def dump_store(store):
    disk = {
        "first_season_by_birth_year": store.get("first_season_by_birth_year") or dict(FIRST_SEASON),
        "swimmers": {},
    }
    for player_id, swimmer in store.get("swimmers", {}).items():
        saved = {key: value for key, value in swimmer.items() if key != "seasons"}
        saved["seasons"] = {}
        for label in sorted(swimmer.get("seasons") or {}, key=season_start):
            payload = swimmer["seasons"][label]
            saved["seasons"][label] = season_record(payload.get("season_id"), payload.get("results") or [])
        disk["swimmers"][player_id] = saved
    text = json.dumps(disk, ensure_ascii=False, indent=2)
    text = re.sub(
        r'\[\s+"((?:\\.|[^"\\])*)"\s*,\s+"((?:\\.|[^"\\])*)"\s*\]',
        r'["\1", "\2"]',
        text,
    )
    return text + "\n"


def save_store(store, path):
    path.write_text(dump_store(store), encoding="utf-8")


def copied_closed(stored, season, current_id):
    payload = stored.get(season["label"])
    if not payload or not payload.get("results"):
        return False
    return payload.get("season_id") != current_id


def merge_current(existing, fresh):
    """Keep rows before the latest stored date. Replace that date from the page when it is present, and add later dates."""
    if not existing:
        return fresh, None
    latest = max(existing, key=lambda row: date_key(row["date"]))["date"]
    latest_key = date_key(latest)
    kept = [row for row in existing if date_key(row["date"]) < latest_key]
    on_latest = [row for row in fresh if date_key(row["date"]) == latest_key]
    later = [row for row in fresh if date_key(row["date"]) > latest_key]
    if on_latest:
        window = on_latest
    else:
        window = [row for row in existing if date_key(row["date"]) == latest_key]
    return sort_results(kept + window + later), latest


def season_by_id(seasons, season_id):
    for season in seasons:
        if season["id"] == season_id:
            return season
    return None


def main():
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--name", required=True)
    args = parser.parse_args()

    player_id = records.find_in_markdown(ROOT, args.name)
    if not player_id:
        print(
            json.dumps(
                {
                    "requests": 0,
                    "error": "no swimmer URL in the markdown",
                    "name": args.name,
                },
                ensure_ascii=False,
            )
        )
        raise SystemExit(3)

    birth_year = roster_birth_year(player_id)
    if birth_year not in FIRST_SEASON:
        print(
            json.dumps(
                {
                    "requests": 0,
                    "error": f"no season file for birth year {birth_year or 'unknown'}",
                    "name": args.name,
                    "player_id": player_id,
                },
                ensure_ascii=False,
            )
        )
        raise SystemExit(3)
    out_path = store_path(birth_year)
    player_url = f"{records.LOGLIG}/Players/Details/{player_id}"
    season_file = records.season_path(None)
    saved_season = records.read_season(season_file)
    store = load_store(out_path)
    stored_swimmer = store["swimmers"].get(player_id) or {}
    stored = {
        label: {
            "season_id": payload.get("season_id"),
            "results": list(payload.get("results") or []),
        }
        for label, payload in (stored_swimmer.get("seasons") or {}).items()
    }

    html, requests_made, final_url = fetch_page(
        records.with_season(player_url, saved_season),
        None,
        0,
    )
    landed = records.season_of(final_url)
    seasons, selected = parse_seasons(html)
    if landed and landed != selected:
        selected = landed
    newest = seasons[0]
    profile = records.parse_profile(html)
    page_year = profile["birth_year"] or birth_year
    if page_year != birth_year:
        records.fail(
            f"roster birth year {birth_year} does not match the page year {page_year}",
            requests_made,
        )
    if birth_year not in FIRST_SEASON:
        records.fail(f"no first season configured for birth year {birth_year}", requests_made)
    first = FIRST_SEASON[birth_year]
    allowed = [season for season in seasons if season_start(season["label"]) >= season_start(first)]
    if not allowed:
        records.fail(f"no seasons from {first} onward", requests_made)

    current = newest if any(season["id"] == newest["id"] for season in allowed) else allowed[0]
    pages = {}
    if selected == current["id"]:
        pages[current["id"]] = html
    else:
        other = season_by_id(seasons, selected)
        if (
            other
            and season_start(other["label"]) >= season_start(first)
            and not copied_closed(stored, other, current["id"])
        ):
            pages[other["id"]] = html
        page_html, used, _url = fetch_page(
            records.with_season(player_url, current["id"]),
            current["id"],
            requests_made,
        )
        requests_made += used
        pages[current["id"]] = page_html

    if current["id"] != saved_season:
        records.write_season(season_file, current["id"])

    collected = {
        label: {"season_id": payload["season_id"], "results": list(payload["results"])}
        for label, payload in stored.items()
    }
    fresh = parse_result_rows(pages[current["id"]])
    existing = list((stored.get(current["label"]) or {}).get("results") or [])
    if not fresh and existing:
        records.fail("current season page had no results; stored results kept", requests_made)
    added = 0
    from_date = None
    if fresh:
        merged, from_date = merge_current(existing, fresh)
        old_ids = {identity(row) for row in existing}
        added = sum(1 for row in merged if identity(row) not in old_ids)
        collected[current["label"]] = {"season_id": current["id"], "results": merged}
        have_current = True
    else:
        have_current = False

    skipped = []
    if have_current or existing:
        for season in allowed:
            if season["id"] == current["id"]:
                continue
            if copied_closed(stored, season, current["id"]):
                skipped.append(season["label"])
                continue
            if season["id"] in pages:
                page_html = pages[season["id"]]
                used = 0
            else:
                page_html, used, _url = fetch_page(
                    records.with_season(player_url, season["id"]),
                    season["id"],
                    requests_made,
                )
            requests_made += used
            rows = parse_result_rows(page_html)
            if not rows:
                break
            collected[season["label"]] = {"season_id": season["id"], "results": rows}

    collected = {label: collected[label] for label in sorted(collected, key=season_start)}
    today = date.today()
    store["swimmers"][player_id] = {
        "name": profile["name"] or stored_swimmer.get("name") or args.name,
        "birth_year": int(birth_year),
        "club": profile["club"] or stored_swimmer.get("club") or "",
        "url": f"{records.LOGLIG}/Players/Details/{player_id}",
        "updated": f"{today.day}.{today.month}.{today.year}",
        "first_season": first,
        "seasons": collected,
    }
    save_store(store, out_path)
    summary = {
        "requests": requests_made,
        "player_id": player_id,
        "name": store["swimmers"][player_id]["name"],
        "birth_year": birth_year,
        "current_season": current["label"],
        "from_date": from_date,
        "added": added,
        "skipped_seasons": skipped,
        "seasons": {label: len(payload["results"]) for label, payload in collected.items()},
        "file": str(out_path.relative_to(ROOT)),
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
