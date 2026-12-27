#!/usr/bin/env python3
"""Fetch one swimmer's personal records with the fewest Loglig requests.

A player page is one request: send Cookie DetailsPageVisited=visited and the
saved seasonId, and do not follow redirects. A second request is allowed only
when the response redirects to a different seasonId. A redirect to the same
URL is a loop and stops the run.
"""

import argparse
import fcntl
import json
import os
import re
import sys
import time
from datetime import date
from html import unescape
from http.client import HTTPConnection, HTTPSConnection
from pathlib import Path
from urllib.parse import parse_qsl, urljoin, urlsplit

COOKIE = "DetailsPageVisited=visited"
LOGLIG = "https://loglig.com:2053"
REDIRECTS = {301, 302, 303, 307, 308}
PLAYER_RE = re.compile(r"/Players/Details/(\d+)")
LINK_RE = re.compile(
    r"\[([^\]]+)\]\(https://loglig\.com:2053/Players/Details/(\d+)\)"
)


def repo_root():
    for parent in Path(__file__).resolve().parents:
        if (parent / "helpers" / "build_lookup_site.py").exists():
            return parent
    raise SystemExit("repository root not found")


def season_path(explicit):
    if explicit:
        return Path(explicit)
    return Path(__file__).resolve().parents[1] / "season_id.txt"


def read_season(path):
    text = path.read_text().strip() if path.exists() else ""
    return text or "1786"


def write_season(path, season):
    path.write_text(str(season) + "\n")


def normalize(value):
    return re.sub(r"\s+", " ", value.replace("**", "").replace("׳", "'")).strip()


def clean(value):
    text = re.sub(r"<[^>]+>", " ", value)
    return re.sub(r"\s+", " ", unescape(text)).strip()


def pace():
    """Space request starts when LOGLIG_MIN_INTERVAL is set. Unset means no wait."""
    raw = os.environ.get("LOGLIG_MIN_INTERVAL", "").strip()
    if not raw:
        return
    try:
        gap = float(raw)
    except ValueError:
        raise SystemExit(f"bad LOGLIG_MIN_INTERVAL: {raw}")
    if gap <= 0:
        return
    path = os.environ.get("LOGLIG_STAMP_FILE", "/tmp/loglig-request-stamp")
    directory = os.path.dirname(path)
    if directory:
        os.makedirs(directory, exist_ok=True)
    with open(path, "a+") as handle:
        fcntl.flock(handle, fcntl.LOCK_EX)
        handle.seek(0)
        stamped = handle.read().strip()
        last = float(stamped) if stamped else 0.0
        wait = last + gap - time.time()
        if wait > 0:
            time.sleep(wait)
        handle.seek(0)
        handle.truncate()
        handle.write(f"{time.time():.3f}")
        handle.flush()


def request_once(url):
    pace()
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise SystemExit(f"unsupported url: {url}")
    port = parts.port or (443 if parts.scheme == "https" else 80)
    connection_cls = HTTPSConnection if parts.scheme == "https" else HTTPConnection
    connection = connection_cls(parts.hostname, port, timeout=30)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    host = parts.hostname or ""
    headers = {"User-Agent": "Mozilla/5.0", "Accept": "text/html", "Connection": "close"}
    if "loglig.com" in host or host in ("127.0.0.1", "localhost"):
        headers["Cookie"] = COOKIE
    try:
        connection.request("GET", path, headers=headers)
        response = connection.getresponse()
        body = response.read()
        headers_out = {key.lower(): value for key, value in response.getheaders()}
        status = response.status
    finally:
        connection.close()
    print(f"request GET {url} -> {status}", file=sys.stderr)
    return status, headers_out, body


def decode(body):
    return body.decode("utf-8", "replace")


def with_season(url, season):
    match = PLAYER_RE.search(url)
    if not match:
        raise SystemExit(f"not a player url: {url}")
    parts = urlsplit(url)
    host = parts.hostname or ""
    if "loglig.com" in host:
        base = LOGLIG
    else:
        base = f"{parts.scheme}://{parts.netloc}"
    return f"{base}/Players/Details/{match.group(1)}?seasonId={season}"


def same_url(left, right):
    a, b = urlsplit(left), urlsplit(right)
    return (a.scheme, a.netloc, a.path, a.query) == (b.scheme, b.netloc, b.path, b.query)


def season_of(url):
    for key, value in parse_qsl(urlsplit(url).query):
        if key == "seasonId" and value.isdigit():
            return value
    return None


def is_records_page(html):
    return "מקצוע" in html and "אורך הבריכה" in html and "תוצאה" in html


def fail(message, requests_made):
    print(json.dumps({"requests": requests_made, "error": message}, ensure_ascii=False), file=sys.stderr)
    raise SystemExit(2)


