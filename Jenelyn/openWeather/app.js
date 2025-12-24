/* ========= CONFIG ========= */
const API_KEY = "c7aa597144b020f8935010c81bbe561c"; // <-- replace
const BASE = "https://api.openweathermap.org/data/2.5";
const GEO  = "https://api.openweathermap.org/geo/1.0";
const UNITS = "metric";
const DEFAULT_CITY = "Manila";

/* ========= DOM ========= */
const app = document.getElementById("app");
const bg = document.getElementById("bg");

const modeBtn = document.getElementById("modeBtn");
const cycleBtn = document.getElementById("cycleBtn");

const searchForm = document.getElementById("searchForm");
const cityInput = document.getElementById("cityInput");
const suggestionsEl = document.getElementById("suggestions");
const statusPill = document.getElementById("statusPill");

const currentPlace = document.getElementById("currentPlace");
const currentMeta = document.getElementById("currentMeta");
const currentTemp = document.getElementById("currentTemp");
const currentDesc = document.getElementById("currentDesc");
const currentHum = document.getElementById("currentHum");
const currentFeels = document.getElementById("currentFeels");
const currentWind = document.getElementById("currentWind");
const currentIcon = document.getElementById("currentIcon");

const forecastGrid = document.getElementById("forecastGrid");
const lastUpdated = document.getElementById("lastUpdated");

/* ========= UTIL ========= */
function qs(params){
  const u = new URLSearchParams(params);
  return u.toString();
}

function fmtTime(tsSec, tzOffsetSec){
  // OpenWeather gives timezone offset in seconds from UTC for the location
  const d = new Date((tsSec + tzOffsetSec) * 1000);
  return d.toLocaleString(undefined, { weekday:"short", hour:"2-digit", minute:"2-digit" });
}

function fmtDate(tsSec, tzOffsetSec){
  const d = new Date((tsSec + tzOffsetSec) * 1000);
  return d.toLocaleDateString(undefined, { weekday:"short", month:"short", day:"numeric" });
}

function cap(s){ return (s || "").toString().trim(); }

function setPill(msg, type="info"){
  statusPill.textContent = msg;
  statusPill.style.borderColor =
    type === "ok" ? "rgba(85,210,138,.55)" :
    type === "warn" ? "rgba(255,204,102,.55)" :
    type === "bad" ? "rgba(255,107,122,.55)" :
    "rgba(255,255,255,.0)";
}

/* ========= Icons (emoji) ========= */
function weatherEmoji(weatherId, iconCode){
  // weatherId ranges: https://openweathermap.org/weather-conditions
  const isNight = iconCode?.includes("n");

  if (weatherId >= 200 && weatherId < 300) return "⛈️";
  if (weatherId >= 300 && weatherId < 400) return "🌦️";
  if (weatherId >= 500 && weatherId < 600) return "🌧️";
  if (weatherId >= 600 && weatherId < 700) return "❄️";
  if (weatherId >= 700 && weatherId < 800) return "🌫️";
  if (weatherId === 800) return isNight ? "🌙" : "☀️";
  if (weatherId > 800 && weatherId < 900) return isNight ? "☁️🌙" : "⛅";
  return "🌡️";
}

/* ========= Theme toggles ========= */
function toggleMode(){
  const next = app.dataset.mode === "light" ? "dark" : "light";
  app.dataset.mode = next;
}

function toggleCycle(){
  const next = app.dataset.cycle === "day" ? "night" : "day";
  app.dataset.cycle = next;

  // Subtle background shift (keep base B/W handled by mode)
  if (next === "night"){
    bg.style.filter = "saturate(1.2) brightness(.88)";
  } else {
    bg.style.filter = "saturate(1.18)";
  }
}

modeBtn.addEventListener("click", toggleMode);
cycleBtn.addEventListener("click", toggleCycle);

/* ========= Typeahead dropdown (Geo API) ========= */
let suggestAbort = null;
let activeSuggest = [];
let suggestTimer = null;

