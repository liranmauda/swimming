const data = window.SWIM_DATA;
const strokeOrder = ["חזה", "חופשי", "גב", "פרפר", "מעורב אישי"];
const distancesByStroke = {
  "חזה": ["50", "100", "200"],
  "חופשי": ["50", "100", "200", "400", "800", "1500", "1600", "3000"],
  "גב": ["50", "100", "200"],
  "פרפר": ["50", "100", "200"],
  "מעורב אישי": ["100", "200", "400"],
  "הכל": ["50", "100", "200", "400", "800", "1500", "1600", "3000"],
};

const nameInput = document.querySelector("#name");
const strokeInput = document.querySelector("#stroke");
const distanceInput = document.querySelector("#distance");
const timeInputs = [
  document.querySelector("#time-minutes"),
  document.querySelector("#time-seconds"),
  document.querySelector("#time-millis"),
];
const dateInputs = [
  document.querySelector("#date-day"),
  document.querySelector("#date-month"),
  document.querySelector("#date-year"),
];
const form = document.querySelector("#lookup");
const result = document.querySelector("#result");
const formNote = document.querySelector("#form-note");
const footnote = document.querySelector("#footnote");
const nameList = document.querySelector("#name-list");

const byName = new Map(data.swimmers.map((swimmer) => [normalize(swimmer.name), swimmer]));

for (const swimmer of data.swimmers) {
  const option = document.createElement("option");
  option.value = swimmer.name;
  nameList.append(option);
}

setFootnote(null);

strokeInput.addEventListener("change", () => {
  fillDistances();
  syncTimeField();
});

distanceInput.addEventListener("change", syncTimeField);

bindDigitInputs(timeInputs);
bindDigitInputs(dateInputs);

document.querySelector("#clear").addEventListener("click", async () => {
  const button = document.querySelector("#clear");
  button.disabled = true;
  resetForm();
  formNote.textContent = "מנקה את המטמון…";
  try {
    await refreshCachedAssets();
    location.replace(location.pathname);
  } catch (error) {
    formNote.textContent = "הטופס נוקה. המטמון לא התרענן.";
    button.disabled = false;
    nameInput.focus();
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const params = new URLSearchParams({
    name: nameInput.value.trim(),
    stroke: strokeInput.value,
    distance: distanceInput.value,
  });
  const entered = enteredTime();
  const dated = enteredDate();
  if (!entered.ok || !dated.ok) {
    result.replaceChildren();
    setFootnote(null);
    formNote.textContent = !entered.ok ? entered.message : dated.message;
    return;
  }
  if (entered.value) {
    params.set("time", entered.value);
    writeTimeInputs(entered.value);
  }
  if (dated.value) {
    params.set("date", dated.value);
    writeDateInputs(dated.value);
  }
  history.replaceState(null, "", `?${params.toString()}`);
  show(nameInput.value, strokeInput.value, distanceInput.value, entered.value, dated.minimum);
});

fillDistances();
readQuery();

function fillDistances() {
  const previous = distanceInput.value;
  const distances = [...(distancesByStroke[strokeInput.value] || []), "הכל"];
  distanceInput.replaceChildren();
  for (const distance of distances) {
    const option = document.createElement("option");
    option.value = distance;
    option.textContent = distance;
    distanceInput.append(option);
  }
  distanceInput.value = distances.includes(previous) ? previous : "הכל";
}

function readQuery() {
  const params = new URLSearchParams(location.search);
  const name = params.get("name");
  const stroke = params.get("stroke");
  const distance = params.get("distance");
  const time = params.get("time");
  const date = params.get("date");
  if (stroke && distancesByStroke[stroke]) strokeInput.value = stroke;
  fillDistances();
  if (distance && [...distanceInput.options].some((option) => option.value === distance)) {
    distanceInput.value = distance;
  }
  const timeOk = !time || writeTimeInputs(time);
  const dateOk = !date || writeDateInputs(date);
  syncTimeField();
  if (!timeOk) formNote.textContent = "אפשר להזין רק ספרות.";
  else if (!dateOk) formNote.textContent = "התאריך צריך להיות בפורמט DD/MM/YYYY.";
  if (name) {
    nameInput.value = name;
    const entered = enteredTime();
    const dated = enteredDate();
    if (!timeOk || !entered.ok) {
      formNote.textContent = entered.message || "אפשר להזין רק ספרות.";
    } else if (!dateOk || !dated.ok) {
      formNote.textContent = dated.message || "התאריך צריך להיות בפורמט DD/MM/YYYY.";
    } else {
      show(name, strokeInput.value, distanceInput.value, entered.value, dated.minimum);
    }
  }
}

function syncTimeField() {
  const blocked = strokeInput.value === "הכל" || distanceInput.value === "הכל";
  for (const input of timeInputs) input.disabled = blocked;
  document.querySelector("#time-field").classList.toggle("is-disabled", blocked);
}

function resetForm() {
  nameInput.value = "";
  clearTimeInputs();
  clearDateInputs();
  strokeInput.value = "הכל";
  fillDistances();
  distanceInput.value = "הכל";
  syncTimeField();
  formNote.textContent = "";
  setFootnote(null);
  result.replaceChildren();
}

function clearTimeInputs() {
  for (const input of timeInputs) input.value = "";
}

function clearDateInputs() {
  for (const input of dateInputs) input.value = "";
}

async function refreshCachedAssets() {
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  }
  const urls = new Set();
  const cleanDocument = new URL(location.pathname, location.origin);
  urls.add(cleanDocument.href);
  if (location.search) urls.add(new URL(location.pathname + location.search, location.origin).href);
  for (const script of document.scripts) {
    if (script.src) urls.add(script.src);
  }
  for (const style of document.querySelectorAll('link[rel="stylesheet"]')) {
    if (style.href) urls.add(style.href);
  }
  await Promise.all([...urls].map(async (url) => {
    const response = await fetch(url, { cache: "reload" });
    if (!response.ok) throw new Error(String(response.status));
  }));
}

