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

footnote.textContent = data.asOf
  ? `הנתונים נכונים ל־${data.asOf}. המקום הוא בין הבנות שיש להן שיא רשום באותו משחה ושהמערכת רשמה. יכולים להיות נתונים חסרים.`
  : "המקום הוא בין הבנות שיש להן שיא רשום באותו משחה ושהמערכת רשמה. יכולים להיות נתונים חסרים.";

strokeInput.addEventListener("change", () => {
  fillDistances();
  syncTimeField();
});

distanceInput.addEventListener("change", syncTimeField);

for (const [index, input] of timeInputs.entries()) {
  input.addEventListener("input", () => {
    const hadNonDigit = /\D/.test(input.value);
    const cleaned = input.value.replace(/\D/g, "").slice(0, Number(input.maxLength));
    if (input.value !== cleaned) input.value = cleaned;
    if (hadNonDigit) {
      formNote.textContent = "אפשר להזין רק ספרות.";
    } else if (formNote.textContent === "אפשר להזין רק ספרות.") {
      formNote.textContent = "";
    }
    const next = timeInputs[index + 1];
    if (cleaned.length === Number(input.maxLength) && next && !next.disabled) next.focus();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && input.value === "") {
      const previous = timeInputs[index - 1];
      if (previous && !previous.disabled) previous.focus();
    }
  });
}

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
  if (!entered.ok) {
    result.replaceChildren();
    formNote.textContent = entered.message;
    return;
  }
  if (entered.value) {
    params.set("time", entered.value);
    writeTimeInputs(entered.value);
  }
  history.replaceState(null, "", `?${params.toString()}`);
  show(nameInput.value, strokeInput.value, distanceInput.value, entered.value);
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
  if (stroke && distancesByStroke[stroke]) strokeInput.value = stroke;
  fillDistances();
  if (distance && [...distanceInput.options].some((option) => option.value === distance)) {
    distanceInput.value = distance;
  }
  const timeOk = !time || writeTimeInputs(time);
  syncTimeField();
  if (!timeOk) formNote.textContent = "אפשר להזין רק ספרות.";
  if (name) {
    nameInput.value = name;
    const entered = enteredTime();
    if (!timeOk || !entered.ok) {
      formNote.textContent = entered.message || "אפשר להזין רק ספרות.";
    } else {
      show(name, strokeInput.value, distanceInput.value, entered.value);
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
  strokeInput.value = "הכל";
  fillDistances();
  distanceInput.value = "הכל";
  syncTimeField();
  formNote.textContent = "";
  result.replaceChildren();
}

function clearTimeInputs() {
  for (const input of timeInputs) input.value = "";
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

function show(rawName, stroke, distance, rawTime = "") {
  formNote.textContent = "";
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
  render(swimmer, eventNames, manual, stroke !== "הכל" && distance !== "הכל");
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

function render(swimmer, eventNames, manual, specific) {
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
      .map((pool) => poolCard(swimmer, eventName, pool, manual, specific))
      .filter(Boolean);
    if (!cards.length) continue;
    shownEvents.push({ eventName, cards });
  }

  if (!shownEvents.length) {
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = "אין שיא רשום במשחים האלו";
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

function poolCard(swimmer, eventName, pool, manual, specific) {
  const card = document.createElement("article");
  card.className = "card";
  const rows = data.tables[`${swimmer.year}|${pool}|${eventName}`] || [];
  const hit = rows.find((row) => row.id === swimmer.id);

  const poolLabel = document.createElement("h3");
  poolLabel.className = "pool";
  poolLabel.textContent = `בריכת ${pool} מטר`;
  card.append(poolLabel);

  if (manual) {
    const others = rows.filter((row) => row.id !== swimmer.id);
    const faster = others.filter((row) => toMilliseconds(row.time) < manual.milliseconds).length;
    appendResult(card, `${faster + 1} מתוך ${others.length + 1}`, manual.display, "זמן שהוזן");
    return card;
  }

  if (!hit) {
    if (!specific) return null;
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = "אין לה שיא רשום במשחה הזה.";
    card.append(note);
    return card;
  }

  appendResult(card, `${hit.rank} מתוך ${rows.length}`, hit.time, `${hit.date} · ${hit.meet}`);
  return card;
}

function appendResult(card, placeText, timeText, whenText) {
  const place = document.createElement("p");
  place.className = "place";
  place.textContent = placeText;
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

function normalize(value) {
  return value
    .replace(/['’`׳]/g, "׳")
    .replace(/\s+/g, " ")
    .trim();
}
