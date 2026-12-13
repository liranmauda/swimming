const data = window.SWIM_DATA;
const params = new URLSearchParams(location.search);
const year = params.get("year") || "";
const pool = params.get("pool") || "";
const eventName = params.get("event") || "";
const swimmerId = params.get("id") || "";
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
} else {
  const rows = data.tables[`${year}|${pool}|${eventName}`] || [];
  document.title = `${eventName} · בריכת ${pool} מטר — ילידות ${year}`;
  title.textContent = eventName;
  lede.textContent = rows.length
    ? `בריכת ${pool} מטר · ילידות ${year}. ${rows.length} בנות עם שיא רשום, מהמהירה לאיטית.`
    : `בריכת ${pool} מטר · ילידות ${year}. אין שיא רשום.`;
  if (rows.length) renderTable(rows, swimmerId);
}

function renderTable(rows, currentId) {
  const sheet = document.createElement("div");
  sheet.className = "sheet";
  const table = document.createElement("table");
  table.className = "records";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  for (const label of ["#", "שם", "אגודה", "שיא", "תאריך", "תחרות"]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    if (label === "#" || label === "שיא" || label === "תאריך") cell.className = "num";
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
      cell(row.meet),
    );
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
