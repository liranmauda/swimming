#!/usr/bin/env python3
"""Insert personal bests of newly added girls into the existing tables."""
import json
import re
import sys
from html import unescape
from pathlib import Path

ROOT = Path("/Users/liranmauda/github/swimming")
EVENTS = ["100 חזה", "200 חופשי", "100 פרפר", "200 פרפר", "100 מעורב אישי", "200 מעורב אישי", "400 מעורב אישי"]
DANIEL = "דניאל מעודה"
SOURCES = (
    "מקורות: [האליפות](https://isr.org.il/comp.asp?compID=16803), "
    "[מוקדמות הדרום](https://isr.org.il/comp.asp?compID=16827), "
    "[מוקדמות הצפון](https://isr.org.il/comp.asp?compID=16828)."
)
FILES = {
    "2015": {
        "age": "11",
        "added": 10,
        "total": 104,
        "files": [
            ("25", "arena-2026-girls-11-25m.md", True),
            ("50", "arena-2026-girls-11-50m.md", True),
        ],
    },
    "2014": {
        "age": "12",
        "added": 55,
        "total": 176,
        "files": [
            ("25", "arena-2026-girls-12-25m.md", False),
            ("50", "arena-2026-girls-12-50m.md", False),
        ],
    },
    "2013": {
        "age": "13",
        "added": 28,
        "total": 151,
        "files": [
            ("25", "arena-2026-girls-13-25m.md", False),
            ("50", "arena-2026-girls-13-50m.md", False),
        ],
    },
}


def clean(s):
    return re.sub(r"\s+", " ", unescape(re.sub("<[^>]+>", " ", s))).strip().strip(",").strip()


def fmt_time(raw):
    raw = (raw or "").strip()
    m = re.match(r"(\d{2}:\d{2}\.\d{2})(.*)$", raw)
    if not m:
        return raw or "—"
    t, extra = m.group(1), m.group(2).strip()
    if t.startswith("00:"):
        t = t[3:]
    elif t.startswith("0"):
        t = t[1:]
    return f"{t} {extra}".strip() if extra else t


def fmt_date(d):
    m = re.match(r"(\d{2})/(\d{2})/(\d{4})", d or "")
    if not m:
        return d or ""
    dd, mm, yy = m.groups()
    return f"{int(dd)}.{int(mm)}.{yy}"


def to_sec(raw):
    m = re.search(r"(\d+):(\d{2})\.(\d{2})", raw or "")
    if m:
        return int(m.group(1)) * 60 + int(m.group(2)) + int(m.group(3)) / 100
    m = re.search(r"(\d+)\.(\d{2})", raw or "")
    if m:
        return int(m.group(1)) + int(m.group(2)) / 100
    return 10**9


def gap(slower, faster):
    return to_sec(slower) - to_sec(faster)


def name_text(cell):
    m = re.search(r"\[(.+?)\]", cell)
    return m.group(1) if m else cell