function enteredTime() {
  if (timeInputs[0].disabled) return { ok: true, value: "" };
  const parts = timeInputs.map((input) => input.value);
  if (parts.some((part) => !/^\d*$/.test(part))) {
    return { ok: false, message: "אפשר להזין רק ספרות." };
  }
  if (parts.every((part) => part === "")) return { ok: true, value: "" };
  const minutes = Number(parts[0] || "0");
  const seconds = Number(parts[1] || "0");
  const millis = Number((parts[2] || "0").padStart(3, "0"));
  if (seconds >= 60) return { ok: false, message: "השניות צריכות להיות בין 00 ל־59." };
  return {
    ok: true,
    value: `${minutes}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`,
  };
}

function writeTimeInputs(raw) {
  const parsed = parseTime(raw);
  if (!parsed) return false;
  timeInputs[0].value = String(parsed.minutes).padStart(2, "0");
  timeInputs[1].value = String(parsed.seconds).padStart(2, "0");
  timeInputs[2].value = String(parsed.millis).padStart(3, "0");
  return true;
}

function bindDigitInputs(inputs) {
  for (const [index, input] of inputs.entries()) {
    input.addEventListener("input", () => {
      const hadNonDigit = /\D/.test(input.value);
      const cleaned = input.value.replace(/\D/g, "").slice(0, Number(input.maxLength));
      if (input.value !== cleaned) input.value = cleaned;
      if (hadNonDigit) {
        formNote.textContent = "אפשר להזין רק ספרות.";
      } else if (formNote.textContent === "אפשר להזין רק ספרות.") {
        formNote.textContent = "";
      }
      const next = inputs[index + 1];
      if (cleaned.length === Number(input.maxLength) && next && !next.disabled) next.focus();
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Backspace" && input.value === "") {
        const previous = inputs[index - 1];
        if (previous && !previous.disabled) previous.focus();
      }
    });
  }
}

