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
    "arena-2026-girls-11-25m.md": (2015, 11, 25),
    "arena-2026-girls-11-50m.md": (2015, 11, 50),
    "arena-2026-girls-12-25m.md": (2014, 12, 25),
    "arena-2026-girls-12-50m.md": (2014, 12, 50),
    "arena-2026-girls-13-25m.md": (2013, 13, 25),
    "arena-2026-girls-13-50m.md": (2013, 13, 50),
}
ROSTER_FILES = {
    "arena-2026-girls-2015.md": (2015, 11),
    "arena-2026-girls-2014.md": (2014, 12),
    "arena-2026-girls-2013.md": (2013, 13),
}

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

    payload = {
        "asOf": as_of,
        "events": EVENTS,
        "swimmers": swimmers,
        "tables": tables,
    }
    text = "window.SWIM_DATA = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"
    (ROOT / "data.js").write_text(text)
    print(f"wrote {ROOT / 'data.js'} swimmers={len(swimmers)} tables={len(tables)} bytes={len(text)}")


if __name__ == "__main__":
    main()
