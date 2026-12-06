#!/usr/bin/env python3
from pathlib import Path
import re
from html import unescape

ROOT = Path("/Users/liranmauda/github/swimming")
EVENTS = ["100 חזה", "200 חופשי", "100 פרפר", "200 פרפר", "100 מעורב אישי", "200 מעורב אישי", "400 מעורב אישי"]
DANIEL = "דניאל מעודה"
YEARS = {
    "2015": {"age": "11", "roster": "arena-2026-girls-2015.md", "p25": "arena-2026-girls-11-25m.md", "p50": "arena-2026-girls-11-50m.md"},
    "2014": {"age": "12", "roster": "arena-2026-girls-2014.md", "p25": "arena-2026-girls-12-25m.md", "p50": "arena-2026-girls-12-50m.md"},
    "2013": {"age": "13", "roster": "arena-2026-girls-2013.md", "p25": "arena-2026-girls-13-25m.md", "p50": "arena-2026-girls-13-50m.md"},
}
# Rosters were already expanded. Recomputing "new" from the current files would be 0.
ADDED = {"2015": 10, "2014": 55, "2013": 28}
SOURCES = (
    "מקורות: [האליפות](https://isr.org.il/comp.asp?compID=16803), "
    "[מוקדמות הדרום](https://isr.org.il/comp.asp?compID=16827), "
    "[מוקדמות הצפון](https://isr.org.il/comp.asp?compID=16828)."
)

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
    m = re.search(r"(\d{2}):(\d{2})\.(\d{2})", raw or "")
    if not m:
        return 10**9
    mm, ss, hs = m.groups()
    return int(mm) * 60 + int(ss) + int(hs) / 100

def gap(slower, faster):
    return to_sec(slower) - to_sec(faster)

def load_profile(pid):
    path = Path(f"/tmp/players/{pid}.html")
    html = path.read_text(errors="replace")
    if "שנת לידה" not in html:
        raise SystemExit(f"profile not loaded: {pid}")
    title_m = re.search(r"<title>(.*?)</title>", html, re.I | re.S)
    title = clean(title_m.group(1)) if title_m else ""
    year_m = re.search(r"שנת לידה</span>\s*(\d{4})", html)
    gender_m = re.search(r"מגדר</span>\s*([^<]+)", html)
    club_m = re.search(r"אגודה</span>\s*([^<]+)", html)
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
                    pbs[event][pool] = (time, date, meet)
    return {
        "name": title.replace("שחקן -", "").strip(),
        "year": year_m.group(1) if year_m else "",
        "gender": clean(gender_m.group(1)) if gender_m else "",
        "club": clean(club_m.group(1)) if club_m else "",
        "pbs": pbs,
    }

def parse_existing():
    found = {y: {} for y in YEARS}
    for year, meta in YEARS.items():
        text = (ROOT / meta["roster"]).read_text(encoding="utf-8")
        for line in text.splitlines():
            m = re.match(r"\| \d+ \| \*{0,2}\[(.+?)\]\(https://loglig.com:2053/Players/Details/(\d+)\)\*{0,2} \| (.+) \|$", line)
            if not m:
                continue
            name, pid, club = m.group(1), m.group(2), m.group(3)
            found[year][pid] = {"id": pid, "name": name, "club": club}
    return found

def parse_qualifiers():
    found = {y: {} for y in YEARS}
    for path in Path("/tmp/meets/res").glob("*.html"):
        html = path.read_text(errors="replace")
        for row in re.findall(r"<tr[\s\S]*?</tr>", html, re.I):
            m = re.search(r"/Players/Details/(\d+)", row)
            if not m:
                continue
            cells = [clean(c) for c in re.findall(r"<td[^>]*>([\s\S]*?)</td>", row, re.I)]
            cells = [c for c in cells if c]
            if len(cells) < 4 or cells[2] not in found:
                continue
            found[cells[2]].setdefault(m.group(1), {"id": m.group(1), "name": cells[1], "club": cells[3]})
    return found

def merge():
    existing = parse_existing()
    qual = parse_qualifiers()
    merged = {}
    added = {}
    for year in YEARS:
        people = dict(existing[year])
        new = []
        for pid, row in qual[year].items():
            if pid not in people:
                people[pid] = row
                new.append(pid)
        # refresh club/name from profile when the saved name is only a link label
        for pid, row in list(people.items()):
            prof = load_profile(pid)
            if prof["gender"] and prof["gender"] != "נקבה":
                del people[pid]
                continue
            if prof["year"] and prof["year"] != year:
                del people[pid]
                continue
            if not row["name"]:
                row["name"] = prof["name"]
            if not row["club"]:
                row["club"] = prof["club"]
            row["pbs"] = prof["pbs"]
        merged[year] = people
        added[year] = len(new)
    return merged, added

