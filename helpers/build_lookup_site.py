#!/usr/bin/env python3
"""Build data.js at the repository root from the arena markdown files."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

LINK = re.compile(r"\[([^\]]+)\]\(https://loglig.com:2053/Players/Details/(\d+)\)")
TIME = re.compile(r"^(?:\d+:\d{2}\.\d{2}|00:00:00\.00)$")
DATE = re.compile(r"\d{1,2}\.\d{1,2}\.\d{4}")

PB_FILES = {
    "girls-2015-25m.md": (2015, 11, 25),
    "girls-2015-50m.md": (2015, 11, 50),
    "girls-2014-25m.md": (2014, 12, 25),
    "girls-2014-50m.md": (2014, 12, 50),
    "girls-2013-25m.md": (2013, 13, 25),
    "girls-2013-50m.md": (2013, 13, 50),
}
ROSTER_FILES = {
    "girls-2015.md": (2015, 11),
    "girls-2014.md": (2014, 12),
    "girls-2013.md": (2013, 13),
}
SEASON_FILES = {
    "season-results-2015.json": 2015,
    "season-results-2014.json": 2014,
    "season-results-2013.json": 2013,
}
# A birth year is ranked by season only when most of the roster has season results.
SEASON_COVERAGE_MIN = 0.8
SEASON_DATE = re.compile(r"(\d{1,2})\.(\d{1,2})\.(\d{4})")
SEASON_LABEL = re.compile(r"\d{4}-\d{4}")

EVENTS = [
    "50 חזה",
    "100 חזה",
    "200 חזה",
    "50 חופשי",
    "100 חופשי",
    "200 חופשי",
    "400 חופשי",
    "800 חופשי",
    "1500 חופשי",
    "1600 חופשי",
    "3000 מטר חופשי",
    "50 גב",
    "100 גב",
    "200 גב",
    "50 פרפר",
    "100 פרפר",
    "200 פרפר",
    "100 מעורב אישי",
    "200 מעורב אישי",
    "400 מעורב אישי",
]


def to_seconds(value):
    minutes, seconds = value.split(":")
    return int(minutes) * 60 + float(seconds)


def clean_name(raw):
    return re.sub(r"\s+", " ", raw.replace("**", "")).strip()


def cells(line):
    return [part.strip() for part in line.strip().strip("|").split("|")]


def parse_pb(path, year, age, pool):
    tables = {event: [] for event in EVENTS}
    event = None
    as_of = None
    for line in path.read_text().splitlines():
        if as_of is None:
            found = re.search(r"נכון ל־(\d{1,2}\.\d{1,2}\.\d{4})", line)
            if found:
                as_of = found.group(1)
        if line.startswith("## "):
            title = line[3:].strip()
            event = title if title in EVENTS else None
            continue
        if event is None or not line.startswith("|"):
            continue
        if re.match(r"^\|\s*#", line) or re.match(r"^\|[-: ]+\|", line):
            continue
        link = LINK.search(line)
        if not link:
            continue
        parts = cells(line)
        time = next((part for part in parts if TIME.fullmatch(part)), None)
        date = next((part for part in parts if DATE.fullmatch(part)), None)
        if time is None or date is None or len(parts) < 6:
            raise SystemExit(f"bad row in {path.name}: {line}")
        if time == "00:00:00.00":
            continue
        tables[event].append(
            {
                "rank": len(tables[event]) + 1,
                "name": clean_name(link.group(1)),
                "id": link.group(2),
                "club": parts[2],
                "time": time,
                "date": date,
                "meet": parts[5],
            }
        )
    for event, rows in tables.items():
        times = [to_seconds(row["time"]) for row in rows]
        if any(later < earlier - 1e-9 for earlier, later in zip(times, times[1:])):
            raise SystemExit(f"times out of order in {path.name} {event}")
    return as_of, {
        f"{year}|{pool}|{event}": rows for event, rows in tables.items()
    }


def parse_roster(path, year, age):
    swimmers = []
    club_index = None
    updated_index = None
    for line in path.read_text().splitlines():
        if line.startswith("## "):
            break
        if not line.startswith("|"):
            continue
        parts = cells(line)
        if parts and parts[0] == "#":
            if "אגודה" not in parts:
                raise SystemExit(f"roster {path.name} has no club column")
            club_index = parts.index("אגודה")
            if "עדכון אחרון" in parts:
                updated_index = parts.index("עדכון אחרון")
            continue
        if re.match(r"^\|[-: ]+\|", line):
            continue
        link = LINK.search(line)
        if not link:
            continue
        if club_index is None or club_index >= len(parts):
            raise SystemExit(f"bad roster row in {path.name}: {line}")
        swimmer = {
            "name": clean_name(link.group(1)),
            "id": link.group(2),
            "club": parts[club_index],
            "year": year,
            "age": age,
        }
        if updated_index is not None:
            if updated_index >= len(parts):
                raise SystemExit(f"bad roster row in {path.name}: {line}")
            updated = parts[updated_index]
            if updated and not DATE.fullmatch(updated):
                raise SystemExit(f"bad update date in {path.name}: {line}")
            if updated:
                swimmer["updated"] = updated
        swimmers.append(swimmer)
    return swimmers


def date_sort_key(value):
    match = SEASON_DATE.fullmatch(value)
    if not match:
        return (0, 0, 0)
    day, month, year = (int(part) for part in match.groups())
    return (year, month, day)


def season_of(value):
    """Swimming season starts on 1 September: 10.10.2025 is 2025-2026."""
    match = SEASON_DATE.fullmatch(value.strip())
    if not match:
        return ""
    month = int(match.group(2))
    year = int(match.group(3))
    if month < 1 or month > 12:
        return ""
    start = year if month >= 9 else year - 1
    return f"{start}-{start + 1}"


def meet_text(meet):
    return re.sub(r"\s+", " ", str(meet or "").replace("״", '"').replace("׳", "'")).strip()


def is_israeli_championship(meet):
    text = meet_text(meet).lower()
    if any(token in text for token in ("מוקדמ", "טרייל", "trial", "מים פתוחים")):
        return False
    return any(
        phrase in text
        for phrase in (
            "אליפות ישראל",
            "אליפויות ישראל",
            "אליפות ארנה ישראל",
            "אליפות arena ישראל",
        )
    )


def is_winter_age_championship(meet):
    """2023-2024 ages 10-11 had no winter meet named אליפות ישראל.

    The age-group championship that season is אליפות חורף 10-11, split by region.
    """
    text = meet_text(meet)
    if any(token in text for token in ("מוקדמ", "טרייל", "trial", "מים פתוחים")):
        return False
    return re.fullmatch(r"אליפות חורף 10-11 (?:מרכז|דרום|צפון)", text) is not None


def keep_best(bucket, row):
    seconds = to_seconds(row["time"])
    current = bucket.get(row["id"])
    if current is None or seconds < current[0] - 1e-9:
        bucket[row["id"]] = (seconds, row)
        return
    if abs(seconds - current[0]) <= 1e-9 and date_sort_key(row["date"]) < date_sort_key(current[1]["date"]):
        bucket[row["id"]] = (seconds, row)


def month_key(date):
    match = SEASON_DATE.fullmatch(str(date or "").strip())
    if not match:
        return ""
    month = int(match.group(2))
    year = int(match.group(3))
    if month < 1 or month > 12:
        return ""
    return f"{year}-{month:02d}"


def parse_season_file(path, year, by_id):
    raw = json.loads(path.read_text())
    buckets = {}
    national_seasons = {}
    national_all = {}
    national_months = {}
    winter_seasons = {}
    covered = set()
    for sid, swimmer in (raw.get("swimmers") or {}).items():
        roster = by_id.get(sid)
        if roster is None or roster["year"] != year:
            continue
        for label, payload in (swimmer.get("seasons") or {}).items():
            if not SEASON_LABEL.fullmatch(str(label)) or not isinstance(payload, dict):
                continue
            for event, pools in payload.items():
                if event not in EVENTS or not isinstance(pools, dict):
                    continue
                for pool, swims in pools.items():
                    if pool not in ("25", "50") or not isinstance(swims, list):
                        continue
                    key = f"{year}|{label}|{pool}|{event}"
                    for swim in swims:
                        if not isinstance(swim, list) or len(swim) < 2:
                            continue
                        date = str(swim[0]).strip()
                        swim_time = str(swim[1]).strip()
                        meet = str(swim[2]).strip() if len(swim) > 2 else ""
                        if not TIME.fullmatch(swim_time) or swim_time == "00:00:00.00":
                            continue
                        if not SEASON_DATE.fullmatch(date):
                            continue
                        covered.add(sid)
                        row = {
                            "id": sid,
                            "name": roster["name"],
                            "club": roster["club"],
                            "time": swim_time,
                            "date": date,
                            "meet": meet,
                        }
                        keep_best(buckets.setdefault(key, {}), row)
                        if is_israeli_championship(meet):
                            keep_best(national_seasons.setdefault(key, {}), dict(row))
                            keep_best(national_all.setdefault(f"{year}|{pool}|{event}", {}), dict(row))
                            stamp = month_key(date)
                            if stamp:
                                keep_best(national_months.setdefault(f"{year}|{stamp}|{pool}|{event}", {}), dict(row))
                        elif is_winter_age_championship(meet):
                            keep_best(winter_seasons.setdefault(key, {}), dict(row))
    return buckets, national_seasons, national_all, national_months, winter_seasons, covered


def merge_records_into_seasons(buckets, tables, by_id, covered_by_year):
    roster_counts = {}
    for swimmer in by_id.values():
        roster_counts[swimmer["year"]] = roster_counts.get(swimmer["year"], 0) + 1
    for key, rows in tables.items():
        year_text, pool, event = key.split("|", 2)
        year = int(year_text)
        roster = roster_counts.get(year, 0)
        covered = len(covered_by_year.get(year, ()))
        if roster == 0 or covered / roster < SEASON_COVERAGE_MIN:
            continue
        for row in rows:
            season = season_of(row["date"])
            bucket = buckets.get(f"{year}|{season}|{pool}|{event}") if season else None
            if bucket is None:
                continue
            keep_best(bucket, {
                "id": row["id"],
                "name": row["name"],
                "club": row["club"],
                "time": row["time"],
                "date": row["date"],
                "meet": row.get("meet", ""),
            })
    return roster_counts


def season_rows(buckets):
    seasons = {}
    for key in sorted(buckets):
        rows = [item[1] for item in buckets[key].values()]
        if not rows:
            continue
        rows.sort(key=lambda row: (to_seconds(row["time"]), row["name"], row["id"]))
        seasons[key] = rows
    return seasons


def ranked_rows(buckets):
    tables = {}
    for key in sorted(buckets):
        rows = [dict(item[1]) for item in buckets[key].values()]
        if not rows:
            continue
        rows.sort(key=lambda row: (to_seconds(row["time"]), row["name"], row["id"]))
        for index, row in enumerate(rows, 1):
            row["rank"] = index
        tables[key] = rows
    return tables


def merge_bucket_maps(target, source):
    for key, bucket in source.items():
        dest = target.setdefault(key, {})
        for _seconds, row in bucket.values():
            keep_best(dest, row)


def load_seasons(by_id, tables):
    buckets = {}
    national_seasons = {}
    national_all = {}
    national_months = {}
    winter_seasons = {}
    covered_by_year = {}
    for name, year in SEASON_FILES.items():
        path = ROOT / name
        if not path.exists():
            continue
        file_buckets, file_seasons, file_all, file_months, file_winter, covered = parse_season_file(path, year, by_id)
        buckets.update(file_buckets)
        merge_bucket_maps(national_seasons, file_seasons)
        merge_bucket_maps(national_all, file_all)
        merge_bucket_maps(national_months, file_months)
        merge_bucket_maps(winter_seasons, file_winter)
        covered_by_year[year] = covered
    roster_counts = merge_records_into_seasons(buckets, tables, by_id, covered_by_year)
    for key, rows in tables.items():
        year_text, pool, event = key.split("|", 2)
        for row in rows:
            if is_winter_age_championship(row.get("meet", "")):
                season = season_of(row["date"])
                if season:
                    keep_best(
                        winter_seasons.setdefault(f"{year_text}|{season}|{pool}|{event}", {}),
                        {
                            "id": row["id"],
                            "name": row["name"],
                            "club": row["club"],
                            "time": row["time"],
                            "date": row["date"],
                            "meet": row.get("meet", ""),
                        },
                    )
                continue
            if not is_israeli_championship(row.get("meet", "")):
                continue
            champion = {
                "id": row["id"],
                "name": row["name"],
                "club": row["club"],
                "time": row["time"],
                "date": row["date"],
                "meet": row.get("meet", ""),
            }
            keep_best(national_all.setdefault(key, {}), champion)
            stamp = month_key(row["date"])
            if stamp:
                keep_best(national_months.setdefault(f"{year_text}|{stamp}|{pool}|{event}", {}), dict(champion))
            season = season_of(row["date"])
            if not season:
                continue
            keep_best(
                national_seasons.setdefault(f"{year_text}|{season}|{pool}|{event}", {}),
                dict(champion),
            )
    coverage = {}
    for year, covered in covered_by_year.items():
        if covered and roster_counts.get(year):
            coverage[str(year)] = len(covered)
    return (
        season_rows(buckets),
        coverage,
        ranked_rows(national_all),
        ranked_rows(national_seasons),
        ranked_rows(national_months),
        ranked_rows(winter_seasons),
    )


def main():
    swimmers = []
    tables = {}
    as_of = None
    for name, (year, age) in ROSTER_FILES.items():
        swimmers.extend(parse_roster(ROOT / name, year, age))
    for name, (year, age, pool) in PB_FILES.items():
        file_as_of, file_tables = parse_pb(ROOT / name, year, age, pool)
        as_of = as_of or file_as_of
        tables.update(file_tables)

    ids = [swimmer["id"] for swimmer in swimmers]
    if len(ids) != len(set(ids)):
        raise SystemExit("duplicate swimmer id")
    names = [swimmer["name"] for swimmer in swimmers]
    if len(names) != len(set(names)):
        raise SystemExit("duplicate swimmer name")

    by_id = {swimmer["id"]: swimmer for swimmer in swimmers}
    seasons, coverage, nationals, national_seasons, national_months, winter_seasons = load_seasons(by_id, tables)
    payload = {
        "asOf": as_of,
        "events": EVENTS,
        "swimmers": swimmers,
        "tables": tables,
        "nationals": nationals,
        "nationalSeasons": national_seasons,
        "nationalMonths": national_months,
        "winterSeasons": winter_seasons,
        "seasonCoverageMin": SEASON_COVERAGE_MIN,
        "seasonCoverage": coverage,
        "seasons": seasons,
    }
    text = "window.SWIM_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "data.js").write_text(text)
    print(
        f"wrote {ROOT / 'data.js'} swimmers={len(swimmers)} tables={len(tables)} "
        f"seasons={len(seasons)} nationals={len(nationals)} nationalSeasons={len(national_seasons)} "
        f"nationalMonths={len(national_months)} winterSeasons={len(winter_seasons)} "
        f"coverage={coverage} bytes={len(text)}"
    )


if __name__ == "__main__":
    main()
