---
name: copy-swimmer-seasons
description: >-
  Copies one swimmer's Loglig season results (תוצאות) into the season-results
  file for her birth year, then rebuilds data.js. Use when the user asks to copy, fetch, or update
  season results, תוצאות לפי עונה, or a season-results file. A season already
  copied is not requested
  again unless it is the current season. The current season is updated only
  from the latest stored date.
---

# Copy swimmer seasons

Copy the תוצאות table from the swimmer's Loglig page into the season-results file for her birth year. One season is one page. Make as few requests as possible. The script is the only client allowed to touch the network.

Do not use curl, WebFetch, or a browser against Loglig or isr.org.il. Do not follow redirects yourself. Do not start a local web server. Do not edit the season-results files by hand. Do not change personal-record files.

## Rules

Once the season is copied for that swimmer, do not update that season again, unless it is the current season. For example, for דניאל מעודה there is no need to update 2024-2025, as that season will never return.

For the current season, update only from the latest date we have.

The season is the key in the file, not a field on each swim.

A swim is a date, a time, and a competition name. It does not contain `season`, `event`, `pool`, `relay`, `meet`, `category`, `heat`, `lane`, `heat_place`, `place`, or `points`.

A result that is not a time is not stored. `NM`, `NS`, `DQ`, `DNF`, and `DNS` are not times.

## Fetch

From the repository root:

```bash
python3 .cursor/skills/copy-swimmer-seasons/scripts/fetch_season_results.py --name "דניאל מעודה"
```

The script reads `[name](https://loglig.com:2053/Players/Details/ID)` from `girls-*.md`. It requests a player page with `Cookie: DetailsPageVisited=visited` and a `seasonId`. It does not follow a redirect to the same URL. A second request on that page happens only when Loglig redirects to a different `seasonId`.

Call the script once. If it exits non-zero, stop and report its error. Do not invent another request.

The earliest season requested is the one in which she is 10. Her age in a season is that season's last year minus her birth year. A girl born in 2015 is 10 in 2024-2025, because 2025 − 2015 = 10. A girl born in 2014 is 10 in 2023-2024, because 2024 − 2014 = 10. The script does not request a season where that age is under 10. It walks backward from the current season and stops when a season page has no results.

A season already in her birth-year file whose swims include a competition name, and whose `season_id` is not the current season, is not requested. A stored season whose swims have no competition name is requested once and replaced from the page. The current season is the newest id in the season list. That page is still one request: Loglig does not filter by date. Rows dated before the latest stored date are left as stored. Rows on that date are replaced from the page when the page still has that date, and later dates are added. When the stored current season has no competition name, the page replaces that season.

The first copy of a swimmer requests every season from the current one back to the season in which she is 10, until an empty season. A later copy of דניאל מעודה requests only the current season. 2024-2025 stays as copied. 2025-2026 stays as copied too, while it is not the current season.

## File

Girls born in 2015 are stored in `season-results-2015.json`. Girls born in 2014 are stored in `season-results-2014.json`. The roster file `girls-{year}.md` chooses the file before any request. Each file is keyed by player id, then by season label, then by event, then by pool. Each swim is a date, a time, and a competition name. Relays stay in the file as events whose name contains שליחים. There is no `relay` field.

```json
"2023-2024": {
  "season_id": "1533",
  "100 חזה": {
    "25": [
      ["12.4.2024", "1:54.46", "ליגה צעירים בת ים"],
      ["2.7.2024", "1:47.23", "ליגה לצעירים בית ברל 1"]
    ]
  },
  "4X50 חופשי שליחים": {
    "25": [
      ["29.3.2024", "2:54.21", "אליפות חורף 10-11 מרכז"]
    ]
  }
}
```

Dates stay `D.M.YYYY`. Times stay `M:SS.hh`, including `0:37.68`. The same event and pool can have more than one time on the same date.

The script prints JSON. `requests` is the number of HTTP requests. `skipped_seasons` are the copied seasons that were not requested. `refreshed_seasons` are seasons replaced because their stored swims had no competition name. `from_date` is the latest stored date of the current season, and `added` is how many current-season results were new.

After the script writes the season-results file, rebuild the lookup data:

```bash
python3 helpers/build_lookup_site.py
```

Increment the `data.js?v=` number in `index.html` and `list.html`. If the script exits non-zero, the season file was not updated, so do not rebuild `data.js`.

Tell the user the request count, which seasons were skipped, which seasons were refreshed, the current season, and which results were added from that date.
