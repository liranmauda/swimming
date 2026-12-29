const data = window.SWIM_DATA;
const params = new URLSearchParams(location.search);
const year = params.get("year") || "";
const pool = params.get("pool") || "";
const eventName = params.get("event") || "";
const swimmerId = params.get("id") || "";
const season = /^\d{4}-\d{4}$/.test(params.get("season") || "") ? params.get("season") : "";
const through = params.get("through") === "1";
const nationalsOnly = params.get("nationals") === "1";
const meetMonth = /^\d{4}-\d{2}$/.test(params.get("meetMonth") || "") ? params.get("meetMonth") : "";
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
const ageYears = [...new Set((params.get("years") || "").split(","))]
  .map((value) => Number(value.trim()))
  .filter((value) => value === 2013 || value === 2014 || value === 2015)
  .sort((left, right) => left - right);
const subject = (data.swimmers || []).find((item) => item.id === swimmerId);
const allowedAgeYears = subject ? ageYears.filter((value) => value <= subject.year) : ageYears;
const peerYear = [2013, 2014, 2015].includes(Number(params.get("peer"))) ? Number(params.get("peer")) : 0;

if (!knownEvent || !knownPool || !knownYear) {
  title.textContent = "המשחה לא נמצא";
  lede.textContent = "אין טבלת שיאים לבקשה הזו.";
} else if (params.has("years") && season) {
  const rows = allowedAgeYears.length
    ? ageSeasonRows(allowedAgeYears, season, pool, eventName, swimmerId, rankedTime, recordDate, through)
    : [];
  const label = joinYears(allowedAgeYears);
  const seasonText = through ? `עד עונת ${season}, כולל העונות שלפניה` : `עונת ${season}`;
  document.title = `${eventName}, בריכת ${pool} מטר, ילידות ${label}, ${through ? `עד עונת ${season}` : `עונת ${season}`}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר, ילידות ${label}, ${seasonText}. ${rows.length} בנות עם תוצאה, מהמהירה לאיטית.`
    : allowedAgeYears.length
      ? `בריכת ${pool} מטר, ילידות ${label}, ${seasonText}. אין תוצאה שמורה.`
      : "אין שנתון מבוגר יותר להשוואה.";
  if (rows.length) renderTable(rows, swimmerId, false, true);
} else if (params.has("years")) {
  const rows = allowedAgeYears.length
    ? ageRows(allowedAgeYears, pool, eventName, swimmerId, rankedTime, recordDate)
    : [];
  const label = joinYears(allowedAgeYears);
  document.title = `${eventName}, בריכת ${pool} מטר, ילידות ${label}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר, ילידות ${label}. ${rows.length} בנות עם שיא רשום, מהמהירה לאיטית.`
    : allowedAgeYears.length
      ? `בריכת ${pool} מטר, ילידות ${label}. אין שיא רשום.`
      : "אין שנתון מבוגר יותר להשוואה.";
  if (rows.length) renderTable(rows, swimmerId, false, true);
} else if (peerYear && season) {
  const allowed = !subject || peerYear !== subject.year;
  const rows = allowed
    ? peerRows(peerYear, season, pool, eventName, swimmerId, rankedTime, recordDate)
    : [];
  document.title = `${eventName}, בריכת ${pool} מטר, ילידות ${peerYear}, עונת ${season}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר, ילידות ${peerYear}, עונת ${season}. ${rows.length} בנות עם שיא עונה שמור, מהמהירה לאיטית.`
    : allowed
      ? "אין נתונים."
      : "שנתון זהה לא נכלל בהשוואה.";
  if (rows.length) renderTable(rows, swimmerId, false, true);
} else if (season) {
  const rows = seasonRows(year, season, pool, eventName, swimmerId, rankedTime, recordDate, through);
  const seasonText = through ? `עד עונת ${season}, כולל העונות שלפניה` : `עונת ${season}`;
  document.title = `${eventName}, בריכת ${pool} מטר, ${through ? `עד עונת ${season}` : `עונת ${season}`}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר, ילידות ${year}, ${seasonText}. ${rows.length} בנות עם תוצאה, מהמהירה לאיטית.`
    : `בריכת ${pool} מטר, ילידות ${year}, ${seasonText}. אין תוצאה שמורה.`;
  if (rows.length) renderTable(rows, swimmerId, true);
} else {
  const rows = tableRows(year, pool, eventName);
  document.title = `${eventName}, בריכת ${pool} מטר, ילידות ${year}`;
  title.textContent = eventName;
  const kind = nationalsOnly ? "תוצאה" : "שיא רשום";
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר, ילידות ${year}. ${rows.length} בנות עם ${kind}, מהמהירה לאיטית.`
    : `בריכת ${pool} מטר, ילידות ${year}. אין ${kind}.`;
  if (rows.length) renderTable(rows, swimmerId, false);
}

if (nationalsOnly && knownEvent && knownPool && knownYear && lede.textContent) {
  const when = monthPhrase(meetMonth);
  const winterKey = `${peerYear}|${season}|${pool}|${eventName}`;
  const winterList = peerYear && season && !meetMonth
    && !((data.nationalSeasons || {})[winterKey] || []).length
    && ((data.winterSeasons || {})[winterKey] || []).length;
  lede.textContent += winterList
    ? " אליפות חורף 10-11 מאותה עונה, באותו אורך בריכה, בלי מוקדמות."
    : when
      ? ` רק אליפות ישראל ב${when}, באותו אורך בריכה, בלי מוקדמות.`
      : " רק אליפות ישראל באותו אורך בריכה, בלי מוקדמות.";
}

function monthPhrase(key) {
  const names = ["", "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  const match = /^(\d{4})-(\d{2})$/.exec(key || "");
  if (!match) return "";
  const name = names[Number(match[2])] || "";
  return name ? `${name} ${match[1]}` : "";
}

function monthRows(year, pool, eventName) {
  if (!meetMonth) return [];
  return (data.nationalMonths || {})[`${year}|${meetMonth}|${pool}|${eventName}`] || [];
}

function tableRows(year, pool, eventName) {
  if (nationalsOnly && meetMonth) return monthRows(year, pool, eventName);
  const source = nationalsOnly ? (data.nationals || {}) : data.tables;
  return source[`${year}|${pool}|${eventName}`] || [];
}

function seasonStore() {
  return nationalsOnly ? (data.nationalSeasons || {}) : (data.seasons || {});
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
  for (const row of tableRows(year, pool, eventName)) records.set(row.id, row);
  return records;
}

function bestInSeasonWindow(year, season, pool, eventName, through) {
  if (nationalsOnly && meetMonth) return monthRows(year, pool, eventName).map((row) => ({ ...row }));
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
    for (const [key, swims] of Object.entries(seasonStore())) {
      const parts = key.split("|");
      if (parts.length < 4) continue;
      const [keyYear, label, keyPool, ...eventParts] = parts;
      if (keyYear !== String(year) || keyPool !== String(pool) || eventParts.join("|") !== eventName) continue;
      const start = seasonStart(label);
      if (!Number.isFinite(start) || start > limit) continue;
      for (const row of swims) consider(row);
    }
  } else {
    for (const row of seasonStore()[`${year}|${season}|${pool}|${eventName}`] || []) consider(row);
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

function ageRows(years, pool, eventName, swimmerId, rankedTime, recordDate) {
  const rows = [];
  for (const year of years) {
    for (const row of tableRows(year, pool, eventName)) {
      rows.push({ ...row, year: String(year) });
    }
  }
  if (swimmerId && rankedTime) {
    let existing = rows.find((row) => row.id === swimmerId);
    if (!existing) {
      const swimmer = (data.swimmers || []).find((item) => item.id === swimmerId);
      const own = swimmer
        ? tableRows(swimmer.year, pool, eventName).find((row) => row.id === swimmerId)
        : null;
      const sameTime = own && toMilliseconds(own.time) === toMilliseconds(rankedTime);
      rows.push({
        id: swimmerId,
        name: own ? own.name : swimmer ? swimmer.name : "",
        club: own ? own.club : swimmer ? swimmer.club : "",
        time: rankedTime,
        date: sameTime ? own.date : recordDate || "",
        meet: sameTime ? own.meet : "",
        year: swimmer ? String(swimmer.year) : "",
      });
    } else if (toMilliseconds(existing.time) !== toMilliseconds(rankedTime)) {
      existing.time = rankedTime;
      existing.date = recordDate || "";
      existing.meet = "";
    }
  }
  rows.sort(compareSwimRows);
  rows.forEach((row, index) => {
    row.rank = index + 1;
  });
  return rows;
}

function ageSeasonRows(years, season, pool, eventName, swimmerId, rankedTime, recordDate, through) {
  const rows = [];
  for (const year of years) {
    for (const row of bestInSeasonWindow(year, season, pool, eventName, through)) {
      rows.push({ ...row, meet: row.meet || "", year: String(year) });
    }
  }
  if (swimmerId && rankedTime) {
    let existing = rows.find((row) => row.id === swimmerId);
    if (!existing) {
      const swimmer = (data.swimmers || []).find((item) => item.id === swimmerId);
      rows.push({
        id: swimmerId,
        name: swimmer ? swimmer.name : "",
        club: swimmer ? swimmer.club : "",
        time: rankedTime,
        date: recordDate || "",
        meet: "",
        year: swimmer ? String(swimmer.year) : "",
      });
    } else if (toMilliseconds(existing.time) !== toMilliseconds(rankedTime)) {
      existing.time = rankedTime;
      existing.date = recordDate || "";
      existing.meet = "";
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

function peerRows(peerYear, season, pool, eventName, swimmerId, rankedTime, recordDate) {
  const key = `${peerYear}|${season}|${pool}|${eventName}`;
  const nationalSeason = (data.nationalSeasons || {})[key] || [];
  const winterSeason = (data.winterSeasons || {})[key] || [];
  const source = nationalsOnly && meetMonth
    ? monthRows(peerYear, pool, eventName)
    : nationalsOnly
      ? (nationalSeason.length ? nationalSeason : winterSeason)
      : (seasonStore()[key] || []);
  if (!source.length) return [];
  const rows = source.map((row) => ({
    ...row,
    meet: row.meet || "",
    year: String(peerYear),
  }));
  if (swimmerId && rankedTime) {
    let existing = rows.find((row) => row.id === swimmerId);
    if (!existing) {
      const swimmer = (data.swimmers || []).find((item) => item.id === swimmerId);
      const own = swimmer
        ? tableRows(swimmer.year, pool, eventName).find((row) => row.id === swimmerId)
        : null;
      const sameTime = own && toMilliseconds(own.time) === toMilliseconds(rankedTime);
      rows.push({
        id: swimmerId,
        name: own ? own.name : swimmer ? swimmer.name : "",
        club: own ? own.club : swimmer ? swimmer.club : "",
        time: rankedTime,
        date: sameTime ? own.date : recordDate || "",
        meet: sameTime ? own.meet : "",
        year: swimmer ? String(swimmer.year) : "",
      });
    } else if (toMilliseconds(existing.time) !== toMilliseconds(rankedTime)) {
      existing.time = rankedTime;
      existing.date = recordDate || "";
      existing.meet = "";
    }
  }
  rows.sort(compareSwimRows);
  rows.forEach((row, index) => {
    row.rank = index + 1;
  });
  return rows;
}

function joinYears(years) {
  const labels = years.map(String);
  if (labels.length <= 1) return labels[0] || "";
  return `${labels.slice(0, -1).join(", ")} ו־${labels[labels.length - 1]}`;
}

function renderTable(rows, currentId, seasonMode, showYear = false) {
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  const table = document.createElement("table");
  table.className = "records";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  const labels = seasonMode
    ? ["#", "שם", "אגודה", "תוצאה", "תאריך"]
    : showYear
      ? ["#", "שם", "שנתון", "אגודה", "שיא", "תאריך", "תחרות"]
      : ["#", "שם", "אגודה", "שיא", "תאריך", "תחרות"];
  for (const label of labels) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    if (label === "#" || label === "שיא" || label === "תוצאה" || label === "תאריך" || label === "שנתון") cell.className = "num";
    headRow.append(cell);
  }
  head.append(headRow);

  const body = document.createElement("tbody");
  for (const row of rows) {
    const tr = document.createElement("tr");
    if (currentId && row.id === currentId) tr.className = "is-current";
    const cells = [cell(String(row.rank), "num", "#"), nameCell(row)];
    if (showYear) cells.push(cell(String(row.year || ""), "num", "שנתון"));
    cells.push(cell(row.club, "", "אגודה"), cell(row.time, "num", seasonMode ? "תוצאה" : "שיא"), cell(row.date, "num", "תאריך"));
    if (!seasonMode) cells.push(cell(row.meet, "", "תחרות"));
    tr.append(...cells);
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
  td.dataset.label = "שם";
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

function cell(text, className, label) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) td.className = className;
  if (label) td.dataset.label = label;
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