function setFootnote(minimum) {
  const asOf = data.asOf ? `הנתונים נכונים ל־${data.asOf}. ` : "";
  const windowText = minimum ? ` מהתאריך ${formatCutoff(minimum)} ואילך` : "";
  footnote.textContent = `${asOf}המקום הוא בין הבנות שיש להן שיא רשום באותו משחה ושהמערכת רשמה${windowText}. יכולים להיות נתונים חסרים.`;
}

function formatCutoff(minimum) {
  const day = String(minimum.day || 1).padStart(2, "0");
  const month = String(minimum.month || 1).padStart(2, "0");
  return `${day}/${month}/${minimum.year}`;
}

function enteredDate() {
  const [dayText, monthText, yearText] = dateInputs.map((input) => input.value);
  if ([dayText, monthText, yearText].some((part) => !/^\d*$/.test(part))) {
    return { ok: false, message: "אפשר להזין רק ספרות." };
  }
  if (dayText === "" && monthText === "" && yearText === "") {
    return { ok: true, value: "", minimum: null };
  }
  if (dayText !== "" && (monthText === "" || yearText === "")) {
    return { ok: false, message: "אם מוזן יום, צריך להזין גם חודש ושנה." };
  }
  if (monthText !== "" && yearText === "") {
    return { ok: false, message: "אם מוזן חודש, צריך להזין גם שנה." };
  }
  if (!/^\d{4}$/.test(yearText)) {
    return { ok: false, message: "השנה צריכה להיות בת ארבע ספרות." };
  }
  const year = Number(yearText);
  const month = monthText === "" ? null : Number(monthText);
  const day = dayText === "" ? null : Number(dayText);
  if (month !== null && (month < 1 || month > 12)) {
    return { ok: false, message: "החודש צריך להיות בין 01 ל־12." };
  }
  if (day !== null && !isRealDate(year, month, day)) {
    return { ok: false, message: "היום לא קיים בחודש הזה." };
  }
  let value = String(year);
  if (month !== null) value = `${String(month).padStart(2, "0")}/${value}`;
  if (day !== null) value = `${String(day).padStart(2, "0")}/${value}`;
  return { ok: true, value, minimum: { year, month, day } };
}

function writeDateInputs(raw) {
  const parsed = parseSince(raw);
  if (!parsed) return false;
  dateInputs[0].value = parsed.day ? String(parsed.day).padStart(2, "0") : "";
  dateInputs[1].value = parsed.month ? String(parsed.month).padStart(2, "0") : "";
  dateInputs[2].value = String(parsed.year);
  return true;
}

function parseSince(raw) {
  const text = String(raw).trim();
  const full = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const monthYear = text.match(/^(\d{1,2})\/(\d{4})$/);
  const yearOnly = text.match(/^(\d{4})$/);
  if (full) {
    const day = Number(full[1]);
    const month = Number(full[2]);
    const year = Number(full[3]);
    if (!isRealDate(year, month, day)) return null;
    return { day, month, year };
  }
  if (monthYear) {
    const month = Number(monthYear[1]);
    const year = Number(monthYear[2]);
    if (month < 1 || month > 12) return null;
    return { day: null, month, year };
  }
  if (yearOnly) return { day: null, month: null, year: Number(yearOnly[1]) };
  return null;
}

function isRealDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function datedRows(rows, minimum) {
  if (!minimum) return rows;
  return rows.filter((row) => recordOnOrAfter(row.date, minimum));
}

function recordOnOrAfter(value, minimum) {
  const match = String(value).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return false;
  const recordKey = Number(match[3]) * 10000 + Number(match[2]) * 100 + Number(match[1]);
  const minKey = minimum.year * 10000 + (minimum.month || 1) * 100 + (minimum.day || 1);
  return recordKey >= minKey;
}

