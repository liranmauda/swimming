#!/usr/bin/env python3
"""Championship result pages -> girls who were not already in that roster."""
import json
import re
import sys
from html import unescape
from pathlib import Path

ROOT = Path("/Users/liranmauda/github/swimming")
CHAMP = Path("/tmp/champ")

INDIVIDUAL = {
    "2015": ["82967", "82979", "82966", "82964", "82981", "83005", "82994", "82993", "82982", "83013"],
    "2014": ["82997", "83009", "83017", "83001", "82974", "83030", "82984", "83006", "83021", "83034", "82985", "83025", "82968"],
    "2013": ["82998", "83010", "83018", "83002", "82975", "83031", "82986", "82965", "83022", "83035", "82987", "83026", "83014"],
}
RELAYS = {
    "2015": ["83076", "83075", "83083", "83084"],
    "2014": ["83076", "83075", "83083", "83084"],
    "2013": ["83078", "83077", "83085", "83086"],
}
ROSTER = {
    "2015": "arena-2026-girls-2015.md",
    "2014": "arena-2026-girls-2014.md",
    "2013": "arena-2026-girls-2013.md",
}
EXPECT = {"2015": 10, "2014": 55, "2013": 28}
KNOWN_2015 = {
    "274106", "274243", "275388", "276156", "276700",
    "276876", "277107", "277555", "280731", "306754",
}


def clean(s):
    return re.sub(r"\s+", " ", unescape(re.sub("<[^>]+>", " ", s))).strip().strip(",").strip()


def roster_ids(year):
    text = (ROOT / ROSTER[year]).read_text(encoding="utf-8")
    found = {}
    for line in text.splitlines():
        m = re.match(
            r"\| \d+ \| \*{0,2}\[(.+?)\]\(https://loglig.com:2053/Players/Details/(\d+)\)\*{0,2} \| (.+) \|$",
            line,
        )
        if m:
            found[m.group(2)] = {"id": m.group(2), "name": m.group(1), "club": m.group(3)}
    return found


def result_ids(path, year=None):
    html = path.read_text(errors="replace")
    ids = set()
    for row in re.findall(r"<tr[\s\S]*?</tr>", html, re.I):
        m = re.search(r"/Players/Details/(\d+)", row)
        if not m:
            continue
        if year is None:
            ids.add(m.group(1))
            continue
        cells = [clean(c) for c in re.findall(r"<td[^>]*>([\s\S]*?)</td>", row, re.I)]
        cells = [c for c in cells if c]
        if len(cells) >= 4 and cells[2] == year:
            ids.add(m.group(1))
    return ids


def pages(year):
    return INDIVIDUAL[year] + RELAYS[year]


def new_girls(year):
    people = roster_ids(year)
    if year == "2015":
        missing = KNOWN_2015 - set(people)
        if missing:
            raise SystemExit(f"2015 ids missing from roster: {sorted(missing)}")
        return {pid: people[pid] for pid in KNOWN_2015}
    old = set()
    for did in INDIVIDUAL[year]:
        path = CHAMP / f"{did}.html"
        if not path.exists() or "/Players/Details/" not in path.read_text(errors="replace"):
            raise SystemExit(f"missing result {did}")
        old |= result_ids(path, year)
    for did in RELAYS[year]:
        path = CHAMP / f"{did}.html"
        if not path.exists() or "/Players/Details/" not in path.read_text(errors="replace"):
            raise SystemExit(f"missing relay {did}")
        old |= result_ids(path) & set(people)
    new = {pid: people[pid] for pid in people if pid not in old}
    print(f"{year} roster {len(people)} old {len(old & set(people))} new {len(new)}", file=sys.stderr)
    return new


def write_list(year, girls):
    if len(girls) != EXPECT[year]:
        raise SystemExit(f"UNEXPECTED {year} {len(girls)} != {EXPECT[year]}")
    rows = sorted(girls.values(), key=lambda s: (s["club"], s["name"]))
    lines = [
        f"# בנות ילידות {year} שנוספו מהמוקדמות",
        "",
        f"{len(rows)} בנות. רק השיאים שלהן יעודכנו. הרשימה מסודרת לפי אגודה.",
        "",
        "| # | שם | אגודה |",
        "|---:|---|---|",
    ]
    for i, s in enumerate(rows, 1):
        lines.append(f"| {i} | [{s['name']}](https://loglig.com:2053/Players/Details/{s['id']}) | {s['club']} |")
    lines.append("")
    path = ROOT / f"arena-2026-added-{year}.md"
    path.write_text("\n".join(lines), encoding="utf-8")
    Path(f"/tmp/added_ids_{year}.txt").write_text("\n".join(s["id"] for s in rows) + "\n", encoding="utf-8")
    Path("/tmp/added_by_year.json").write_text(json.dumps({year: girls}, ensure_ascii=False), encoding="utf-8")
    print(f"list {path.name} {len(rows)}", file=sys.stderr)


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: list_added.py pages|list YEAR")
    cmd, year = sys.argv[1], sys.argv[2]
    if year not in EXPECT:
        raise SystemExit(f"bad year {year}")
    if cmd == "pages":
        print("\n".join(pages(year)))
        return 0
    if cmd == "list":
        write_list(year, new_girls(year))
        return 0
    raise SystemExit(f"bad command {cmd}")


if __name__ == "__main__":
    raise SystemExit(main())
