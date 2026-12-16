const data = window.SWIM_DATA;
const params = new URLSearchParams(location.search);
const year = params.get("year") || "";
const pool = params.get("pool") || "";
const eventName = params.get("event") || "";
const swimmerId = params.get("id") || "";
const season = /^\d{4}-\d{4}$/.test(params.get("season") || "") ? params.get("season") : "";
const through = params.get("through") === "1";
const rankedTime = /^\d+:\d{2}\.\d{2,3}$/.test(params.get("time") || "") ? params.get("time") : "";
const recordDate = /^\d{1,2}\.\d{1,2}\.\d{4}$/.test(params.get("recordDate") || "") ? params.get("recordDate") : "";
const title = document.querySelector("#title");
const lede = document.querySelector("#lede");
const list = document.querySelector("#list");
const back = document.querySelector("#back");

const from = params.get("from") || "";
if (from.startsWith("?") && !from.includes("://") && !from.includes("\\")) {
  back.href = `index.html${from}`;
}

const knownEvent = data.events.includes(eventName);
const knownPool = pool === "25" || pool === "50";
const knownYear = /^\d{4}$/.test(year);

if (!knownEvent || !knownPool || !knownYear) {
  title.textContent = "המשחה לא נמצא";
  lede.textContent = "אין טבלת שיאים לבקשה הזו.";
} else if (season) {
  const rows = seasonRows(year, season, pool, eventName, swimmerId, rankedTime, recordDate, through);
  const seasonText = through ? `עד עונת ${season}, כולל העונות שלפניה` : `עונת ${season}`;
  document.title = `${eventName} · בריכת ${pool} מטר · ${through ? `עד עונת ${season}` : `עונת ${season}`}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר · ילידות ${year} · ${seasonText}. ${rows.length} בנות עם תוצאה, מהמהירה לאיטית.`
    : `בריכת ${pool} מטר · ילידות ${year} · ${seasonText}. אין תוצאה שמורה.`;
  if (rows.length) renderTable(rows, swimmerId, true);
} else {
  const rows = data.tables[`${year}|${pool}|${eventName}`] || [];
  document.title = `${eventName} · בריכת ${pool} מטר — ילידות ${year}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר · ילידות ${year}. ${rows.length} בנות עם שיא רשום, מהמהירה לאיטית.`
    : `בריכת ${pool} מטר · ילידות ${year}. אין שיא רשום.`;
  if (rows.length) renderTable(rows, swimmerId, false);
}

function seasonStart(label) {
  const match = /^(\d{4})-\d{4}$/.exec(String(label || ""));
  return match ? Number(match[1]) : NaN;
}

function seasonOf(value) {
  const match = String(value || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return "";
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12) return "";
  const start = month >= 9 ? year : year - 1;
  return `${start}-${start + 1}`;
}

function recordById(year, pool, eventName) {
  const records = new Map();
  for (const row of data.tables[`${year}|${pool}|${eventName}`] || []) records.set(row.id, row);
  return records;
}

function bestInSeasonWindow(year, season, pool, eventName, through) {
  const limit = seasonStart(season);
  const records = recordById(year, pool, eventName);
  const best = new Map();
  const consider = (row) => {
    const record = records.get(row.id);
    if (record && toMilliseconds(row.time) < toMilliseconds(record.time)) return;
    const current = best.get(row.id);
    if (!current || toMilliseconds(row.time) < toMilliseconds(current.time)) best.set(row.id, { ...row });
  };
  if (through) {
    for (const [key, swims] of Object.entries(data.seasons || {})) {
      const parts = key.split("|");
      if (parts.length < 4) continue;
      const [keyYear, label, keyPool, ...eventParts] = parts;
      if (keyYear !== String(year) || keyPool !== String(pool) || eventParts.join("|") !== eventName) continue;
      const start = seasonStart(label);
      if (!Number.isFinite(start) || start > limit) continue;
      for (const row of swims) consider(row);
    }
  } else {
    for (const row of (data.seasons || {})[`${year}|${season}|${pool}|${eventName}`] || []) consider(row);
  }
  for (const record of records.values()) {
    const start = seasonStart(seasonOf(record.date));
    if (!Number.isFinite(start) || start > limit) continue;
    if (!through && seasonOf(record.date) !== season) continue;
    const current = best.get(record.id);
    if (!current || toMilliseconds(record.time) < toMilliseconds(current.time)) best.set(record.id, { ...record });
  }
  return [...best.values()];
}