function show(rawName, stroke, distance, rawTime = "", minimum = null) {
  formNote.textContent = "";
  setFootnote(minimum);
  const eventNames = matchingEvents(stroke, distance);
  if (!eventNames.length) {
    result.replaceChildren();
    formNote.textContent = "השילוב הזה של סגנון ומרחק לא מופיע בקבצים.";
    return;
  }

  const manual = rawTime.trim() ? parseTime(rawTime) : null;
  if (rawTime.trim() && !manual) {
    result.replaceChildren();
    formNote.textContent = "אפשר להזין רק ספרות.";
    return;
  }

  const swimmer = byName.get(normalize(rawName));
  if (!swimmer) {
    renderMissing(rawName);
    return;
  }
  nameInput.value = swimmer.name;
  render(swimmer, eventNames, manual, stroke !== "הכל" && distance !== "הכל", minimum);
}

function splitEvent(eventName) {
  const meters = eventName.match(/^(\d+)\s+מטר\s+(.+)$/);
  if (meters) return { distance: meters[1], stroke: meters[2] };
  const [distance, ...strokeParts] = eventName.split(" ");
  return { distance, stroke: strokeParts.join(" ") };
}

function matchingEvents(stroke, distance) {
  const events = data.events.filter((eventName) => {
    const parts = splitEvent(eventName);
    const strokeMatches = stroke === "הכל" || stroke === parts.stroke;
    const distanceMatches = distance === "הכל" || distance === parts.distance;
    return strokeMatches && distanceMatches;
  });
  if (stroke !== "הכל") return events;
  return events.sort((leftName, rightName) => {
    const left = splitEvent(leftName);
    const right = splitEvent(rightName);
    const byStroke = strokeOrder.indexOf(left.stroke) - strokeOrder.indexOf(right.stroke);
    if (byStroke) return byStroke;
    return distancesByStroke["הכל"].indexOf(left.distance) - distancesByStroke["הכל"].indexOf(right.distance);
  });
}

function render(swimmer, eventNames, manual, specific, minimum) {
  const wrap = document.createElement("div");
  const who = document.createElement("div");
  who.className = "who";
  const identity = document.createElement("div");
  const heading = document.createElement("h2");
  const url = logligUrl(swimmer);
  if (url) {
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = swimmer.name;
    heading.append(link);
  } else {
    heading.textContent = swimmer.name;
  }
  const meta = document.createElement("p");
  meta.textContent = `${swimmer.club} · ילידת ${swimmer.year}`;
  identity.append(heading, meta);
  if (swimmer.updated) {
    const updated = document.createElement("p");
    updated.textContent = `עדכון אחרון: ${swimmer.updated}`;
    identity.append(updated);
  }
  who.append(identity);
  const shownEvents = [];
  for (const eventName of eventNames) {
    const cards = [25, 50]
      .map((pool) => poolCard(swimmer, eventName, pool, manual, specific, minimum))
      .filter(Boolean);
    if (!cards.length) continue;
    shownEvents.push({ eventName, cards });
  }

  if (!shownEvents.length) {
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = minimum
      ? "אין לה שיא מהתאריך הזה במשחים האלו"
      : "אין שיא רשום במשחים האלו";
    wrap.append(who, note);
    result.replaceChildren(wrap);
    return;
  }

  if (shownEvents.length === 1) {
    const eventLabel = document.createElement("p");
    eventLabel.className = "event-name";
    eventLabel.textContent = shownEvents[0].eventName;
    who.append(eventLabel);
  }
  wrap.append(who);

  for (const { eventName, cards } of shownEvents) {
    wrap.append(eventSection(cards, shownEvents.length > 1 ? eventName : ""));
  }
  result.replaceChildren(wrap);
}

function eventSection(cards, title) {
  const block = document.createElement("section");
  block.className = "event-block";
  if (title) {
    const heading = document.createElement("h3");
    heading.textContent = title;
    block.append(heading);
  }
  const pools = document.createElement("div");
  pools.className = "pools";
  for (const card of cards) pools.append(card);
  block.append(pools);
  return block;
}