function openSuggestions(items){
  activeSuggest = items;
  if (!items.length){
    suggestionsEl.classList.remove("is-open");
    suggestionsEl.innerHTML = "";
    return;
  }

  suggestionsEl.innerHTML = items.map((it, idx) => {
    const main = `${it.name}${it.state ? ", " + it.state : ""}`;
    const sub  = `${it.country} • ${it.lat.toFixed(3)}, ${it.lon.toFixed(3)}`;
    return `
      <div class="suggest-item" role="option" data-idx="${idx}">
        <div>
          <div class="suggest-main">${escapeHtml(main)}</div>
          <div class="suggest-sub">${escapeHtml(sub)}</div>
        </div>
        <div class="suggest-sub">↵</div>
      </div>
    `;
  }).join("");

  suggestionsEl.classList.add("is-open");
}

function closeSuggestions(){
  suggestionsEl.classList.remove("is-open");
}

function escapeHtml(str){
  return String(str)
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

async function fetchSuggestions(q){
  if (!cap(q) || cap(q).length < 2) return [];
  if (suggestAbort) suggestAbort.abort();
  suggestAbort = new AbortController();

  const url = `${GEO}/direct?${qs({ q, limit: 7, appid: API_KEY })}`;
  const res = await fetch(url, { signal: suggestAbort.signal });
  if (!res.ok) throw new Error("Geo lookup failed");
  const data = await res.json();

  // Keep it clean: remove exact dupes (name+state+country)
  const seen = new Set();
  const out = [];
  for (const it of data){
    const key = `${it.name}|${it.state || ""}|${it.country || ""}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  return out;
}

cityInput.addEventListener("input", () => {
  clearTimeout(suggestTimer);
  suggestTimer = setTimeout(async () => {
    const q = cap(cityInput.value);
    if (q.length < 2){
      openSuggestions([]);
      return;
    }
    try{
      const items = await fetchSuggestions(q);
      openSuggestions(items);
    }catch(e){
      openSuggestions([]);
    }
  }, 220);
});

suggestionsEl.addEventListener("mousedown", (e) => {
  // mousedown so it selects before input loses focus
  const item = e.target.closest(".suggest-item");
  if (!item) return;
  const idx = Number(item.dataset.idx);
  const picked = activeSuggest[idx];
  if (!picked) return;

  cityInput.value = `${picked.name}${picked.state ? ", " + picked.state : ""}`;
  closeSuggestions();
  loadByCoords(picked.lat, picked.lon, `${picked.name}${picked.state ? ", " + picked.state : ""}`, picked.country);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".field")) closeSuggestions();
});

/* ========= Weather fetch ========= */
async function getCurrent(lat, lon){
  const url = `${BASE}/weather?${qs({ lat, lon, units: UNITS, appid: API_KEY })}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Current weather failed");
  return res.json();
}

async function getForecast(lat, lon){
  const url = `${BASE}/forecast?${qs({ lat, lon, units: UNITS, appid: API_KEY })}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Forecast failed");
  return res.json();
}

async function geocodeCity(city){
  const url = `${GEO}/direct?${qs({ q: city, limit: 1, appid: API_KEY })}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("City geocode failed");
  const data = await res.json();
  if (!data?.length) throw new Error("City not found");
  return data[0]; // { name, lat, lon, country, state }
}

/* ========= Forecast summarizer (5 days) ========= */
function buildDailySummary(forecastJson){
  // forecastJson.list contains 3-hourly entries
  // We'll group by local date and pick:
  // - max temp, min temp
  // - most frequent weatherId/desc
  // - representative icon from that day (closest to 12:00)
  const tz = forecastJson.city.timezone || 0;
  const list = forecastJson.list || [];

  const groups = new Map();

  for (const it of list){
    const localDate = new Date((it.dt + tz) * 1000);
    const key = localDate.toISOString().slice(0,10); // YYYY-MM-DD (local-ish due to tz shift)
    if (!groups.has(key)){
      groups.set(key, { items: [], key });
    }
    groups.get(key).items.push(it);
  }

  const days = Array.from(groups.values())
    .sort((a,b) => a.key.localeCompare(b.key))
    .slice(0, 5);

  return days.map(day => {
    let tMin = Infinity, tMax = -Infinity;
    const freq = new Map();

    // Find entry closest to 12:00 local
    let bestMid = null;
    let bestDist = Infinity;

    for (const it of day.items){
      tMin = Math.min(tMin, it.main?.temp_min ?? it.main?.temp ?? tMin);
      tMax = Math.max(tMax, it.main?.temp_max ?? it.main?.temp ?? tMax);

      const wid = it.weather?.[0]?.id ?? 0;
      const wdesc = it.weather?.[0]?.description ?? "";
      const icon = it.weather?.[0]?.icon ?? "";

      const k = `${wid}|${wdesc}|${icon}`;
      freq.set(k, (freq.get(k) || 0) + 1);

      const local = new Date((it.dt + tz) * 1000);
      const dist = Math.abs((local.getHours() + local.getMinutes()/60) - 12);
      if (dist < bestDist){
        bestDist = dist;
        bestMid = it;
      }
    }

    // Most frequent weather
    let best = null, bestCount = -1;
    for (const [k, c] of freq.entries()){
      if (c > bestCount){ bestCount = c; best = k; }
    }
    const [widStr, wdesc, icon] = (best || "800|clear|01d").split("|");
    const wid = Number(widStr);

    return {
      dateLabel: fmtDate(bestMid?.dt ?? day.items[0].dt, tz),
      tMin: Math.round(tMin),
      tMax: Math.round(tMax),
      desc: wdesc,
      iconEmoji: weatherEmoji(wid, icon),
    };
  });
}

/* ========= Render ========= */
function renderCurrent(cur){
  const name = cur.name || "—";
  const country = cur.sys?.country ? `, ${cur.sys.country}` : "";
  const tz = cur.timezone || 0;

  const w = cur.weather?.[0] || {};
  const temp = Math.round(cur.main?.temp ?? 0);
  const hum = Math.round(cur.main?.humidity ?? 0);
  const feels = Math.round(cur.main?.feels_like ?? 0);
  const wind = Math.round((cur.wind?.speed ?? 0) * 10) / 10;

  currentPlace.textContent = `${name}${country}`;
  currentMeta.textContent = `Local: ${fmtTime(cur.dt, tz)} • Updated`;
  currentTemp.textContent = `${temp}`;
  currentDesc.textContent = w.description || "—";
  currentHum.textContent = `${hum}%`;
  currentFeels.textContent = `${feels}°C`;
  currentWind.textContent = `${wind} m/s`;
  currentIcon.textContent = weatherEmoji(w.id || 800, w.icon || "01d");

  lastUpdated.textContent = `Last updated: ${new Date().toLocaleString()}`;

  // Auto-set day/night cycle based on icon code (d/n)
  if (w.icon && w.icon.includes("n")){
    app.dataset.cycle = "night";
    bg.style.filter = "saturate(1.2) brightness(.88)";
  } else {
    app.dataset.cycle = "day";
    bg.style.filter = "saturate(1.18)";
  }
}

function renderForecast(forecastJson){
  const daily = buildDailySummary(forecastJson);
  forecastGrid.innerHTML = daily.map(d => `
    <div class="daycard">
      <div class="daycard__date">${d.dateLabel}</div>
      <div class="daycard__icon">${d.iconEmoji}</div>
      <div class="daycard__temp">${d.tMax}° / ${d.tMin}°</div>
      <div class="daycard__desc">${escapeHtml(d.desc)}</div>
    </div>
  `).join("");
}

/* ========= Load flows ========= */
async function loadByCity(city){
  try{
    setPill(`Searching: ${city}…`, "warn");
    const g = await geocodeCity(city);
    await loadByCoords(g.lat, g.lon, g.name, g.country, g.state);
  }catch(err){
    setPill(`Could not find "${city}". Try another city.`, "bad");
  }
}

async function loadByCoords(lat, lon, name="", country="", state=""){
  try{
    setPill(`Loading weather…`, "warn");
    const [cur, fore] = await Promise.all([getCurrent(lat, lon), getForecast(lat, lon)]);
    renderCurrent(cur);
    renderForecast(fore);

    const label = `${name}${state ? ", " + state : ""}${country ? ", " + country : ""}`.replaceAll(" ,", ",");
    setPill(`Showing: ${label || cur.name}`, "ok");
  }catch(err){
    setPill(`Weather load failed. Check API key / internet.`, "bad");
  }
}

/* ========= Events ========= */
searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  closeSuggestions();
  const city = cap(cityInput.value);
  if (!city) return;
  loadByCity(city);
});

/* ========= Boot: Manila ========= */
(function init(){
  // Default mode and Manila
  app.dataset.mode = "light";
  app.dataset.cycle = "day";
  cityInput.value = DEFAULT_CITY;
  loadByCity(DEFAULT_CITY);
})();
