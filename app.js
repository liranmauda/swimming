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

function clearFieldErrors() {
  for (const input of [nameInput, strokeInput, distanceInput, ...timeInputs, ...dateInputs]) {
    input.removeAttribute("aria-invalid");
    const described = (input.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== "form-note")
      .join(" ");
    if (described) input.setAttribute("aria-describedby", described);
    else input.removeAttribute("aria-describedby");
  }
}

function markFields(fields) {
  clearFieldErrors();
  for (const input of fields) {
    input.setAttribute("aria-invalid", "true");
    const ids = new Set((input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
    ids.add("form-note");
    input.setAttribute("aria-describedby", [...ids].join(" "));
  }
}

function setFormNote(text, state = "", options = {}) {
  formNote.classList.toggle("is-error", state === "error");
  formNote.classList.toggle("is-loading", state === "loading");
  if (!text) {
    formNote.replaceChildren();
    formNote.hidden = true;
    formNote.setAttribute("role", "status");
    clearFieldErrors();
    return;
  }
  formNote.hidden = false;
  const fields = options.fields || [];
  if (state === "error") {
    formNote.setAttribute("role", "alert");
    formNote.replaceChildren();
    const target = fields[0];
    if (target) {
      const link = document.createElement("a");
      link.href = `#${target.id}`;
      link.textContent = text;
      formNote.append(link);
    } else {
      formNote.textContent = text;
    }
    if (fields.length) markFields(fields);
    else clearFieldErrors();
    if (options.focus) formNote.focus();
    return;
  }
  formNote.setAttribute("role", "status");
  formNote.textContent = text;
  clearFieldErrors();
}
const footnote = document.querySelector("#footnote");
const nameList = document.querySelector("#name-list");
const nationalsButton = document.querySelector("#nationals-only");
const seasonButton = document.querySelector("#season-pick");
const seasonPanel = document.querySelector("#season-panel");
const seasonOptions = document.querySelector("#season-options");
const seasonEmpty = document.querySelector("#season-empty");
const seasonHint = document.querySelector("#season-hint");
const advancedButton = document.querySelector("#advanced");
const advancedPanel = document.querySelector("#advanced-panel");
const seasonRankInput = document.querySelector("#season-rank");
const seasonThroughInput = document.querySelector("#season-through");
const ageCompareInput = document.querySelector("#age-compare");
const ageYearsPanel = document.querySelector("#age-years");
const ageYearNote = document.querySelector("#age-year-note");
const ageYearInputs = [...document.querySelectorAll("#age-years input")];
const peerCompareInput = document.querySelector("#peer-compare");
const peerYearsPanel = document.querySelector("#peer-years");
const peerYearNote = document.querySelector("#peer-year-note");
const peerYearInputs = [...document.querySelectorAll("#peer-years input")];
const AGE_YEARS = [2015, 2014, 2013];
let selectedSeason = "";
let seasonSwimmerId = "";
let queuedSeason = "";
const dateHint = document.querySelector("#date-hint");
const timeHint = document.querySelector("#time-hint");
const dateHintDefault = dateHint.textContent;
const timeHintDefault = timeHint.textContent;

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

nameInput.addEventListener("input", () => {
  syncAdvancedAccess();
  if (currentSwimmer()) syncAdvancedChoices();
});

nationalsButton.addEventListener("click", () => {
  const on = nationalsButton.getAttribute("aria-pressed") !== "true";
  setNationalsOnly(on);
  if (nameInput.value.trim()) form.requestSubmit();
});

seasonButton.addEventListener("click", () => {
  if (!currentSwimmer()) return;
  const willOpen = seasonPanel.hidden;
  seasonPanel.hidden = !willOpen;
  seasonButton.setAttribute("aria-expanded", String(willOpen));
  if (willOpen) {
    ensureSeasons(currentSwimmer());
    const target = seasonInputs().find((input) => !input.disabled);
    if (target) target.focus();
  }
  syncHints();
  if (nameInput.value.trim()) form.requestSubmit();
});

advancedButton.addEventListener("click", () => {
  if (!currentSwimmer()) return;
  const willOpen = advancedPanel.hidden;
  advancedPanel.hidden = !willOpen;
  advancedButton.setAttribute("aria-expanded", String(willOpen));
  syncAdvancedChoices();
  if (willOpen) {
    const target = [seasonRankInput, seasonThroughInput, ageCompareInput, peerCompareInput].find((input) => !input.disabled);
    if (target) target.focus();
  }
  if (nameInput.value.trim()) form.requestSubmit();
});

seasonRankInput.addEventListener("change", () => {
  syncAdvancedChoices();
  if (nameInput.value.trim()) form.requestSubmit();
});

seasonThroughInput.addEventListener("change", () => {
  syncAdvancedChoices();
  if (nameInput.value.trim()) form.requestSubmit();
});

ageCompareInput.addEventListener("change", () => {
  syncAdvancedChoices();
  if (nameInput.value.trim()) form.requestSubmit();
});

for (const input of ageYearInputs) {
  input.addEventListener("change", () => {
    if (ageCompareInput.checked && nameInput.value.trim()) form.requestSubmit();
  });
}

peerCompareInput.addEventListener("change", () => {
  syncAdvancedChoices();
  if (nameInput.value.trim()) form.requestSubmit();
});

for (const input of peerYearInputs) {
  input.addEventListener("change", () => {
    if (input.checked) {
      for (const other of peerYearInputs) {
        if (other !== input) other.checked = false;
      }
    }
    syncAdvancedChoices();
    if (peerCompareInput.checked && nameInput.value.trim()) form.requestSubmit();
  });
}

document.querySelector("#clear").addEventListener("click", async () => {
  const button = document.querySelector("#clear");
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  resetForm();
  setFormNote("מנקה את המטמון…", "loading");
  try {
    await refreshCachedAssets();
    location.replace(location.pathname);
  } catch (error) {
    setFormNote("הטופס נוקה. המטמון לא התרענן.", "error");
    button.disabled = false;
    button.removeAttribute("aria-busy");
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
    const failure = !entered.ok ? entered : dated;
    result.replaceChildren();
    setFootnote(null);
    setFormNote(failure.message, "error", { focus: true, fields: failure.fields });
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
  syncAdvancedChoices();
  const compare = currentSwimmer() ? compareMode() : "";
  const years = compare === "ages" ? checkedAgeYears() : [];
  const peerYear = compare === "peer" ? checkedPeerYear() : null;
  const season = currentSwimmer() ? activeSeason() : "";
  if (compare) params.set("compare", compare);
  if (years.length) params.set("years", years.join(","));
  if (peerYear) params.set("peer", String(peerYear));
  if (season) params.set("season", season);
  if (nationalsOnly()) params.set("nationals", "1");
  history.replaceState(null, "", `?${params.toString()}`);
  show(nameInput.value, strokeInput.value, distanceInput.value, entered.value, dated.minimum, compare);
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
  const compare = params.get("compare") === "through"
    ? "through"
    : params.get("compare") === "season"
      ? "season"
      : params.get("compare") === "ages"
        ? "ages"
        : params.get("compare") === "peer"
          ? "peer"
          : "";
  const requestedYears = new Set(
    (params.get("years") || "")
      .split(",")
      .map((value) => Number(value))
      .filter((value) => AGE_YEARS.includes(value)),
  );
  const requestedPeer = Number(params.get("peer"));
  const requestedSeason = params.get("season") || params.get("peerSeason") || "";
  seasonRankInput.checked = compare === "season";
  seasonThroughInput.checked = compare === "through";
  ageCompareInput.checked = compare === "ages";
  peerCompareInput.checked = compare === "peer";
  for (const input of ageYearInputs) input.checked = requestedYears.has(Number(input.value));
  for (const input of peerYearInputs) input.checked = Number(input.value) === requestedPeer;
  selectedSeason = /^\d{4}-\d{4}$/.test(requestedSeason) ? requestedSeason : "";
  queuedSeason = selectedSeason;
  setNationalsOnly(params.get("nationals") === "1");
  if (name) nameInput.value = name;
  syncAdvancedAccess();
  if (compare && currentSwimmer()) {
    advancedPanel.hidden = false;
    advancedButton.setAttribute("aria-expanded", "true");
  }
  syncAdvancedChoices();
  if (checkedSeason() && currentSwimmer()) {
    seasonPanel.hidden = false;
    seasonButton.setAttribute("aria-expanded", "true");
  }
  if (stroke && distancesByStroke[stroke]) strokeInput.value = stroke;
  fillDistances();
  if (distance && [...distanceInput.options].some((option) => option.value === distance)) {
    distanceInput.value = distance;
  }
  const timeOk = !time || writeTimeInputs(time);
  const dateOk = !date || writeDateInputs(date);
  syncTimeField();
  if (!timeOk) setFormNote("אפשר להזין רק ספרות.", "error", { fields: timeInputs });
  else if (!dateOk) setFormNote("התאריך צריך יום, חודש ושנה.", "error", { fields: dateInputs });
  if (name) {
    const entered = enteredTime();
    const dated = enteredDate();
    if (!timeOk || !entered.ok) {
      setFormNote(entered.message || "אפשר להזין רק ספרות.", "error", { fields: entered.fields || timeInputs });
    } else if (!dateOk || !dated.ok) {
      setFormNote(dated.message || "התאריך צריך יום, חודש ושנה.", "error", { fields: dated.fields || dateInputs });
    } else {
      show(name, strokeInput.value, distanceInput.value, entered.value, dated.minimum, compare);
    }
  } else if (compare && currentSwimmer()) {
    setFootnote(null, compare, null, compare === "ages" ? checkedAgeYears() : [], compare === "peer" ? checkedPeerYear() : null);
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
  seasonRankInput.checked = false;
  seasonThroughInput.checked = false;
  ageCompareInput.checked = false;
  for (const input of ageYearInputs) input.checked = false;
  peerCompareInput.checked = false;
  for (const input of peerYearInputs) input.checked = false;
  selectedSeason = "";
  queuedSeason = "";
  seasonPanel.hidden = true;
  seasonButton.setAttribute("aria-expanded", "false");
  advancedPanel.hidden = true;
  advancedButton.setAttribute("aria-expanded", "false");
  setNationalsOnly(false);
  syncAdvancedAccess();
  syncAdvancedChoices();
  setFormNote("");
  setFootnote(null, "", null);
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
    return { ok: false, message: "אפשר להזין רק ספרות.", fields: timeInputs.filter((input) => !/^\d*$/.test(input.value)) };
  }
  if (parts.every((part) => part === "")) return { ok: true, value: "" };
  const minutes = Number(parts[0] || "0");
  const seconds = Number(parts[1] || "0");
  const millis = Number((parts[2] || "0").padStart(3, "0"));
  if (seconds >= 60) return { ok: false, message: "השניות צריכות להיות בין 00 ל־59.", fields: [timeInputs[1]] };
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
        setFormNote("אפשר להזין רק ספרות.", "error", { fields: [input] });
      } else if (formNote.textContent === "אפשר להזין רק ספרות.") {
        setFormNote("");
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

function advancedOpen() {
  return !advancedPanel.hidden;
}

function compareMode() {
  if (!advancedOpen()) return "";
  if (peerCompareInput.checked) return "peer";
  if (ageCompareInput.checked) return "ages";
  if (seasonThroughInput.checked) return "through";
  if (seasonRankInput.checked) return "season";
  return "";
}

function currentSwimmer() {
  return byName.get(normalize(nameInput.value.trim())) || null;
}

function currentSwimmerYear() {
  const swimmer = currentSwimmer();
  return swimmer ? swimmer.year : null;
}

function syncAdvancedAccess() {
  const allowed = Boolean(currentSwimmer());
  advancedButton.disabled = !allowed;
  seasonButton.disabled = !allowed;
  if (!allowed) {
    advancedPanel.hidden = true;
    advancedButton.setAttribute("aria-expanded", "false");
    advancedButton.classList.remove("is-on");
    seasonPanel.hidden = true;
    seasonButton.setAttribute("aria-expanded", "false");
    seasonButton.classList.remove("is-on");
  }
  ensureSeasons(allowed ? currentSwimmer() : null);
}

function checkedAgeYears() {
  return ageYearInputs
    .filter((input) => input.checked)
    .map((input) => Number(input.value))
    .sort((left, right) => left - right);
}

function activeAgeYears(swimmerYear) {
  const agesOn = ageCompareInput.checked;
  ageYearsPanel.hidden = !agesOn;
  let blocked = false;
  for (const input of ageYearInputs) {
    const year = Number(input.value);
    const younger = Number.isFinite(swimmerYear) && year > swimmerYear;
    input.disabled = !agesOn || younger;
    if (younger) input.checked = false;
    input.closest(".check").classList.toggle("is-disabled", agesOn && younger);
    if (younger) blocked = true;
  }
  ageYearNote.hidden = !agesOn || !blocked;
  return agesOn ? checkedAgeYears() : [];
}

function checkedPeerYear() {
  const chosen = peerYearInputs.find((input) => input.checked);
  return chosen ? Number(chosen.value) : null;
}

function activePeerYear(swimmerYear) {
  const peerOn = peerCompareInput.checked;
  peerYearsPanel.hidden = !peerOn;
  const known = Number.isFinite(swimmerYear);
  let chosen = null;
  for (const input of peerYearInputs) {
    const same = known && Number(input.value) === swimmerYear;
    if (same) input.checked = false;
    if (peerOn && input.checked && !chosen) chosen = input;
    else if (peerOn && input.checked) input.checked = false;
  }
  let blockedSame = false;
  for (const input of peerYearInputs) {
    const same = known && Number(input.value) === swimmerYear;
    input.disabled = !peerOn || same;
    input.closest(".check").classList.toggle("is-disabled", peerOn && same);
    if (same) blockedSame = true;
  }
  peerYearNote.hidden = !peerOn || !blockedSame;
  peerYearNote.textContent = "שנתון זהה לא ניתן לסימון.";
  return chosen ? Number(chosen.value) : null;
}

function syncPeerQuery(peerYear) {
  const params = new URLSearchParams(location.search);
  if (params.get("compare") !== "peer") return;
  const next = peerYear ? String(peerYear) : "";
  if ((params.get("peer") || "") === next) return;
  if (next) params.set("peer", next);
  else params.delete("peer");
  history.replaceState(null, "", `?${params.toString()}`);
}

function syncSeasonQuery() {
  const params = new URLSearchParams(location.search);
  const season = activeSeason();
  if ((params.get("season") || "") === season && !params.has("peerSeason")) return;
  if (season) params.set("season", season);
  else params.delete("season");
  params.delete("peerSeason");
  const query = params.toString();
  history.replaceState(null, "", query ? `?${query}` : location.pathname);
}

function seasonInputs() {
  return [...seasonOptions.querySelectorAll("input")];
}

function seasonOpen() {
  return !seasonPanel.hidden;
}

function checkedSeason() {
  const chosen = seasonInputs().find((input) => input.checked);
  return chosen ? chosen.value : "";
}

function activeSeason() {
  return seasonOpen() ? checkedSeason() : "";
}

function seasonAge(label, birthYear) {
  const start = seasonStart(label);
  if (!Number.isFinite(start) || !birthYear) return 0;
  return start + 1 - birthYear;
}

function currentSeasonStart(date = new Date()) {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  return month >= 9 ? year : year - 1;
}

function seasonChoices(birthYear) {
  const firstStart = birthYear + 9;
  const lastStart = currentSeasonStart();
  const choices = [];
  for (let start = firstStart; start <= lastStart; start += 1) {
    choices.push({ label: `${start}-${start + 1}`, age: start + 1 - birthYear });
  }
  return choices;
}

function ensureSeasons(swimmer) {
  const id = swimmer ? String(swimmer.id) : "";
  if (!swimmer) {
    if (seasonSwimmerId !== "" || seasonOptions.querySelector("input")) {
      seasonSwimmerId = "";
      renderSeasons(null, "");
    }
    return;
  }
  if (id === seasonSwimmerId) return;
  const selected = queuedSeason || selectedSeason || checkedSeason();
  queuedSeason = "";
  seasonSwimmerId = id;
  renderSeasons(swimmer, selected);
}

function renderSeasons(swimmer, selected) {
  seasonHint.textContent = swimmer
    ? `הגיל בסוגריים הוא הגיל של ${swimmer.name} בעונה הזו. העונה המסומנת חלה על כל ההשוואות.`
    : "הגיל בסוגריים הוא הגיל בעונה הזו. העונה המסומנת חלה על כל ההשוואות.";
  seasonOptions.replaceChildren();
  const legend = document.createElement("legend");
  legend.className = "visually-hidden";
  legend.textContent = "עונה";
  seasonOptions.append(legend);
  if (!swimmer) {
    seasonEmpty.hidden = true;
    selectedSeason = "";
    return;
  }
  const choices = seasonChoices(swimmer.year);
  seasonEmpty.hidden = choices.length > 0;
  const available = new Set(choices.map((choice) => choice.label));
  if (selected && !available.has(selected)) selected = "";
  for (const choice of choices) {
    const label = document.createElement("label");
    label.className = "check";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = choice.label;
    input.checked = choice.label === selected;
    label.append(input, document.createTextNode(` ${choice.label} (גיל ${choice.age})`));
    input.addEventListener("change", () => {
      if (input.checked) {
        for (const other of seasonInputs()) {
          if (other !== input) other.checked = false;
        }
        selectedSeason = input.value;
      } else if (selectedSeason === input.value) {
        selectedSeason = "";
      }
      syncHints();
      if (currentSwimmer()) form.requestSubmit();
    });
    seasonOptions.append(label);
  }
  selectedSeason = selected && available.has(selected) ? selected : checkedSeason();
}

function markedSeasonPhrase(year) {
  const season = activeSeason();
  if (!season) return "";
  const age = seasonAge(season, year);
  return age ? `עונת ${season} (גיל ${age})` : `עונת ${season}`;
}

function syncAgeQuery(years) {
  const params = new URLSearchParams(location.search);
  if (params.get("compare") !== "ages") return;
  const next = years.join(",");
  if ((params.get("years") || "") === next) return;
  if (next) params.set("years", next);
  else params.delete("years");
  history.replaceState(null, "", `?${params.toString()}`);
}

function syncAdvancedChoices() {
  const peerOn = peerCompareInput.checked;
  const agesOn = ageCompareInput.checked;
  const throughOn = seasonThroughInput.checked;
  const seasonOn = seasonRankInput.checked;
  const year = currentSwimmerYear();
  seasonRankInput.disabled = throughOn || agesOn || peerOn;
  seasonThroughInput.disabled = seasonOn || agesOn || peerOn;
  ageCompareInput.disabled = seasonOn || throughOn || peerOn;
  peerCompareInput.disabled = seasonOn || throughOn || agesOn;
  seasonRankInput.closest(".option").classList.toggle("is-disabled", throughOn || agesOn || peerOn);
  seasonThroughInput.closest(".option").classList.toggle("is-disabled", seasonOn || agesOn || peerOn);
  ageCompareInput.closest(".option").classList.toggle("is-disabled", seasonOn || throughOn || peerOn);
  peerCompareInput.closest(".option").classList.toggle("is-disabled", seasonOn || throughOn || agesOn);
  ensureSeasons(currentSwimmer());
  activeAgeYears(year);
  activePeerYear(year);
  syncHints();
}

function syncHints() {
  const compare = compareMode();
  const scope = markedSeasonPhrase(currentSwimmerYear());
  const tail = " יום דורש חודש ושנה, וחודש דורש שנה.";
  dateHint.textContent = compare === "through"
    ? `יוצגו רק שיאים מהתאריך הזה ואילך. המקום מחושב לפי ${scope ? `${scope} ובעונות שלפניה` : "העונה שבה נקבע השיא ובעונות שלפניה"}.${tail}`
    : compare === "season"
      ? `יוצגו רק שיאים מהתאריך הזה ואילך. המקום מחושב לפי ${scope || "העונה שבה נקבע השיא"}.${tail}`
      : compare === "ages"
        ? `יוצגו רק שיאים מהתאריך הזה ואילך, והמקום יחושב מול ${scope ? `התוצאה ב${scope}` : "השיאים הרשומים"} בשנתונים המסומנים.${tail}`
        : compare === "peer"
          ? `יוצגו רק שיאים מהתאריך הזה ואילך. המקום מחושב מול שיא העונה השמור לילידות השנתון המסומן כשהיו באותו גיל${scope ? `, לפי ${scope}` : ""}. אם העונה לא שמורה, אין נתונים.${tail}`
          : scope
            ? `יוצגו רק שיאים מהתאריך הזה ואילך. המקום מחושב לפי ${scope}.${tail}`
            : dateHintDefault;
  timeHint.textContent = compare === "through"
    ? `אם מוזן זמן, המקום מחושב לפיו ${scope ? `ב${scope} ובעונות שלפניה` : "בעונה שבה נקבע השיא ובעונות שלפניה"}, בשתי הבריכות.`
    : compare === "season"
      ? `אם מוזן זמן, המקום מחושב לפיו ${scope ? `ב${scope}` : "בעונה שבה נקבע השיא"}, בשתי הבריכות.`
      : compare === "ages"
        ? `אם מוזן זמן, המקום מחושב לפיו מול ${scope ? `התוצאה ב${scope}` : "השיאים הרשומים"} בשנתונים המסומנים, בשתי הבריכות.`
        : compare === "peer"
          ? `אם מוזן זמן, המקום מחושב לפיו מול שיא העונה השמור לילידות השנתון המסומן כשהיו באותו גיל${scope ? `, לפי ${scope}` : ""}, בשתי הבריכות. אם העונה לא שמורה, אין נתונים.`
          : scope
            ? `אם מוזן זמן, המקום מחושב לפיו ב${scope}, בשתי הבריכות.`
            : timeHintDefault;
  advancedButton.classList.toggle("is-on", advancedOpen() && !advancedButton.disabled);
  seasonButton.classList.toggle("is-on", seasonOpen() && !seasonButton.disabled);
}

function nationalsOnly() {
  return nationalsButton.getAttribute("aria-pressed") === "true";
}

function setNationalsOnly(on) {
  nationalsButton.setAttribute("aria-pressed", String(on));
  nationalsButton.classList.toggle("is-on", on);
}

function writeFootnote(text, limit) {
  const extra = limit === undefined
    ? (nationalsOnly()
      ? " החישוב הוא רק לפי אליפות ישראל מאותו חודש ואותה שנה, באותו אורך בריכה, בלי מוקדמות ובלי תחרויות אחרות."
      : "")
    : limit;
  footnote.textContent = `${text}${extra}`;
}

function absentText(kind, dated) {
  if (nationalsOnly()) {
    if (dated) return "התוצאה באליפות ישראל קודמת לתאריך הזה.";
    if (kind === "season") return "אין לה תוצאה באליפות ישראל בעונה הזו.";
    return "אין לה תוצאה באליפות ישראל במשחה הזה.";
  }
  if (kind === "season" && dated) return "התוצאה בעונה הזו קודמת לתאריך הזה.";
  if (kind === "season") return "אין לה תוצאה בעונה הזו.";
  if (dated) return "השיא שלה קודם לתאריך הזה.";
  return "אין לה שיא רשום במשחה הזה.";
}

function setFootnote(minimum, compare = "", year = null, years = [], peerYear = null) {
  const asOf = data.asOf ? `הנתונים נכונים ל־${data.asOf}. ` : "";
  const scope = year ? markedSeasonPhrase(year) : "";
  if (compare === "peer") {
    const windowText = minimum ? ` מוצגים רק שיאים מהתאריך ${formatCutoff(minimum)} ואילך.` : "";
    const offset = year && peerYear ? year - peerYear : 0;
    const base = scope || "העונה שבה נקבע השיא";
    const rule = peerYear && offset !== 0
      ? `המקום הוא מול שיא העונה השמור לילידות ${peerYear}, ${seasonShiftText(offset, base)}.`
      : peerYear
        ? `המקום הוא מול שיא העונה השמור לילידות ${peerYear}, באותו גיל.`
        : "יש לסמן שנתון כדי לחשב את המקום.";
    const limit = nationalsOnly()
      ? " ההשוואה היא מול אליפות ישראל באותו גיל ואותו אורך בריכה, בלי מוקדמות. אם בחודש של התוצאה אין אליפות, נלקחת האליפות מאותה עונה."
      : "";
    writeFootnote(`${asOf}${rule}${windowText} אם העונה לא שמורה, אין נתונים.`, limit);
    return;
  }
  if (compare === "ages") {
    const windowText = minimum ? ` מוצגים רק שיאים מהתאריך ${formatCutoff(minimum)} ואילך.` : "";
    const rule = years.length
      ? scope
        ? `המקום הוא בין הבנות ילידות ${joinYears(years)} לפי התוצאה ב${scope}.`
        : `המקום הוא בין הבנות ילידות ${joinYears(years)} לפי השיא האחרון הרשום באותו משחה.`
      : "יש לסמן שנתון כדי לחשב את המקום.";
    writeFootnote(`${asOf}${rule}${windowText} בנות משנתון צעיר יותר לא נכללות. יכולים להיות נתונים חסרים.`);
    return;
  }
  if (compare && year && !scope && !seasonRankAvailable(year)) {
    writeFootnote(`${asOf}${seasonUnavailableText(year)}`);
    return;
  }
  if (compare) {
    const windowText = minimum ? ` מוצגים רק שיאים מהתאריך ${formatCutoff(minimum)} ואילך.` : "";
    const rule = compare === "through"
      ? scope
        ? `המקום הוא בין הבנות ילידות אותו שנתון לפי התוצאה הטובה שלהן באותו משחה ב${scope} ובעונות שלפניה.`
        : "המקום הוא בין הבנות ילידות אותו שנתון לפי התוצאה הטובה שלהן באותו משחה בעונה שבה נקבע השיא ובעונות שלפניה."
      : scope
        ? `המקום הוא בין הבנות ילידות אותו שנתון שיש להן תוצאה באותו משחה ב${scope}.`
        : "המקום הוא בין הבנות ילידות אותו שנתון שיש להן תוצאה באותו משחה בעונה שבה נקבע השיא.";
    writeFootnote(`${asOf}${rule}${windowText} יכולים להיות נתונים חסרים.`);
    return;
  }
  if (scope) {
    const windowText = minimum ? ` מוצגים רק שיאים מהתאריך ${formatCutoff(minimum)} ואילך.` : "";
    writeFootnote(`${asOf}המקום הוא בין הבנות ילידות אותו שנתון לפי התוצאה ב${scope}.${windowText} יכולים להיות נתונים חסרים.`);
    return;
  }
  const windowText = minimum ? ` מהתאריך ${formatCutoff(minimum)} ואילך` : "";
  writeFootnote(`${asOf}המקום הוא בין הבנות שיש להן שיא רשום באותו משחה ושהמערכת רשמה${windowText}. יכולים להיות נתונים חסרים.`);
}

function formatCutoff(minimum) {
  const day = String(minimum.day || 1).padStart(2, "0");
  const month = String(minimum.month || 1).padStart(2, "0");
  return `${day}/${month}/${minimum.year}`;
}

function enteredDate() {
  const [dayText, monthText, yearText] = dateInputs.map((input) => input.value);
  if ([dayText, monthText, yearText].some((part) => !/^\d*$/.test(part))) {
    return { ok: false, message: "אפשר להזין רק ספרות.", fields: dateInputs.filter((input) => !/^\d*$/.test(input.value)) };
  }
  if (dayText === "" && monthText === "" && yearText === "") {
    return { ok: true, value: "", minimum: null };
  }
  if (dayText !== "" && (monthText === "" || yearText === "")) {
    return { ok: false, message: "אם מוזן יום, צריך להזין גם חודש ושנה.", fields: dateInputs.filter((input) => input.value === "") };
  }
  if (monthText !== "" && yearText === "") {
    return { ok: false, message: "אם מוזן חודש, צריך להזין גם שנה.", fields: [dateInputs[2]] };
  }
  if (!/^\d{4}$/.test(yearText)) {
    return { ok: false, message: "השנה צריכה להיות בת ארבע ספרות.", fields: [dateInputs[2]] };
  }
  const year = Number(yearText);
  const month = monthText === "" ? null : Number(monthText);
  const day = dayText === "" ? null : Number(dayText);
  if (month !== null && (month < 1 || month > 12)) {
    return { ok: false, message: "החודש צריך להיות בין 01 ל־12.", fields: [dateInputs[1]] };
  }
  if (day !== null && !isRealDate(year, month, day)) {
    return { ok: false, message: "היום לא קיים בחודש הזה.", fields: [dateInputs[0]] };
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

function show(rawName, stroke, distance, rawTime = "", minimum = null, compare = "") {
  setFormNote("");
  const eventNames = matchingEvents(stroke, distance);
  if (!eventNames.length) {
    result.replaceChildren();
    setFormNote("השילוב הזה של סגנון ומרחק לא מופיע בקבצים.", "error", { fields: [strokeInput, distanceInput] });
    return;
  }

  const manual = rawTime.trim() ? parseTime(rawTime) : null;
  if (rawTime.trim() && !manual) {
    result.replaceChildren();
    setFormNote("אפשר להזין רק ספרות.", "error");
    return;
  }

  const swimmer = byName.get(normalize(rawName));
  const swimmerYear = swimmer ? swimmer.year : null;
  const years = compare === "ages" ? activeAgeYears(swimmerYear) : [];
  const peerYear = compare === "peer" ? activePeerYear(swimmerYear) : null;
  if (compare === "ages") syncAgeQuery(years);
  if (compare === "peer") syncPeerQuery(peerYear);
  if (swimmer) syncSeasonQuery();
  setFootnote(minimum, compare, swimmerYear, years, peerYear);
  if (!swimmer) {
    renderMissing(rawName);
    return;
  }
  nameInput.value = swimmer.name;
  render(swimmer, eventNames, manual, stroke !== "הכל" && distance !== "הכל", minimum, compare, years, peerYear);
}

function splitEvent(eventName) {
  const meters = eventName.match(/^(\d+)\s+מטר\s+(.+)$/);
  if (meters) return { distance: meters[1], stroke: meters[2] };
  const [distance, ...strokeParts] = eventName.split(" ");
  return { distance, stroke: strokeParts.join(" ") };
}

function matchingEvents(stroke, distance) {
  const strokeIndex = (name) => {
    const index = strokeOrder.indexOf(name);
    return index < 0 ? strokeOrder.length : index;
  };
  return data.events.filter((eventName) => {
    const parts = splitEvent(eventName);
    const strokeMatches = stroke === "הכל" || stroke === parts.stroke;
    const distanceMatches = distance === "הכל" || distance === parts.distance;
    return strokeMatches && distanceMatches;
  }).sort((leftName, rightName) => {
    const left = splitEvent(leftName);
    const right = splitEvent(rightName);
    return strokeIndex(left.stroke) - strokeIndex(right.stroke) || Number(left.distance) - Number(right.distance);
  });
}

function render(swimmer, eventNames, manual, specific, minimum, compare, years = [], peerYear = null) {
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
  meta.textContent = `${swimmer.club}, ילידת ${swimmer.year}`;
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
      .map((pool) => poolCard(swimmer, eventName, pool, manual, specific, minimum, compare, years, peerYear))
      .filter(Boolean);
    if (!cards.length) continue;
    shownEvents.push({ eventName, cards });
  }

  if (!shownEvents.length) {
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = nationalsOnly()
      ? (minimum ? "אין לה תוצאה באליפות ישראל מהתאריך הזה במשחים האלו" : "אין לה תוצאה באליפות ישראל במשחים האלו")
      : (minimum ? "אין לה שיא מהתאריך הזה במשחים האלו" : "אין שיא רשום במשחים האלו");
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
  const toggleAll = shownEvents.length > 1 ? collapseAllButton(wrap) : null;
  if (toggleAll) who.append(toggleAll);
  wrap.append(who);

  for (const { eventName, cards } of shownEvents) {
    wrap.append(eventSection(cards, shownEvents.length > 1 ? eventName : "", toggleAll));
  }
  result.replaceChildren(wrap);
}

function collapseAllButton(root) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "collapse-all";
  button.textContent = "כווץ הכל";
  button.setAttribute("aria-expanded", "true");
  button.addEventListener("click", () => {
    const blocks = [...root.querySelectorAll("details.event-block")];
    const open = !blocks.some((block) => block.open);
    for (const block of blocks) block.open = open;
    syncCollapseAll(button, root);
  });
  return button;
}

function syncCollapseAll(button, root) {
  const anyOpen = [...root.querySelectorAll("details.event-block")].some((block) => block.open);
  button.textContent = anyOpen ? "כווץ הכל" : "הרחב הכל";
  button.setAttribute("aria-expanded", String(anyOpen));
}

function eventSection(cards, title, toggleAll) {
  const block = document.createElement(title ? "details" : "section");
  block.className = "event-block";
  if (title) {
    block.open = true;
    const summary = document.createElement("summary");
    const heading = document.createElement("h3");
    heading.textContent = title;
    summary.append(heading);
    block.append(summary);
    block.addEventListener("toggle", () => syncCollapseAll(toggleAll, block.parentElement));
  }
  const pools = document.createElement("div");
  pools.className = "pools";
  for (const card of cards) pools.append(card);
  block.append(pools);
  return block;
}

function poolCard(swimmer, eventName, pool, manual, specific, minimum, compare, years = [], peerYear = null) {
  const rows = tableRows(swimmer.year, pool, eventName);
  const qualifying = datedRows(rows, minimum);
  const hit = qualifying.find((row) => row.id === swimmer.id);
  if (compare === "peer") return peerPoolCard(swimmer, eventName, pool, manual, specific, minimum, hit, rows, peerYear);
  if (compare === "ages") return agePoolCard(swimmer, eventName, pool, manual, specific, minimum, hit, rows, years);
  if (compare) return seasonPoolCard(swimmer, eventName, pool, manual, specific, minimum, rows, hit, compare);
  if (activeSeason()) return seasonPoolCard(swimmer, eventName, pool, manual, specific, minimum, rows, hit, "season");

  const own = rows.find((row) => row.id === swimmer.id);
  const meetMonth = nationalsOnly() ? monthKey(own && own.date) : "";
  const field = nationalsOnly()
    ? datedRows(nationalMonthRows(swimmer.year, pool, eventName, meetMonth), minimum)
    : qualifying;
  const shown = meetMonth ? field.find((row) => row.id === swimmer.id) : hit;
  const card = document.createElement("article");
  card.className = "card";
  card.append(poolHeading(tableUrl(swimmer, eventName, pool, "", shown ? shown.time : "", shown ? shown.date : "", false, [], null, meetMonth), pool));

  if (manual) {
    const others = field.filter((row) => row.id !== swimmer.id);
    const faster = others.filter((row) => toMilliseconds(row.time) < manual.milliseconds).length;
    appendResult(card, faster + 1, others.length + 1, swimmer.year, manual.display, "זמן שהוזן", "", false, monthPhrase(meetMonth));
    return card;
  }

  if (!shown) {
    if (!specific) return null;
    const note = document.createElement("p");
    note.className = "meta";
    const recorded = rows.some((row) => row.id === swimmer.id);
    note.textContent = absentText("record", minimum && recorded);
    card.append(note);
    return card;
  }

  const rank = meetMonth || minimum ? field.findIndex((row) => row.id === swimmer.id) + 1 : shown.rank;
  const total = meetMonth || minimum ? field.length : rows.length;
  appendResult(card, rank, total, swimmer.year, shown.time, `${shown.date}, ${shown.meet}`, "", false, monthPhrase(meetMonth));
  return card;
}

function peerPoolCard(swimmer, eventName, pool, manual, specific, minimum, hit, rows, peerYear) {
  const recorded = rows.some((row) => row.id === swimmer.id);
  const chosenSeason = activeSeason();
  const seasonHit = chosenSeason
    ? seasonRows(swimmer.year, chosenSeason, pool, eventName).find((row) => row.id === swimmer.id)
    : null;
  const seasonTooEarly = Boolean(chosenSeason && seasonHit && minimum && !recordOnOrAfter(seasonHit.date, minimum));
  const effectiveHit = chosenSeason ? (seasonTooEarly ? null : seasonHit) : hit;
  const card = document.createElement("article");
  card.className = "card";
  const missing = (text) => {
    card.append(poolHeading(tableUrl(swimmer, eventName, pool), pool));
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = text;
    card.append(note);
    return card;
  };

  if (!effectiveHit && !manual) {
    if (!specific) return null;
    if (chosenSeason) return missing(absentText("season", seasonTooEarly));
    return missing(absentText("record", minimum && recorded));
  }
  if (!effectiveHit && manual && !chosenSeason) {
    card.append(poolHeading("", pool));
    appendTimeOnly(card, manual.display, "זמן שהוזן");
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = nationalsOnly()
      ? "אין תוצאה באליפות ישראל במשחה הזה, אז אין עונה להשוות אליה."
      : "אין שיא רשום במשחה הזה, אז אין עונה להשוות אליה.";
    card.append(note);
    return card;
  }

  const timeText = manual ? manual.display : effectiveHit.time;
  const whenText = manual ? "זמן שהוזן" : `${effectiveHit.date}, ${effectiveHit.meet}`;
  if (!peerYear) {
    card.append(poolHeading(tableUrl(swimmer, eventName, pool), pool));
    appendTimeOnly(card, timeText, whenText);
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = "יש לסמן שנתון כדי לחשב את המקום.";
    card.append(note);
    return card;
  }

  const recordSeason = chosenSeason || seasonOf(effectiveHit && effectiveHit.date);
  const offset = swimmer.year - peerYear;
  const targetSeason = shiftSeason(recordSeason, -offset);
  if (!targetSeason) return missing("אין עונה לשיא הזה, אז אי אפשר להשוות לגיל זהה.");

  const compared = peerField(peerYear, targetSeason, pool, eventName, effectiveHit && effectiveHit.date, minimum);
  const field = compared.rows;
  const meetMonth = compared.month;
  if (!field.length) {
    card.append(poolHeading("", pool));
    appendTimeOnly(card, timeText, whenText);
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = nationalsOnly() ? "אין תוצאות אליפות ישראל למשחה הזה." : "אין נתונים.";
    card.append(note);
    return card;
  }

  const placed = placeInField(field, swimmer, timeText);
  const href = tableUrl(
    swimmer,
    eventName,
    pool,
    targetSeason,
    timeText,
    manual ? "" : effectiveHit.date,
    false,
    [],
    peerYear,
    meetMonth,
  );
  card.append(poolHeading(href, pool));
  const peerLabel = chosenSeason
    ? `עונת ${targetSeason}, ${seasonShiftShort(offset)} עונת ${chosenSeason} (גיל ${seasonAge(chosenSeason, swimmer.year)})`
    : `עונת ${targetSeason}, ${seasonShiftShort(offset)}`;
  const sourceLabel = compared.winter ? "אליפות חורף 10-11" : monthPhrase(meetMonth);
  appendResult(
    card,
    placed.rank,
    placed.total,
    peerYear,
    timeText,
    whenText,
    targetSeason,
    false,
    [peerLabel, sourceLabel].filter(Boolean).join(", "),
  );
  return card;
}

function agePoolCard(swimmer, eventName, pool, manual, specific, minimum, hit, rows, years) {
  const recorded = rows.some((row) => row.id === swimmer.id);
  const chosen = activeSeason();
  const seasonSource = chosen ? seasonField(swimmer.year, chosen, pool, eventName, false) : [];
  const seasonHit = chosen ? seasonSource.find((row) => row.id === swimmer.id) : null;
  const seasonTooEarly = Boolean(chosen && seasonHit && minimum && !recordOnOrAfter(seasonHit.date, minimum));
  const effective = chosen ? (seasonTooEarly ? null : seasonHit) : hit;
  const card = document.createElement("article");
  card.className = "card";
  const missing = (text) => {
    card.append(poolHeading(tableUrl(swimmer, eventName, pool), pool));
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = text;
    card.append(note);
    return card;
  };

  if (!effective && !manual) {
    if (!specific) return null;
    if (chosen) return missing(absentText("season", seasonTooEarly));
    return missing(absentText("record", minimum && recorded));
  }

  const timeText = manual ? manual.display : effective.time;
  const whenText = manual ? "זמן שהוזן" : `${effective.date}, ${effective.meet}`;
  if (!years.length) {
    card.append(poolHeading(tableUrl(swimmer, eventName, pool), pool));
    appendTimeOnly(card, timeText, whenText);
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = "יש לסמן שנתון כדי לחשב את המקום.";
    card.append(note);
    return card;
  }

  const meetMonth = nationalsOnly() ? monthKey((effective && effective.date) || (hit && hit.date)) : "";
  const field = [];
  if (meetMonth) {
    for (const year of years) {
      for (const row of datedRows(nationalMonthRows(year, pool, eventName, meetMonth), minimum)) field.push(row);
    }
  } else if (chosen) {
    for (const year of years) {
      for (const row of seasonField(year, chosen, pool, eventName, false)) {
        if (minimum && !recordOnOrAfter(row.date, minimum)) continue;
        field.push(row);
      }
    }
  } else {
    for (const year of years) {
      for (const row of datedRows(tableRows(year, pool, eventName), minimum)) field.push(row);
    }
  }
  if ((meetMonth || chosen) && !field.length) {
    card.append(poolHeading("", pool));
    appendTimeOnly(card, timeText, whenText);
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = nationalsOnly() ? "אין תוצאות אליפות ישראל למשחה הזה." : "אין נתונים.";
    card.append(note);
    return card;
  }
  const placed = placeInField(field, swimmer, timeText);
  const href = tableUrl(
    swimmer,
    eventName,
    pool,
    chosen,
    timeText,
    (effective && effective.date) || "",
    false,
    years,
    null,
    meetMonth,
  );
  const age = chosen ? seasonAge(chosen, swimmer.year) : 0;
  const ageLabel = [chosen && age ? `עונת ${chosen} (גיל ${age})` : "", monthPhrase(meetMonth)].filter(Boolean).join(", ");
  card.append(poolHeading(href, pool));
  appendResult(
    card,
    placed.rank,
    placed.total,
    joinYears(years),
    timeText,
    whenText,
    chosen,
    false,
    ageLabel,
  );
  return card;
}

function seasonPoolCard(swimmer, eventName, pool, manual, specific, minimum, rows, hit, compare) {
  const recorded = rows.some((row) => row.id === swimmer.id);
  const chosen = activeSeason();
  const through = compare === "through";
  const card = document.createElement("article");
  card.className = "card";
  const missing = (text) => {
    card.append(poolHeading(tableUrl(swimmer, eventName, pool), pool));
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = text;
    card.append(note);
    return card;
  };

  let effective = hit;
  let anchor = chosen || (hit ? seasonOf(hit.date) : "");
  let source = null;
  let tooEarly = false;
  if (chosen) {
    source = seasonField(swimmer.year, chosen, pool, eventName, through);
    const row = source.find((item) => item.id === swimmer.id);
    tooEarly = Boolean(row && minimum && !recordOnOrAfter(row.date, minimum));
    effective = tooEarly ? null : (row || null);
    anchor = chosen;
  }

  if (!effective && !manual) {
    if (!specific) return null;
    if (chosen) return missing(absentText("season", tooEarly));
    return missing(absentText("record", minimum && recorded));
  }

  if (!effective && manual && !anchor) {
    card.append(poolHeading("", pool));
    appendTimeOnly(card, manual.display, "זמן שהוזן");
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = nationalsOnly()
      ? "אין תוצאה באליפות ישראל במשחה הזה, אז אין עונה להשוות אליה."
      : minimum && recorded
        ? "השיא שלה קודם לתאריך הזה, אז אין עונה להשוות אליה."
        : "אין שיא רשום במשחה הזה, אז אין עונה להשוות אליה.";
    card.append(note);
    return card;
  }

  const timeText = manual ? manual.display : effective.time;
  const whenText = manual ? "זמן שהוזן" : `${effective.date}, ${effective.meet}`;
  const meetMonth = nationalsOnly() ? monthKey(effective && effective.date) : "";
  const field = meetMonth
    ? datedRows(nationalMonthRows(swimmer.year, pool, eventName, meetMonth), minimum)
    : (source || seasonField(swimmer.year, anchor, pool, eventName, through));
  if (!anchor || (!chosen && !seasonRankAvailable(swimmer.year)) || field.length === 0) {
    card.append(poolHeading("", pool));
    appendTimeOnly(card, timeText, whenText);
    const note = document.createElement("p");
    note.className = "meta";
    note.textContent = !chosen && !seasonRankAvailable(swimmer.year)
      ? "אין מקום לפי עונה לשנתון הזה."
      : nationalsOnly()
        ? "אין תוצאות אליפות ישראל למשחה הזה."
        : "אין תוצאות עונה שמורות למשחה הזה.";
    card.append(note);
    return card;
  }

  const placed = placeInField(field, swimmer, timeText);
  const href = tableUrl(
    swimmer,
    eventName,
    pool,
    anchor,
    timeText,
    (effective && effective.date) || "",
    through,
    [],
    null,
    meetMonth,
  );
  const age = chosen ? seasonAge(anchor, swimmer.year) : 0;
  const seasonLabel = [
    chosen && age ? (through ? `עד עונת ${anchor} (גיל ${age})` : `עונת ${anchor} (גיל ${age})`) : "",
    monthPhrase(meetMonth),
  ].filter(Boolean).join(", ");
  card.append(poolHeading(href, pool));
  appendResult(card, placed.rank, placed.total, swimmer.year, timeText, whenText, anchor, through, seasonLabel);
  return card;
}

function poolHeading(href, pool) {
  const poolLabel = document.createElement("h3");
  poolLabel.className = "pool";
  const text = `בריכת ${pool} מטר`;
  if (!href) {
    poolLabel.textContent = text;
    return poolLabel;
  }
  const link = document.createElement("a");
  link.href = href;
  link.textContent = text;
  poolLabel.append(link);
  return poolLabel;
}

function appendTimeOnly(card, timeText, whenText) {
  const time = document.createElement("p");
  time.className = "time lone";
  time.textContent = timeText;
  const when = document.createElement("p");
  when.className = "when";
  when.textContent = whenText;
  card.append(time, when);
}

function appendResult(card, rank, total, year, timeText, whenText, season = "", through = false, seasonLabel = "") {
  const place = document.createElement("p");
  place.className = "place";
  place.append(`${rank} מתוך ${total} `);
  const cohort = document.createElement("span");
  cohort.className = "cohort";
  cohort.textContent = `ילידות ${year}`;
  place.append(cohort);
  const pct = total > 1 ? Math.round(((total - rank) / (total - 1)) * 100) : 100;
  const percentile = document.createElement("span");
  percentile.className = "cohort";
  percentile.textContent = `(אחוזון ${pct})`;
  place.append(percentile);
  if (season || seasonLabel) {
    const seasonLine = document.createElement("span");
    seasonLine.className = "season-label";
    seasonLine.textContent = seasonLabel || (through ? `עד עונת ${season}` : `עונת ${season}`);
    place.append(seasonLine);
  }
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
  const suggestions = suggestSwimmers(rawName);
  const box = document.createElement("div");
  box.className = "empty";
  const message = document.createElement("p");
  message.textContent = "השם לא נמצא ברשימות.";
  box.append(message);

  if (suggestions.length) {
    const prompt = document.createElement("p");
    prompt.id = "did-you-mean";
    prompt.className = "did-you-mean";
    prompt.textContent = "האם התכוונת:";
    const list = document.createElement("div");
    list.className = "suggestions";
    list.setAttribute("role", "group");
    list.setAttribute("aria-labelledby", "did-you-mean");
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
    box.append(prompt, list);
  }
  result.replaceChildren(box);
}

function suggestSwimmers(rawName) {
  const query = foldName(rawName);
  if (query.length < 2) return [];
  const ranked = data.swimmers
    .map((swimmer) => ({ swimmer, score: scoreSwimmerName(query, swimmer.name) }))
    .filter((row) => row.score >= 700)
    .sort((left, right) => right.score - left.score || left.swimmer.name.localeCompare(right.swimmer.name, "he"));
  const close = ranked.filter((row) => row.score >= 780);
  return (close.length ? close : ranked).slice(0, close.length ? 24 : 8).map((row) => row.swimmer);
}

function scoreSwimmerName(query, rawName) {
  const name = foldName(rawName);
  if (query === name) return 1000;
  const queryWords = query.split(" ").filter(Boolean);
  const nameWords = name.split(" ").filter(Boolean);
  const distance = levenshtein(query, name);
  let score = 0;
  if (query.length >= 4 && distance === 1) score = 900;
  else if (query.length >= 6 && distance === 2) score = 840;
  else if (query.length >= 10 && distance === 3 && distance / Math.max(query.length, name.length) <= 0.25) score = 760;

  if (queryWords.length === 1) {
    const word = queryWords[0];
    if (nameWords.includes(word)) score = Math.max(score, 860);
    else if (word.length >= 3 && nameWords.some((part) => part.startsWith(word))) score = Math.max(score, 800);
  }
  if (query.length >= 4 && name.includes(query)) score = Math.max(score, 720);

  if (queryWords.length && queryWords.every((word) => word.length >= 2)) {
    let wordScore = 780;
    let matched = true;
    for (const word of queryWords) {
      let best = Infinity;
      for (const part of nameWords) {
        if (part === word) {
          best = 0;
          break;
        }
        if (word.length >= 3 && part.startsWith(word)) best = Math.min(best, 0.4);
        else if (word.length >= 3) best = Math.min(best, levenshtein(word, part));
      }
      const limit = word.length >= 6 ? 2 : word.length >= 3 ? 1 : 0;
      if (best > limit) {
        matched = false;
        break;
      }
      wordScore -= best * 40;
    }
    if (matched) score = Math.max(score, wordScore);
  }
  return score;
}

function foldName(value) {
  return normalize(value)
    .replace(/ך/g, "כ")
    .replace(/ם/g, "מ")
    .replace(/ן/g, "נ")
    .replace(/ף/g, "פ")
    .replace(/ץ/g, "צ");
}

function levenshtein(left, right) {
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      next[j] = Math.min(next[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    previous = next;
  }
  return previous[right.length];
}

function logligUrl(swimmer) {
  if (!/^\d+$/.test(swimmer.id || "")) return "";
  return `https://loglig.com:2053/Players/Details/${swimmer.id}`;
}

function tableUrl(swimmer, eventName, pool, season = "", timeText = "", recordDate = "", through = false, years = [], peerYear = null, meetMonth = "") {
  const params = new URLSearchParams({
    year: String(swimmer.year),
    pool: String(pool),
    event: eventName,
  });
  if (/^\d+$/.test(swimmer.id || "")) params.set("id", swimmer.id);
  if (years.length) params.set("years", years.join(","));
  if (peerYear) params.set("peer", String(peerYear));
  if (/^\d{4}-\d{4}$/.test(season)) params.set("season", season);
  if (through) params.set("through", "1");
  if (nationalsOnly()) params.set("nationals", "1");
  if (/^\d{4}-\d{2}$/.test(meetMonth)) params.set("meetMonth", meetMonth);
  if (/^\d+:\d{2}\.\d{2,3}$/.test(timeText)) params.set("time", timeText);
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(recordDate)) params.set("recordDate", recordDate);
  if (location.search.startsWith("?") && !location.search.includes("://")) {
    params.set("from", location.search);
  }
  return `list.html?${params.toString()}`;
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

function seasonStart(label) {
  const match = /^(\d{4})-\d{4}$/.exec(String(label || ""));
  return match ? Number(match[1]) : NaN;
}

function shiftSeason(label, delta) {
  const start = seasonStart(label);
  if (!Number.isFinite(start)) return "";
  const next = start + delta;
  return `${next}-${next + 1}`;
}

function seasonShiftText(offset, base = "העונה שבה נקבע השיא") {
  const steps = Math.abs(offset);
  const when = offset < 0 ? "אחרי" : "לפני";
  if (steps === 1) return `עונה אחת ${when} ${base}`;
  if (steps === 2) return `שתי עונות ${when} ${base}`;
  return `${steps} עונות ${when} ${base}`;
}

function seasonShiftShort(offset) {
  const steps = Math.abs(offset);
  const when = offset < 0 ? "אחרי" : "לפני";
  if (steps === 1) return `עונה אחת ${when}`;
  if (steps === 2) return `שתי עונות ${when}`;
  return `${steps} עונות ${when}`;
}

function monthKey(date) {
  const match = String(date || "").trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!match) return "";
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12) return "";
  return `${year}-${String(month).padStart(2, "0")}`;
}

function monthPhrase(key) {
  const names = ["", "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
  const match = /^(\d{4})-(\d{2})$/.exec(key || "");
  if (!match) return "";
  const name = names[Number(match[2])] || "";
  return name ? `${name} ${match[1]}` : "";
}

function monthInSeason(season, month) {
  const start = seasonStart(season);
  if (!Number.isFinite(start) || month < 1 || month > 12) return "";
  const year = month >= 9 ? start : start + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

function seasonOfMonth(stamp) {
  const match = /^(\d{4})-(\d{2})$/.exec(stamp || "");
  if (!match) return "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const start = month >= 9 ? year : year - 1;
  return `${start}-${start + 1}`;
}

function winterSeasonRows(year, season, pool, eventName) {
  if (!season) return [];
  return (data.winterSeasons || {})[`${year}|${season}|${pool}|${eventName}`] || [];
}

function fullestNationalMonth(year, season, pool, eventName, skipMonth) {
  const prefix = `${year}|`;
  const suffix = `|${pool}|${eventName}`;
  let bestMonth = "";
  let bestRows = [];
  for (const [key, rows] of Object.entries(data.nationalMonths || {})) {
    if (!rows.length || !key.startsWith(prefix) || !key.endsWith(suffix)) continue;
    const stamp = key.slice(prefix.length, key.length - suffix.length);
    if (!/^\d{4}-\d{2}$/.test(stamp) || stamp === skipMonth || seasonOfMonth(stamp) !== season) continue;
    if (rows.length > bestRows.length || (rows.length === bestRows.length && stamp < bestMonth)) {
      bestMonth = stamp;
      bestRows = rows;
    }
  }
  return { month: bestMonth, rows: bestRows };
}

function peerField(peerYear, targetSeason, pool, eventName, recordDate, minimum) {
  if (!nationalsOnly()) {
    return { rows: datedRows(seasonRows(peerYear, targetSeason, pool, eventName), minimum), month: "", winter: false };
  }
  const herMonth = monthKey(recordDate);
  const preferred = monthInSeason(targetSeason, Number((herMonth || "").slice(5)));
  const preferredRows = nationalMonthRows(peerYear, pool, eventName, preferred);
  if (preferredRows.length) {
    return { rows: datedRows(preferredRows, minimum), month: preferred, winter: false };
  }
  const fallback = fullestNationalMonth(peerYear, targetSeason, pool, eventName, preferred);
  if (fallback.rows.length) {
    return { rows: datedRows(fallback.rows, minimum), month: fallback.month, winter: false };
  }
  const winterRows = winterSeasonRows(peerYear, targetSeason, pool, eventName);
  return { rows: datedRows(winterRows, minimum), month: "", winter: winterRows.length > 0 };
}

function nationalMonthRows(year, pool, eventName, month) {
  if (!month) return [];
  return (data.nationalMonths || {})[`${year}|${month}|${pool}|${eventName}`] || [];
}

function tableRows(year, pool, eventName) {
  const source = nationalsOnly() ? (data.nationals || {}) : data.tables;
  return source[`${year}|${pool}|${eventName}`] || [];
}

function seasonStore() {
  return nationalsOnly() ? (data.nationalSeasons || {}) : (data.seasons || {});
}

function seasonRows(year, season, pool, eventName) {
  if (!season) return [];
  return seasonStore()[`${year}|${season}|${pool}|${eventName}`] || [];
}

function recordById(year, pool, eventName) {
  const records = new Map();
  for (const row of tableRows(year, pool, eventName)) records.set(row.id, row);
  return records;
}

function seasonField(year, season, pool, eventName, includePrior) {
  const limit = seasonStart(season);
  if (!Number.isFinite(limit)) return [];
  const records = recordById(year, pool, eventName);
  const best = new Map();
  const consider = (row) => {
    const record = records.get(row.id);
    if (record && toMilliseconds(row.time) < toMilliseconds(record.time)) return;
    const current = best.get(row.id);
    if (!current || toMilliseconds(row.time) < toMilliseconds(current.time)) best.set(row.id, row);
  };
  if (includePrior) {
    for (const [key, rows] of Object.entries(seasonStore())) {
      const parts = key.split("|");
      if (parts.length < 4) continue;
      const [keyYear, label, keyPool, ...eventParts] = parts;
      if (keyYear !== String(year) || keyPool !== String(pool) || eventParts.join("|") !== eventName) continue;
      const start = seasonStart(label);
      if (!Number.isFinite(start) || start > limit) continue;
      for (const row of rows) consider(row);
    }
  } else {
    for (const row of seasonRows(year, season, pool, eventName)) consider(row);
  }
  for (const record of records.values()) {
    const start = seasonStart(seasonOf(record.date));
    if (!Number.isFinite(start) || start > limit) continue;
    if (!includePrior && seasonOf(record.date) !== season) continue;
    const current = best.get(record.id);
    if (!current || toMilliseconds(record.time) < toMilliseconds(current.time)) best.set(record.id, record);
  }
  return [...best.values()];
}

function seasonRankAvailable(year) {
  const covered = Number((data.seasonCoverage || {})[year] || 0);
  const roster = data.swimmers.filter((swimmer) => swimmer.year === year).length;
  const minimum = Number(data.seasonCoverageMin);
  const ratio = Number.isFinite(minimum) ? minimum : 0.8;
  return roster > 0 && covered / roster >= ratio;
}

function readySeasonYears() {
  const years = [...new Set(data.swimmers.map((swimmer) => swimmer.year))];
  return years.filter((year) => seasonRankAvailable(year)).sort((left, right) => left - right);
}

function joinYears(years) {
  const labels = years.map(String);
  if (labels.length <= 1) return labels[0] || "";
  return `${labels.slice(0, -1).join(", ")} ו־${labels[labels.length - 1]}`;
}

function seasonUnavailableText(year) {
  const ready = readySeasonYears();
  if (!ready.length) return "אין עדיין תוצאות עונה שמורות, אז המקום לא מחושב לפי העונה.";
  return `המקום לפי עונה זמין לילידות ${joinYears(ready)}. לילידות ${year} אין עדיין תוצאות עונה לרוב הבנות.`;
}

function compareSwimRows(left, right) {
  const delta = toMilliseconds(left.time) - toMilliseconds(right.time);
  if (delta) return delta;
  const byName = String(left.name || "").localeCompare(String(right.name || ""), "he");
  if (byName) return byName;
  return String(left.id || "").localeCompare(String(right.id || ""), "he");
}

function placeInField(rows, swimmer, timeText) {
  const field = rows.filter((row) => row.id !== swimmer.id);
  field.push({ id: swimmer.id, name: swimmer.name, time: timeText });
  field.sort(compareSwimRows);
  return {
    rank: field.findIndex((row) => row.id === swimmer.id) + 1,
    total: field.length,
  };
}

function normalize(value) {
  return value
    .replace(/['’`׳]/g, "׳")
    .replace(/\s+/g, " ")
    .trim();
}