function seasonRows(year, season, pool, eventName, swimmerId, rankedTime, recordDate, through) {
  const source = bestInSeasonWindow(year, season, pool, eventName, through);
  const rows = source.map((row) => ({ ...row }));
  if (rankedTime && swimmerId) {
    let existing = rows.find((row) => row.id === swimmerId);
    if (!existing) {
      const swimmer = (data.swimmers || []).find((item) => item.id === swimmerId);
      existing = {
        id: swimmerId,
        name: swimmer ? swimmer.name : "",
        club: swimmer ? swimmer.club : "",
        time: rankedTime,
        date: recordDate,
      };
      rows.push(existing);
    } else if (toMilliseconds(existing.time) !== toMilliseconds(rankedTime)) {
      existing.time = rankedTime;
      existing.date = recordDate;
    } else if (recordDate) {
      existing.date = recordDate;
    }
  }
  rows.sort(compareSwimRows);
  rows.forEach((row, index) => {
    row.rank = index + 1;
  });
  return rows;
}

function renderTable(rows, currentId, seasonMode) {
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  const table = document.createElement("table");
  table.className = "records";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  const labels = seasonMode
    ? ["#", "שם", "אגודה", "תוצאה", "תאריך"]
    : ["#", "שם", "אגודה", "שיא", "תאריך", "תחרות"];
  for (const label of labels) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    if (label === "#" || label === "שיא" || label === "תוצאה" || label === "תאריך") cell.className = "num";
    headRow.append(cell);
  }
  head.append(headRow);

  const body = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    if (currentId && row.id === currentId) tr.className = "is-current";
    tr.append(
      cell(String(row.rank), "num"),
      nameCell(row),
      cell(row.club),
      cell(row.time, "num"),
      cell(row.date, "num"),
    );
    if (!seasonMode) tr.append(cell(row.meet));
    body.append(tr);
  }
  table.append(head, body);
  sheet.append(table);
  list.append(sheet);
  const current = table.querySelector(".is-current");
  if (current) {
    const top = current.getBoundingClientRect().top - sheet.getBoundingClientRect().top + sheet.scrollTop;
    sheet.scrollTop = Math.max(0, top - sheet.clientHeight / 2 + current.clientHeight / 2);
  }
}

function nameCell(row) {
  const td = document.createElement("td");
  const url = /^\d+$/.test(row.id || "")
    ? `https://loglig.com:2053/Players/Details/${row.id}`
    : "";
  if (!url) {
    td.textContent = row.name;
    return td;
  }
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = row.name;
  td.append(link);
  return td;
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  return td;
}

function compareSwimRows(left, right) {
  const delta = toMilliseconds(left.time) - toMilliseconds(right.time);
  if (delta) return delta;
  const byName = String(left.name || "").localeCompare(String(right.name || ""), "he");
  if (byName) return byName;
  return String(left.id || "").localeCompare(String(right.id || ""), "he");
}

function toMilliseconds(value) {
  const parsed = parseTime(value);
  return parsed ? parsed.milliseconds : Number.POSITIVE_INFINITY;
}

function parseTime(raw) {
  const text = String(raw).trim().replace(",", ".");
  const clock = text.match(/^(\d+):(\d{1,2})(?:\.(\d{1,3}))?$/);
  const secondsOnly = text.match(/^(\d{1,2})(?:\.(\d{1,3}))?$/);
  const match = clock || secondsOnly;
  if (!match) return null;

  const minutes = clock ? Number(match[1]) : 0;
  const seconds = clock ? Number(match[2]) : Number(match[1]);
  const fraction = match[clock ? 3 : 2] || "";
  if (seconds >= 60 || fraction.length > 3) return null;

  const millis = Number(fraction.padEnd(3, "0") || "0");
  return { milliseconds: minutes * 60000 + seconds * 1000 + millis };
}