def write_roster(year, people, added):
    meta = YEARS[year]
    rows = sorted(people.values(), key=lambda s: (s["club"], s["name"]))
    lines = [
        f'# בנות ילידות {year} — אליפות ישראל "ארנה" לגילאים צעירים קיץ 2026',
        "",
        f"{len(rows)} בנות שנולדו ב־{year} (גיל {meta['age']}) והשתתפו באליפות (28–30.7.2026) או במוקדמות הדרום (19–20.6.2026) והצפון (20 ו־26.6.2026). נוספו {added} בנות מהמוקדמות שלא היו ברשימת האליפות. הרשימה מסודרת לפי אגודה, ובתוך כל אגודה לפי שם. השם מקושר לדף האישי בלוגליג.",
        "",
        SOURCES,
        "",
        "| # | שם | אגודה |",
        "|---:|---|---|",
    ]
    for i, s in enumerate(rows, 1):
        link = f"[{s['name']}](https://loglig.com:2053/Players/Details/{s['id']})"
        if s["name"] == DANIEL:
            link = f"**{link}**"
        lines.append(f"| {i} | {link} | {s['club']} |")
    lines.append("")
    (ROOT / meta["roster"]).write_text("\n".join(lines), encoding="utf-8")
    print("roster", meta["roster"], len(rows), "added", added)

def write_pbs(year, people, pool, pool_label, filename, with_summary):
    meta = YEARS[year]
    rows = list(people.values())
    lines = [
        f'# שיאים אישיים, בריכת {pool_label} — בנות {year}, אליפות ישראל "ארנה" לגילאים צעירים קיץ 2026',
        "",
        f"{len(rows)} בנות שנולדו ב־{year} (גיל {meta['age']}) והשתתפו באליפות או במוקדמות הדרום והצפון. השיאים הם לבריכת {pool_label} בלבד.",
        "",
        "המשחים הם 100 חזה, 200 חופשי, 100 פרפר, 200 פרפר, 100 מעורב אישי, 200 מעורב אישי ו־400 מעורב אישי. בכל טבלה הבנות מסודרות מהשיא המהיר לאיטי. מופיעות רק בנות שיש להן שיא רשום במשחה הזה.",
        "",
        "הנתונים מהדף האישי בלוגליג, נכון ל־6.12.2026.",
        "",
        SOURCES,
        "",
    ]
    ranks = {}
    for event in EVENTS:
        ranked = []
        for s in rows:
            rec = s["pbs"][event].get(pool)
            if rec:
                ranked.append((s, rec))
        ranked.sort(key=lambda item: (to_sec(item[1][0]), item[0]["name"]))
        lines.append(f"## {event}")
        lines.append("")
        daniel_idx = None
        if not ranked:
            lines.append("אין שיא רשום.")
            lines.append("")
        else:
            lines.append("| # | שם | אגודה | שיא | תאריך | תחרות |")
            lines.append("|---:|---|---|---:|---|---|")
            for i, (s, (time, date, meet)) in enumerate(ranked, 1):
                link = f"[{s['name']}](https://loglig.com:2053/Players/Details/{s['id']})"
                if s["name"] == DANIEL:
                    link = f"**{link}**"
                    daniel_idx = i - 1
                lines.append(f"| {i} | {link} | {s['club']} | {fmt_time(time)} | {fmt_date(date)} | {meet} |")
            lines.append("")
        ranks[event] = (ranked, daniel_idx)
    if with_summary:
        lines.append("## סיכום: דניאל מעודה")
        lines.append("")
        lines.append(f"ההשוואה היא מול {len(rows)} הבנות ילידות 2015 שהשתתפו באליפות או במוקדמות. המקום הוא בין הבנות שיש להן שיא רשום במשחה, בבריכת {pool_label}.")
        lines.append("")
        have = [(e, ranks[e]) for e in EVENTS if ranks[e][1] is not None]
        missing = [e for e in EVENTS if ranks[e][1] is None]
        if have:
            lines.append("| משחה | שיא | מקום | הפער מהראשונה | הבאה לפניה |")
            lines.append("|---|---:|---:|---|---|")
            for event, (ranked, idx) in have:
                s, (time, date, meet) = ranked[idx]
                place = f"{idx + 1} מתוך {len(ranked)}"
                if idx == 0:
                    leader = "היא הראשונה"
                    ahead = "—"
                else:
                    ls, (lt, _, _) = ranked[0]
                    prev, (pt, _, _) = ranked[idx - 1]
                    leader = f"{gap(time, lt):.2f} שניות ({ls['name']}, {fmt_time(lt)})"
                    ahead = f"{prev['name']}, {fmt_time(pt)} (מהירה ב־{gap(time, pt):.2f})"
                lines.append(f"| {event} | {fmt_time(time)} | {place} | {leader} | {ahead} |")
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
    (ROOT / filename).write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    print("pbs", filename)

def main():
    merged, added = merge()
    for year, meta in YEARS.items():
        people = merged[year]
        write_roster(year, people, ADDED[year])
        write_pbs(year, people, "25", "25 מטר", meta["p25"], year == "2015")
        write_pbs(year, people, "50", "50 מטר", meta["p50"], year == "2015")
    print("REBUILD_DONE")

if __name__ == "__main__":
    main()