def fetch_player_page(url, season_file):
    season = read_season(season_file)
    current = with_season(url, season)
    status, headers, body = request_once(current)
    count = 1
    if status in REDIRECTS:
        location = urljoin(current, headers.get("location", ""))
        new_season = season_of(location)
        if same_url(location, current) or not new_season or new_season == season:
            fail("player page redirected to itself; refused to follow the loop", count)
        current = with_season(location, new_season)
        status, headers, body = request_once(current)
        count = 2
        season = new_season
        if status in REDIRECTS:
            fail("player page redirected again; stopped", count)
    html = decode(body)
    if "יותר מדי" in html:
        fail("Loglig rate limit; stopped", count)
    if status == 200 and not is_records_page(html):
        return None, count, current
    if status != 200 or not is_records_page(html):
        fail(f"player page was not the records page (status {status})", count)
    write_season(season_file, season)
    return html, count, current


def fmt_time(raw):
    match = re.search(r"(\d+):(\d{2})\.(\d{2})", raw or "")
    if not match:
        return None
    return f"{int(match.group(1))}:{match.group(2)}.{match.group(3)}"


def fmt_date(raw):
    match = re.search(r"(\d{2})/(\d{2})/(\d{4})", raw or "")
    if not match:
        return raw or ""
    day, month, year = match.groups()
    return f"{int(day)}.{int(month)}.{year}"


def parse_profile(html):
    title = re.search(r"<title>\s*שחקן\s*-\s*(.*?)</title>", html, re.I | re.S)
    year = re.search(r"שנת לידה</span>\s*(\d{4})", html)
    club = re.search(r"אגודה</span>\s*([^<]+)", html)
    return {
        "name": clean(title.group(1)) if title else "",
        "birth_year": year.group(1) if year else "",
        "club": clean(club.group(1)) if club else "",
    }