def load_profile(pid):
    path = Path(f"/tmp/players/{pid}.html")
    html = path.read_text(errors="replace")
    if "שנת לידה" not in html:
        raise SystemExit(f"profile not loaded: {pid}")
    year_m = re.search(r"שנת לידה</span>\s*(\d{4})", html)
    gender_m = re.search(r"מגדר</span>\s*([^<]+)", html)
    html2 = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    tables = re.findall(r"<table[\s\S]*?</table>", html2, re.I)
    pbs = {e: {} for e in EVENTS}
    if tables:
        rows = re.findall(r"<tr[\s\S]*?</tr>", tables[0], re.I)
        header = [clean(x) for x in re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", rows[0], re.I)] if rows else []
        if header and header[0] == "מקצוע":
            for row in rows[1:]:
                cells = [clean(x) for x in re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", row, re.I)]
                cells = [c for c in cells if c]
                if len(cells) < 3:
                    continue
                event, pool, time = cells[0], cells[1], cells[2]
                date = cells[3] if len(cells) > 3 else ""
                meet = cells[4] if len(cells) > 4 else ""
                if event in pbs and pool in ("25", "50") and re.search(r"\d{2}:\d{2}\.\d{2}", time):
                    pbs[event][pool] = (fmt_time(time), fmt_date(date), meet)
    return {
        "year": year_m.group(1) if year_m else "",
        "gender": clean(gender_m.group(1)) if gender_m else "",
        "pbs": pbs,
    }


def parse_sections(text):
    lines = text.splitlines()
    header = []
    sections = []
    current = None
    summary = []
    mode = "header"
    for line in lines:
        if line.startswith("## סיכום"):
            mode = "summary"
            summary = [line]
            current = None
            continue
        if mode == "summary":
            summary.append(line)
            continue
        if line.startswith("## "):
            if current:
                sections.append(current)
            current = {"title": line[3:].strip(), "rows": [], "empty": False}
            mode = "section"
            continue
        if mode == "header":
            header.append(line)
            continue
        if line.startswith("| ") and not line.startswith("|---") and not line.startswith("| #"):
            parts = [p.strip() for p in line.strip().strip("|").split("|")]
            if len(parts) == 6 and parts[0].isdigit():
                current["rows"].append({
                    "name_cell": parts[1],
                    "name": name_text(parts[1]),
                    "club": parts[2],
                    "time": parts[3],
                    "date": parts[4],
                    "meet": parts[5],
                    "orig": int(parts[0]),
                    "pid": (re.search(r"/Players/Details/(\d+)", parts[1]) or [None, ""])[1] if False else "",
                })
                m = re.search(r"/Players/Details/(\d+)", parts[1])
                current["rows"][-1]["pid"] = m.group(1) if m else ""
            continue
        if line.strip() == "אין שיא רשום.":
            current["empty"] = True
    if current:
        sections.append(current)
    return header, sections, summary


def render_section(section):
    lines = [f"## {section['title']}", ""]
    if not section["rows"]:
        lines.append("אין שיא רשום.")
        lines.append("")
        return lines
    lines.append("| # | שם | אגודה | שיא | תאריך | תחרות |")
    lines.append("|---:|---|---|---:|---|---|")
    for i, row in enumerate(section["rows"], 1):
        lines.append(f"| {i} | {row['name_cell']} | {row['club']} | {row['time']} | {row['date']} | {row['meet']} |")
    lines.append("")
    return lines


def summary_lines(sections, total, pool_label):
    by_event = {s["title"]: s["rows"] for s in sections}
    lines = [
        "## סיכום: דניאל מעודה",
        "",
        f"ההשוואה היא מול {total} הבנות ילידות 2015 שהשתתפו באליפות או במוקדמות. המקום הוא בין הבנות שיש להן שיא רשום במשחה, בבריכת {pool_label}.",
        "",
    ]
    have = []
    missing = []
    for event in EVENTS:
        rows = by_event.get(event, [])
        idx = next((i for i, r in enumerate(rows) if r["name"] == DANIEL), None)
        if idx is None:
            missing.append(event)
        else:
            have.append((event, rows, idx))
    if have:
        lines.append("| משחה | שיא | מקום | הפער מהראשונה | הבאה לפניה |")
        lines.append("|---|---:|---:|---|---|")
        for event, rows, idx in have:
            time = rows[idx]["time"]
            place = f"{idx + 1} מתוך {len(rows)}"
            if idx == 0:
                leader = "היא הראשונה"
                ahead = "—"
            else:
                leader_row = rows[0]
                prev = rows[idx - 1]
                leader = f"{gap(time, leader_row['time']):.2f} שניות ({leader_row['name']}, {leader_row['time']})"
                ahead = f"{prev['name']}, {prev['time']} (מהירה ב־{gap(time, prev['time']):.2f})"
            lines.append(f"| {event} | {time} | {place} | {leader} | {ahead} |")
        lines.append("")
    if missing:
        if len(missing) == 1:
            lines.append(f"אין לה שיא רשום ב־{missing[0]}.")
        elif len(missing) == 2:
            lines.append(f"אין לה שיא רשום ב־{missing[0]} וב־{missing[1]}.")
        else:
            body = "ב־" + ", ב־".join(missing[:-1]) + " וב־" + missing[-1]
            lines.append(f"אין לה שיא רשום {body}.")
        lines.append("")
    return lines


def update_header(header, year, meta, pool_label):
    if any("מתוכן" in line and "נוספו מהמוקדמות" in line for line in header):
        return header
    out = []
    replaced_count = False
    replaced_date = False
    replaced_source = False
    count = (
        f"{meta['total']} בנות שנולדו ב־{year} (גיל {meta['age']}) והשתתפו באליפות או במוקדמות הדרום והצפון. "
        f"מתוכן {meta['added']} נוספו מהמוקדמות, ורק השיאים שלהן עודכנו. השיאים הם לבריכת {pool_label} בלבד."
    )
    for line in header:
        if "השיאים הם לבריכת" in line and not replaced_count:
            out.append(count)
            replaced_count = True
            continue
        if line.startswith("הנתונים מהדף האישי") or line.startswith("השיאים של הבנות מהאליפות"):
            out.append("השיאים של הבנות מהאליפות נכונים ל־2.12.2026. השיאים של הבנות שנוספו מהמוקדמות נכונים ל־6.12.2026.")
            replaced_date = True
            continue
        if line.startswith("מקור"):
            out.append(SOURCES)
            replaced_source = True
            continue
        out.append(line)
    if not (replaced_count and replaced_date and replaced_source):
        raise SystemExit(f"header mismatch {year} {pool_label} {replaced_count} {replaced_date} {replaced_source}")
    return out


def main():
    if len(sys.argv) != 2:
        raise SystemExit("usage: merge_added_pbs.py YEAR")
    only = sys.argv[1]
    if only not in FILES:
        raise SystemExit(f"bad year {only}")
    added = json.loads(Path("/tmp/added_by_year.json").read_text(encoding="utf-8"))
    if set(added) != {only}:
        raise SystemExit(f"json years {sorted(added)} != {only}")
    profiles = {}
    for year, people in added.items():
        for pid, row in people.items():
            prof = load_profile(pid)
            if prof["gender"] and prof["gender"] != "נקבה":
                raise SystemExit(f"not female {year} {pid} {row['name']} {prof['gender']}")
            if prof["year"] and prof["year"] != year:
                raise SystemExit(f"wrong year {year} {pid} {row['name']} {prof['year']}")
            profiles.setdefault(year, {})[pid] = {**row, "pbs": prof["pbs"]}
        if len(profiles.get(year, {})) != len(people):
            raise SystemExit(f"profile count {year}")
    for year, meta in FILES.items():
        if year != only:
            continue
        people = profiles.get(year, {})
        for pool, filename, with_summary in meta["files"]:
            path = ROOT / filename
            original = path.read_text(encoding="utf-8")
            header, sections, _summary = parse_sections(original)
            by_title = {s["title"]: s for s in sections}
            if [s["title"] for s in sections] != EVENTS:
                raise SystemExit(f"event order {filename}: {[s['title'] for s in sections]}")
            inserted = 0
            for event in EVENTS:
                section = by_title[event]
                have = {r["pid"] for r in section["rows"]}
                changed = False
                for pid, swimmer in people.items():
                    rec = swimmer["pbs"][event].get(pool)
                    if not rec or pid in have:
                        continue
                    time, date, meet = rec
                    link = f"[{swimmer['name']}](https://loglig.com:2053/Players/Details/{pid})"
                    section["rows"].append({
                        "name_cell": link,
                        "name": swimmer["name"],
                        "club": swimmer["club"],
                        "time": time,
                        "date": date,
                        "meet": meet,
                        "orig": 10**9,
                        "pid": pid,
                    })
                    changed = True
                    inserted += 1
                if changed:
                    section["rows"].sort(key=lambda r: (to_sec(r["time"]), r["name"], r["orig"]))
            pool_label = "25 מטר" if pool == "25" else "50 מטר"
            header = update_header(header, year, meta, pool_label)
            lines = header[:]
            if lines and lines[-1] != "":
                lines.append("")
            for section in sections:
                lines.extend(render_section(section))
            if with_summary:
                lines.extend(summary_lines(sections, meta["total"], pool_label))
            text = "\n".join(lines).rstrip() + "\n"
            path.write_text(text, encoding="utf-8")
            print("updated", filename, "rows_added", inserted)
    print(f"YEAR_{only}_MERGED")


if __name__ == "__main__":
    main()
