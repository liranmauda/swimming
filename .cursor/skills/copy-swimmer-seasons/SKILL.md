---
name: copy-swimmer-seasons
description: >-
  Copies one swimmer's Loglig season results (תוצאות) into the season-results
  file for her birth year. Use when the user asks to copy, fetch, or update
  season results, תוצאות לפי עונה, or a season-results file. A season already
  copied is not requested
  again unless it is the current season. The current season is updated only
  from the latest stored date.
---

# Copy swimmer seasons

Copy the תוצאות table from the swimmer's Loglig page into the season-results file for her birth year. One season is one page. Make as few requests as possible. The script is the only client allowed to touch the network.

Do not use curl, WebFetch, or a browser against Loglig or isr.org.il. Do not follow redirects yourself. Do not start a local web server. Do not edit the season-results files by hand. Do not change personal-record files or rebuild `data.js`.

## Rules

Once the season is copied for that swimmer, do not update that season again, unless it is the current season. For example, for דניאל מעודה there is no need to update 2024-2025, as that season will never return.

For the current season, update only from the latest date we have.

The season is the key in the file, not a field on each swim.

A swim does not contain `season`, `event`, `pool`, `relay`, `meet`, `category`, `heat`, `lane`, `heat_place`, `place`, or `points`.

## Fetch

From the repository root:

```bash
python3 .cursor/skills/copy-swimmer-seasons/scripts/fetch_season_results.py --name "דניאל מעודה"
```

The script reads `[name](https://loglig.com:2053/Players/Details/ID)` from `girls-*.md`. It requests a player page with `Cookie: DetailsPageVisited=visited` and a `seasonId`. It does not follow a redirect to the same URL. A second request on that page happens only when Loglig redirects to a different `seasonId`.

Call the script once. If it exits non-zero, stop and report its error. Do not invent another request.

Swimmers born 2015 start at 2024-2025. Swimmers born 2014 start at 2023-2024. The script does not request an earlier season. It walks backward from the current season and stops when a season page has no results.

A season already in her birth-year file whose `season_id` is not the current season is not requested. The current season is the newest id in the season list. That page is still one request: Loglig does not filter by date. Rows dated before the latest stored date are left as stored. Rows on that date are replaced from the page when the page still has that date, and later dates are added.

The first copy of a swimmer requests every season from the current one back to her first season, until an empty season. A later copy of דניאל מעודה requests only the current season. 2024-2025 stays as copied. 2025-2026 stays as copied too, while it is not the current season.

## File

Girls born in 2015 are stored in `season-results-2015.json`. Girls born in 2014 are stored in `season-results-2014.json`. The roster file `girls-{year}.md` chooses the file before any request. Each file is keyed by player id, then by season label, then by event, then by pool. Each swim is a date and a time. Relays stay in the file as events whose name contains שליחים. There is no `relay` field.

```json
"2024-2025": {
  "season_id": "1605",
  "100 חזה": {
    "25": [
      ["22.11.2024", "1:50.60"],
      ["17.1.2025", "1:54.45"]
    ]
  },
  "4X50 חופשי שליחים": {
    "25": [
      ["17.2.2025", "2:34.85"]
    ]
  }
}
```

Dates stay `D.M.YYYY`. Times stay `M:SS.hh`, including `0:37.68`. The same event and pool can have more than one time on the same date.

The script prints JSON. `requests` is the number of HTTP requests. `skipped_seasons` are the copied seasons that were not requested. `from_date` is the latest stored date of the current season, and `added` is how many current-season results were new.

Tell the user the request count, which seasons were skipped, the current season, and which results were added from that date.
