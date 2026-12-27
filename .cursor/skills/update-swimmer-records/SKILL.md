---
name: update-swimmer-records
description: >-
  Updates one swimmer's personal records (שיאים אישיים, not relays) from the
  Loglig player URL written in the arena markdown files, using a single HTTP
  request, then rebuilds data.js. Use when the user asks to update a swimmer's records, personal
  bests, or שיאים, including when they supply a competition
  link (comp.asp, AthleticsDisciplines, AthleticsDisciplineResults) and the
  markdown has no player URL.
---

# Update swimmer records

Go to the swimmer URL as written in the MD file and get all the records in only one request. If there is no swimmer URL in the MD file, get the record page from the supplied link. If that supplied link is a competition link, get the swimmer URL from there, then get the records. Make as few requests as possible. The script is the only client allowed to touch the network.

Do not use curl, WebFetch, or a browser against Loglig or isr.org.il. Do not follow redirects yourself. Do not start a local web server.

## Same day

Before any request, read `עדכון אחרון` on that swimmer's row in `girls-{year}.md`. If that date is today, do not fetch her page and do not rewrite her records or her date. For a whole roster, skip every girl already updated today and request only the others.

The script enforces this. When her roster date is today it prints `requests: 0` and `skipped: true` and opens no connection. Do not edit the pool files and do not rebuild `data.js` for a skipped swimmer. Tell the user she was already updated today.

## Fetch

From the repository root:

```bash
python3 .cursor/skills/update-swimmer-records/scripts/fetch_records.py --name "דניאל מעודה"
```

The script searches `girls-*.md` for `[name](https://loglig.com:2053/Players/Details/ID)`. When that URL is present it requests the records page once, with `Cookie: DetailsPageVisited=visited` and the `seasonId` saved in `.cursor/skills/update-swimmer-records/season_id.txt`. It does not follow a redirect to the same URL.

A second player-page request happens only when Loglig redirects to a different `seasonId`. The script then saves the new id. Call the script once. If it exits non-zero, stop and report its error. Do not invent another request.

When the name is not in the markdown, pass the user-supplied link:

```bash
python3 .cursor/skills/update-swimmer-records/scripts/fetch_records.py --name "שם מלא" --player-url "https://loglig.com:2053/Players/Details/ID"
python3 .cursor/skills/update-swimmer-records/scripts/fetch_records.py --name "שם מלא" --competition-url "https://isr.org.il/comp.asp?compID=16803"
```

A competition link (`comp.asp`, `AthleticsDisciplines`, or `AthleticsDisciplineResults`) is read only until the player URL appears. Result pages are opened one at a time, individual events before relays, and the rest are not opened. The records page is then one more request. A markdown player URL wins over a supplied link, so a competition page is not fetched.

The script prints JSON. `records` is every personal best in the מקצוע / אורך הבריכה / תוצאה table, for 25m and 50m. Relays (שליחים) are counted in `relays_skipped` and are not records. `requests` is the number of HTTP requests that were sent.

## Apply the records

Use `birth_year` to choose the files.

- `girls-{birth_year}-25m.md`
- `girls-{birth_year}-50m.md`

For each record, update that pool file. Keep the row format `| # | [name](player url) | club | time | date | meet |`. Keep `**bold**` only for a swimmer the file already bolds. Times stay `M:SS.hh`, including `0:37.68`.

In an existing `## {event}` section, replace this swimmer's row or insert it so times stay fastest to slowest, then renumber that section. If the section does not exist, add it with only this swimmer. Do not delete other swimmers. Do not add relay sections.

If `## סיכום: {name}` already exists, recompute this swimmer's rows from the sections just written. Rank 1 says `היא הראשונה` and `—` for the swimmer ahead. Any other rank uses the existing gap wording: seconds behind the leader, then the swimmer immediately ahead. When a section contains only this swimmer, say that this place is not a comparison with the other girls.

In `girls-{birth_year}.md`, set `עדכון אחרון` on this swimmer's roster row to the fetch date, `D.M.YYYY`. Leave every other girl's date unchanged. If that column is missing, add it and fill only this swimmer.

After the pool files and the roster date are updated, rebuild the lookup data:

```bash
python3 helpers/build_lookup_site.py
```

Increment the `data.js?v=` number in `index.html` and `list.html`. If the script exits non-zero, or the swimmer was skipped, do not rebuild `data.js`.

Tell the user the request count from the JSON, which records changed, and which personal records were added. Do not include relays.