function poolCard(swimmer, eventName, pool, manual, specific, minimum) {
  const card = document.createElement("article");
  card.className = "card";
  const rows = data.tables[`${swimmer.year}|${pool}|${eventName}`] || [];
  const qualifying = datedRows(rows, minimum);
  const hit = qualifying.find((row) => row.id === swimmer.id);

  const poolLabel = document.createElement("h3");
  poolLabel.className = "pool";
  const poolLink = document.createElement("a");
  poolLink.href = tableUrl(swimmer, eventName, pool);
  poolLink.textContent = `בריכת ${pool} מטר`;
  poolLabel.append(poolLink);
  card.append(poolLabel);

  if (manual) {
    const others = qualifying.filter((row) => row.id !== swimmer.id);
    const faster = others.filter((row) => toMilliseconds(row.time) < manual.milliseconds).length;
    appendResult(card, faster + 1, others.length + 1, swimmer.year, manual.display, "זמן שהוזן");
    return card;
  }

  if (!hit) {
    if (!specific) return null;
    const note = document.createElement("p");
    note.className = "meta";
    const recorded = rows.some((row) => row.id === swimmer.id);
    note.textContent = minimum && recorded
      ? "השיא שלה קודם לתאריך הזה."
      : "אין לה שיא רשום במשחה הזה.";
    card.append(note);
    return card;
  }

  const rank = minimum ? qualifying.findIndex((row) => row.id === swimmer.id) + 1 : hit.rank;
  const total = minimum ? qualifying.length : rows.length;
  appendResult(card, rank, total, swimmer.year, hit.time, `${hit.date} · ${hit.meet}`);
  return card;
}

function appendResult(card, rank, total, year, timeText, whenText) {
  const place = document.createElement("p");
  place.className = "place";
  place.append(`${rank} מתוך ${total} `);
  const cohort = document.createElement("span");
  cohort.className = "cohort";
  cohort.textContent = `ילידות ${year}`;
  place.append(cohort);
  const time = document.createElement("p");
  time.className = "time";
  time.textContent = timeText;
  const when = document.createElement("p");
  when.className = "when";
  when.textContent = whenText;
  card.append(place, time, when);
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
  const milliseconds = minutes * 60000 + seconds * 1000 + millis;
  const display = `${minutes}:${String(seconds).padStart(2, "0")}.${String(millis).padStart(3, "0")}`;
  return { milliseconds, display, minutes, seconds, millis };
}

function toMilliseconds(value) {
  const parsed = parseTime(value);
  return parsed ? parsed.milliseconds : Number.POSITIVE_INFINITY;
}

function renderMissing(rawName) {
  const query = normalize(rawName);
  const suggestions = data.swimmers
    .filter((swimmer) => normalize(swimmer.name).includes(query) && query.length > 1)
    .slice(0, 8);

  const box = document.createElement("div");
  box.className = "empty";
  const message = document.createElement("p");
  message.textContent = "השם לא נמצא ברשימות.";
  box.append(message);

  if (suggestions.length) {
    const list = document.createElement("div");
    list.className = "suggestions";
    for (const swimmer of suggestions) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = swimmer.name;
      button.addEventListener("click", () => {
        nameInput.value = swimmer.name;
        form.requestSubmit();
      });
      list.append(button);
    }
    box.append(list);
  }
  result.replaceChildren(box);
}

function logligUrl(swimmer) {
  if (!/^\d+$/.test(swimmer.id || "")) return "";
  return `https://loglig.com:2053/Players/Details/${swimmer.id}`;
}

function tableUrl(swimmer, eventName, pool) {
  const params = new URLSearchParams({
    year: String(swimmer.year),
    pool: String(pool),
    event: eventName,
  });
  if (/^\d+$/.test(swimmer.id || "")) params.set("id", swimmer.id);
  if (location.search.startsWith("?") && !location.search.includes("://")) {
    params.set("from", location.search);
  }
  return `list.html?${params.toString()}`;
}

function normalize(value) {
  return value
    .replace(/['’`׳]/g, "׳")
    .replace(/\s+/g, " ")
    .trim();
}