def parse_records(html):
    html = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
    tables = re.findall(r"<table[\s\S]*?</table>", html, re.I)
    records = []
    relays = 0
    for table in tables:
        rows = re.findall(r"<tr[\s\S]*?</tr>", table, re.I)
        if not rows:
            continue
        header = [clean(cell) for cell in re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", rows[0], re.I)]
        if "מקצוע" not in header or "תוצאה" not in header or "מיקום במשחה" in header:
            continue
        for row in rows[1:]:
            cells = [clean(cell) for cell in re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", row, re.I)]
            cells = [cell for cell in cells if cell and not cell.startswith("טוען")]
            if len(cells) < 4:
                continue
            event, pool, result = cells[0], cells[1], cells[2]
            if pool not in ("25", "50"):
                continue
            if "שליח" in event:
                relays += 1
                continue
            time = fmt_time(result)
            if not time or time == "0:00.00":
                continue
            records.append(
                {
                    "event": event,
                    "pool": pool,
                    "time": time,
                    "date": fmt_date(cells[3] if len(cells) > 3 else ""),
                    "meet": cells[4] if len(cells) > 4 else "",
                }
            )
        if records or relays:
            break
    return records, relays


def cells(line):
    return [part.strip() for part in line.strip().strip("|").split("|")]


def roster_update_date(root, player_id):
    """Return the roster עדכון אחרון date for this player, or None."""
    for path in sorted(root.glob("girls-20??.md")):
        header = None
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.startswith("|"):
                continue
            parts = cells(line)
            if parts and parts[0] == "#":
                header = parts
                continue
            if not header or "עדכון אחרון" not in header:
                continue
            if f"/Players/Details/{player_id})" not in line:
                continue
            index = header.index("עדכון אחרון")
            if index >= len(parts):
                return None
            match = re.fullmatch(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", parts[index])
            if not match:
                return None
            day, month, year = (int(part) for part in match.groups())
            try:
                return date(year, month, day)
            except ValueError:
                return None
    return None


def find_in_markdown(root, name):
    wanted = normalize(name)
    found = []
    for path in sorted(root.glob("*.md")):
        for match in LINK_RE.finditer(path.read_text(encoding="utf-8")):
            if normalize(match.group(1)) == wanted:
                found.append((path.name, match.group(2)))
    if not found:
        return None
    ids = {player_id for _, player_id in found}
    if len(ids) > 1:
        raise SystemExit(f"more than one player id for {name}: {sorted(ids)}")
    return found[0][1]


def bounded_name(text, name):
    text = normalize(text)
    name = normalize(name)
    return re.search(
        rf"(?:^|[\s|,]){re.escape(name)}(?:$|[\s|,])",
        text,
    ) is not None


def find_player_id(html, name):
    for row in re.findall(r"<tr[\s\S]*?</tr>", html, re.I):
        match = PLAYER_RE.search(row)
        if not match:
            continue
        anchor = " ".join(clean(part) for part in re.findall(r">([^<]+)<", row))
        if bounded_name(anchor, name) or bounded_name(clean(row), name):
            return match.group(1)
    return None


def hrefs(html, base, marker):
    found = []
    for match in re.finditer(r"""(?:href|src)\s*=\s*["']([^"']+)["']""", html, re.I):
        href = unescape(match.group(1))
        if marker not in href or ".pdf" in href.lower() or "ExportSwimming" in href:
            continue
        tag_start = html.rfind("<", 0, match.start())
        tag_end = html.find(">", match.end())
        label = ""
        if tag_start >= 0 and tag_end > tag_start and html[tag_start:tag_start + 2].lower() == "<a":
            close = html.lower().find("</a>", tag_end)
            if close > tag_end:
                label = clean(html[tag_end + 1:close])
        found.append((urljoin(base, href), label))
    unique = []
    seen = set()
    for url, label in found:
        if url in seen:
            continue
        seen.add(url)
        unique.append((url, label))
    return unique


def fetch_document(url, counter):
    status, headers, body = request_once(url)
    counter[0] += 1
    if status in REDIRECTS:
        location = urljoin(url, headers.get("location", ""))
        if same_url(location, url):
            fail("page redirected to itself; refused to follow the loop", counter[0])
        status, headers, body = request_once(location)
        counter[0] += 1
        url = location
        if status in REDIRECTS:
            fail("page redirected again; stopped", counter[0])
    html = decode(body)
    if status != 200:
        fail(f"page status {status} for {url}", counter[0])
    return html, url


def discover_player_id(start_url, name, counter):
    if "AthleticsDisciplineResults/" in start_url:
        html, _ = fetch_document(start_url, counter)
        return find_player_id(html, name)

    html, page_url = fetch_document(start_url, counter)
    player_id = find_player_id(html, name)
    if player_id:
        return player_id

    results = hrefs(html, page_url, "AthleticsDisciplineResults/")
    if not results:
        disciplines = hrefs(html, page_url, "AthleticsDisciplines/")
        if disciplines:
            html, page_url = fetch_document(disciplines[0][0], counter)
            player_id = find_player_id(html, name)
            if player_id:
                return player_id
            results = hrefs(html, page_url, "AthleticsDisciplineResults/")

    individuals = [item for item in results if "שליח" not in item[1]]
    relays = [item for item in results if "שליח" in item[1]]
    for url, _label in individuals + relays:
        html, _ = fetch_document(url, counter)
        player_id = find_player_id(html, name)
        if player_id:
            return player_id
    return None


def emit(payload):
    print(json.dumps(payload, ensure_ascii=False, indent=2))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--name")
    parser.add_argument("--player-url")
    parser.add_argument("--competition-url")
    parser.add_argument("--season-file")
    args = parser.parse_args()
    if not args.name and not args.player_url:
        parser.error("pass --name or --player-url")

    root = repo_root()
    season_file = season_path(args.season_file)
    player_url = args.player_url
    markdown_id = find_in_markdown(root, args.name) if args.name else None
    if markdown_id:
        player_url = f"{LOGLIG}/Players/Details/{markdown_id}"
        if args.competition_url or args.player_url:
            print("using the player URL written in the markdown", file=sys.stderr)

    known_id = markdown_id
    if not known_id and player_url:
        match = PLAYER_RE.search(player_url)
        if match:
            known_id = match.group(1)
    if known_id:
        updated = roster_update_date(root, known_id)
        if updated == date.today():
            emit(
                {
                    "requests": 0,
                    "skipped": True,
                    "reason": f"already updated {updated.day}.{updated.month}.{updated.year}",
                    "player_id": known_id,
                    "name": args.name or "",
                    "records": [],
                }
            )
            return

    counter = [0]
    if not player_url:
        if not args.competition_url:
            emit(
                {
                    "requests": 0,
                    "error": "no swimmer URL in the markdown; pass the supplied link with --competition-url or --player-url",
                }
            )
            raise SystemExit(3)
        player_id = discover_player_id(args.competition_url, args.name, counter)
        if not player_id:
            fail("swimmer was not on the competition link", counter[0])
        player_url = f"{LOGLIG}/Players/Details/{player_id}"

    html, player_requests, final_url = fetch_player_page(player_url, season_file)
    if html is None:
        match = PLAYER_RE.search(final_url or player_url or "")
        emit(
            {
                "requests": counter[0] + player_requests,
                "skipped": True,
                "reason": "player page was not the records page (status 200)",
                "player_id": match.group(1) if match else known_id or "",
                "name": args.name or "",
                "records": [],
            }
        )
        return
    profile = parse_profile(html)
    records, relays = parse_records(html)
    player_id = PLAYER_RE.search(final_url).group(1)
    emit(
        {
            "requests": counter[0] + player_requests,
            "player_id": player_id,
            "player_url": f"{LOGLIG}/Players/Details/{player_id}" if "loglig.com" in final_url else final_url,
            "name": profile["name"] or args.name or "",
            "birth_year": profile["birth_year"],
            "club": profile["club"],
            "relays_skipped": relays,
            "records": records,
        }
    )


if __name__ == "__main__":
    main()
