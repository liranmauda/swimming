const data = window.SWIM_DATA;
const distancesByStroke = {
  "חזה": ["100", "200"],
  "חופשי": ["200", "400"],
  "פרפר": ["100", "200"],
  "מעורב אישי": ["100", "200", "400"],
  "הכל": ["100", "200", "400"],
};

const nameInput = document.querySelector("#name");
const strokeInput = document.querySelector("#stroke");
const distanceInput = document.querySelector("#distance");
const timeInput = document.querySelector("#time");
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

document.querySelector("#clear").addEventListener("click", () => {
  nameInput.value = "";
  timeInput.value = "";
  strokeInput.value = "הכל";
  fillDistances();
  distanceInput.value = "הכל";
  syncTimeField();
  formNote.textContent = "";
  result.replaceChildren();
  history.replaceState(null, "", location.pathname);
  nameInput.focus();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const params = new URLSearchParams({
    name: nameInput.value.trim(),
    stroke: strokeInput.value,
    distance: distanceInput.value,
  });
  const enteredTime = activeTime();
  if (enteredTime) params.set("time", enteredTime);
  history.replaceState(null, "", `?${params.toString()}`);
  show(nameInput.value, strokeInput.value, distanceInput.value, enteredTime);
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
  if (time) timeInput.value = time;
  syncTimeField();
  if (name) {
    nameInput.value = name;
    show(name, strokeInput.value, distanceInput.value, activeTime());
  }
}

function syncTimeField() {
  const blocked = strokeInput.value === "הכל" || distanceInput.value === "הכל";
  timeInput.disabled = blocked;
  document.querySelector("#time-field").classList.toggle("is-disabled", blocked);
}

function activeTime() {
  return timeInput.disabled ? "" : timeInput.value.trim();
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
    formNote.textContent = "הזמן צריך להיות בפורמט 1:23.45";
    return;
  }

  const swimmer = byName.get(normalize(rawName));
  if (!swimmer) {
    renderMissing(rawName);
    return;
  }
  nameInput.value = swimmer.name;
  render(swimmer, eventNames, manual);
}

function matchingEvents(stroke, distance) {
  return data.events.filter((eventName) => {
    const [eventDistance, ...strokeParts] = eventName.split(" ");
    const eventStroke = strokeParts.join(" ");
    const strokeMatches = stroke === "הכל" || stroke === eventStroke;
    const distanceMatches = distance === "הכל" || distance === eventDistance;
    return strokeMatches && distanceMatches;
  });
}

function render(swimmer, eventNames, manual) {
  const wrap = document.createElement("div");
  const who = document.createElement("div");
  who.className = "who";
  who.innerHTML = `<div><h2></h2><p></p></div>`;
  who.querySelector("h2").textContent = swimmer.name;
  who.querySelector("p").textContent = `${swimmer.club} · ילידת ${swimmer.year}`;
  if (eventNames.length === 1) {
    const eventLabel = document.createElement("p");
    eventLabel.className = "event-name";
    eventLabel.textContent = eventNames[0];
    who.append(eventLabel);
  }
  wrap.append(who);

  for (const eventName of eventNames) {
    const block = document.createElement("section");
    block.className = "event-block";
    if (eventNames.length > 1) {
      const title = document.createElement("h3");
      title.textContent = eventName;
      block.append(title);
    }
    const pools = document.createElement("div");
    pools.className = "pools";
    for (const pool of [25, 50]) {
      pools.append(poolCard(swimmer, eventName, pool, manual));
    }
    block.append(pools);
    wrap.append(block);
  }
  result.replaceChildren(wrap);
}

function poolCard(swimmer, eventName, pool, manual) {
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
    const faster = others.filter((row) => toHundredths(row.time) < manual.hundredths).length;
    appendResult(card, `${faster + 1} מתוך ${others.length + 1}`, manual.display, "זמן שהוזן");
    return card;
  }

  if (!hit) {
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = rows.length === 0
      ? "אין שיא רשום במשחה הזה."
      : "אין לה שיא רשום במשחה הזה.";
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
  const text = raw.trim().replace(",", ".");
  const clock = text.match(/^(\d+):(\d{1,2})(?:\.(\d{1,2}))?$/);
  const secondsOnly = text.match(/^(\d{1,2})(?:\.(\d{1,2}))?$/);
  const match = clock || secondsOnly;
  if (!match) return null;

  const minutes = clock ? Number(match[1]) : 0;
  const seconds = clock ? Number(match[2]) : Number(match[1]);
  const fraction = (match[clock ? 3 : 2] || "").padEnd(2, "0");
  if (seconds >= 60 || fraction.length > 2) return null;

  const hundredths = minutes * 6000 + seconds * 100 + Number(fraction || 0);
  const display = `${minutes}:${String(seconds).padStart(2, "0")}.${fraction.padEnd(2, "0")}`;
  return { hundredths, display };
}

function toHundredths(value) {
  const parsed = parseTime(value);
  return parsed ? parsed.hundredths : Number.POSITIVE_INFINITY;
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

function normalize(value) {
  return value
    .replace(/['’`׳]/g, "׳")
    .replace(/\s+/g, " ")
    .trim();
}
