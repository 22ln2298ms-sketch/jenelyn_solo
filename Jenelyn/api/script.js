/* ============================================================
   NekoNest Gallery — script.js
   API: nekos.best (SFW)
   Requirements coverage:
   - Base URL + endpoints + params + auth + sample JSON in modal
   - fetch() with async/await
   - DOM rendering (cards/grid)
   - Error handling (no results, invalid input, failed API, loading)
   - Input validation (trim, empty, invalid chars, disable while loading)
   - Exactly 3 files (no inline JS/CSS)
   - Code organization (API / DOM / utilities) + comments
   - Bonus: Favorites via localStorage + Load more
   ============================================================ */

/* ==========================
   CONFIG (API)
   ========================== */

/**
 * Main API root (Base URL)
 * Note: endpoints are formed as `${BASE_URL}/{category}?amount=X`
 */
const BASE_URL = "https://nekos.best/api/v2";

/**
 * nekos.best supports many categories (GIF & image). For the project,
 * we expose a curated set that demonstrates multiple endpoints.
 * (You can add more without changing logic.)
 */
const CATEGORIES = [
  // Images (.png / .jpg) commonly seen in nekos.best
  { name: "neko", type: "Image" },
  { name: "waifu", type: "Image" },
  { name: "kitsune", type: "Image" },
  { name: "husbando", type: "Image" },

  // GIFs (.gif)
  { name: "hug", type: "GIF" },
  { name: "kiss", type: "GIF" },
  { name: "pat", type: "GIF" },
  { name: "smile", type: "GIF" },
  { name: "wave", type: "GIF" },
  { name: "tickle", type: "GIF" },
  { name: "dance", type: "GIF" },
  { name: "blush", type: "GIF" },
  { name: "laugh", type: "GIF" },
  { name: "cuddle", type: "GIF" },
  { name: "highfive", type: "GIF" }
];

// API rule: 1 ≤ amount ≤ 20
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 20;

// localStorage key for favorites (bonus)
const LS_FAV_KEY = "nekonest_favorites_v1";

/* ==========================
   DOM REFERENCES
   ========================== */

const searchInput = document.getElementById("searchInput");
const suggestionsEl = document.getElementById("suggestions");
const categorySelect = document.getElementById("categorySelect");
const amountSelect = document.getElementById("amountSelect");

const fetchBtn = document.getElementById("fetchBtn");
const loadMoreBtn = document.getElementById("loadMoreBtn");
const randomBtn = document.getElementById("randomBtn");
const favoritesBtn = document.getElementById("favoritesBtn");
const favCountEl = document.getElementById("favCount");
const docsBtn = document.getElementById("docsBtn");
const themeBtn = document.getElementById("themeBtn");

const resultsEl = document.getElementById("results");
const errorBox = document.getElementById("errorBox");
const loadingEl = document.getElementById("loading");
const loadingText = document.getElementById("loadingText");
const emptyState = document.getElementById("emptyState");

const panelTitle = document.getElementById("panelTitle");
const panelMeta = document.getElementById("panelMeta");

const modalOverlay = document.getElementById("modalOverlay");
const closeModalBtn = document.getElementById("closeModalBtn");
const docsBody = document.getElementById("docsBody");

/* ==========================
   STATE
   ========================== */

let isLoading = false;
let viewFavorites = false; // when true, show favorites instead of live results
let lastFetch = { category: "neko", amount: 5 }; // used by "Load more"
let favorites = loadFavorites();

/* ==========================
   UTILITIES
   ========================== */

/**
 * Basic HTML escaping for safe text injection.
 * (We still build most of our UI with DOM nodes, but this is useful for docs.)
 */
function escapeHtml(str){
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

/**
 * Valid category names are lowercase letters only for this app UI
 * (nekos.best categories are lowercase keywords).
 */
function isValidCategoryText(str){
  return /^[a-z]+$/.test(str);
}

/**
 * Clamp number into min/max range.
 */
function clamp(n, min, max){
  return Math.max(min, Math.min(max, n));
}

/**
 * Turn on/off interactive controls while loading.
 * Requirement: "Disable button while loading"
 */
function setControlsDisabled(disabled){
  fetchBtn.disabled = disabled;
  loadMoreBtn.disabled = disabled;
  randomBtn.disabled = disabled;
  favoritesBtn.disabled = disabled;
  docsBtn.disabled = disabled;
  themeBtn.disabled = disabled;
  categorySelect.disabled = disabled;
  amountSelect.disabled = disabled;
  searchInput.disabled = disabled;
}

/**
 * Show loading UI (Requirement: Loading message/spinner)
 */
function setLoading(on, text = "Loading…"){
  isLoading = on;
  if(on){
    loadingText.textContent = text;
    loadingEl.classList.remove("hidden");
    setControlsDisabled(true);
  }else{
    loadingEl.classList.add("hidden");
    setControlsDisabled(false);
  }
}

/**
 * Error container management (Requirement: Error handling)
 */
function showError(msg){
  errorBox.textContent = msg;
  errorBox.classList.remove("hidden");
}
function clearError(){
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

/**
 * Save/load favorites (Bonus: localStorage)
 */
function loadFavorites(){
  try{
    const raw = localStorage.getItem(LS_FAV_KEY);
    if(!raw) return [];
    const parsed = JSON.parse(raw);
    if(!Array.isArray(parsed)) return [];
    return parsed;
  }catch{
    return [];
  }
}
function saveFavorites(){
  localStorage.setItem(LS_FAV_KEY, JSON.stringify(favorites));
}
function updateFavCount(){
  favCountEl.textContent = String(favorites.length);
}

/**
 * Deduplicate favorites by URL.
 */
function isFavorited(url){
  return favorites.some(f => f.url === url);
}

/* ==========================
   API FUNCTIONS
   ========================== */

/**
 * Build endpoint URL:
 * GET `https://nekos.best/api/v2/{category}?amount=X`
 * Required parameters:
 * - category: path parameter
 * - amount: query parameter (optional, defaults to 1)
 */
function buildApiUrl(category, amount){
  const a = clamp(Number(amount) || 1, MIN_AMOUNT, MAX_AMOUNT);
  return `${BASE_URL}/${encodeURIComponent(category)}?amount=${a}`;
}

/**
 * Fetch data from nekos.best using fetch() + async/await
 * Requirement: Must use fetch() and async/await/promise
 */
async function fetchNekoResults(category, amount){
  const url = buildApiUrl(category, amount);

  // API call explanation:
  // We request JSON containing a "results" array with image/gif metadata.
  const res = await fetch(url, { method: "GET" });

  if(!res.ok){
    // Failed API call handling
    throw new Error(`API request failed (${res.status})`);
  }

  const data = await res.json();

  if(!data || !Array.isArray(data.results)){
    throw new Error("Unexpected API response format.");
  }

  return data.results;
}

/* ==========================
   DOM FUNCTIONS
   ========================== */

/**
 * Populate the category <select> from our category list.
 */
function fillCategorySelect(){
  categorySelect.innerHTML = "";
  for(const cat of CATEGORIES){
    const opt = document.createElement("option");
    opt.value = cat.name;
    opt.textContent = `${cat.name} (${cat.type})`;
    categorySelect.appendChild(opt);
  }
}

/**
 * Create a single result card element.
 * DOM manipulation explanation:
 * We build a card with:
 * - media (img/gif)
 * - badge (category)
 * - metadata (artist/anime)
 * - favorite button (localStorage)
 */
function createCard(result, category){
  const card = document.createElement("article");
  card.className = "card";

  const media = document.createElement("div");
  media.className = "media";

  const img = document.createElement("img");
  img.loading = "lazy";
  img.src = result.url;
  img.alt = `Result from ${category}`;

  const badge = document.createElement("div");
  badge.className = "badge";
  badge.textContent = category;

  media.appendChild(img);
  media.appendChild(badge);

  const body = document.createElement("div");
  body.className = "card-body";

  // Determine what metadata is available:
  // Images often have artist_name / artist_href / source_url
  // GIFs often include anime_name (based on docs examples)
  const meta = document.createElement("div");
  meta.className = "meta";

  const parts = [];

  if(result.anime_name){
    parts.push(`<b>Anime:</b> ${escapeHtml(result.anime_name)}`);
  }

  if(result.artist_name){
    const name = escapeHtml(result.artist_name);
    if(result.artist_href){
      parts.push(`<b>Artist:</b> <a href="${escapeHtml(result.artist_href)}" target="_blank" rel="noreferrer">${name}</a>`);
    }else{
      parts.push(`<b>Artist:</b> ${name}`);
    }
  }

  if(result.source_url){
    parts.push(`<b>Source:</b> <a href="${escapeHtml(result.source_url)}" target="_blank" rel="noreferrer">open</a>`);
  }

  // If nothing exists, still show something (so the card isn't empty)
  if(parts.length === 0){
    parts.push(`<b>Info:</b> (no extra metadata provided)`);
  }

  meta.innerHTML = parts.join("<br/>");

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const favBtn = document.createElement("button");
  favBtn.className = "smallbtn";
  favBtn.type = "button";

  const favored = isFavorited(result.url);
  favBtn.textContent = favored ? "Favorited" : "Favorite";

  favBtn.addEventListener("click", () => {
    if(isFavorited(result.url)){
      // remove
      favorites = favorites.filter(f => f.url !== result.url);
    }else{
      // store only fields we use in the UI (rubric: "only parts used")
      favorites.push({
        url: result.url,
        category,
        anime_name: result.anime_name || "",
        artist_name: result.artist_name || "",
        artist_href: result.artist_href || "",
        source_url: result.source_url || ""
      });
    }
    saveFavorites();
    updateFavCount();

    // Update UI immediately
    favBtn.textContent = isFavorited(result.url) ? "Favorited" : "Favorite";

    // If viewing favorites and unfavorited, re-render favorites list
    if(viewFavorites){
      renderFavorites();
    }
  });

  const openBtn = document.createElement("a");
  openBtn.className = "smallbtn";
  openBtn.href = result.url;
  openBtn.target = "_blank";
  openBtn.rel = "noreferrer";
  openBtn.textContent = "Open";

  actions.appendChild(favBtn);
  actions.appendChild(openBtn);

  body.appendChild(meta);
  body.appendChild(actions);

  card.appendChild(media);
  card.appendChild(body);

  return card;
}

/**
 * Render result cards into the grid.
 * - append=false: replace results
 * - append=true: append to existing results
 */
function renderResults(results, category, append = false){
  if(!append){
    resultsEl.innerHTML = "";
  }

  for(const r of results){
    resultsEl.appendChild(createCard(r, category));
  }

  // empty state toggle
  const hasAny = resultsEl.children.length > 0;
  emptyState.classList.toggle("hidden", hasAny);
}

/**
 * Render favorites from localStorage.
 */
function renderFavorites(){
  resultsEl.innerHTML = "";

  if(favorites.length === 0){
    emptyState.classList.remove("hidden");
    panelTitle.textContent = "Favorites";
    panelMeta.textContent = "No favorites saved yet.";
    return;
  }

  // Convert favorite entries into "result-like" objects for card rendering
  for(const f of favorites){
    resultsEl.appendChild(createCard(f, f.category));
  }

  emptyState.classList.add("hidden");
  panelTitle.textContent = "Favorites";
  panelMeta.textContent = `Saved items: ${favorites.length}`;
}

/**
 * Build the rubric-friendly docs as scrollable modal content.
 * Requirement: “api docs should be on a separate section like in a scrollable modal”
 */
function buildDocsHtml(){
  const exampleUrl = `${BASE_URL}/neko?amount=1`;

  return `
    <div class="docs">
      <h3>1) Base URL</h3>
      <p><code>${escapeHtml(BASE_URL)}</code></p>

      <h3>2) Endpoints (at least 3)</h3>
      <p>This API uses a single pattern endpoint where the <b>category</b> is part of the path:</p>
      <ul>
        <li><code>GET /{category}?amount=X</code> (category is a path parameter)</li>
      </ul>
      <p>Examples used in this project:</p>
      <ul>
        <li><code>GET /neko?amount=5</code></li>
        <li><code>GET /hug?amount=5</code></li>
        <li><code>GET /pat?amount=5</code></li>
      </ul>

      <h3>3) Required Parameters</h3>
      <ul>
        <li><b>Path parameter:</b> <code>category</code> (e.g., <code>neko</code>, <code>hug</code>, <code>pat</code>)</li>
        <li><b>Query parameter:</b> <code>amount</code> (number of results, <code>1 ≤ amount ≤ 20</code>)</li>
      </ul>

      <h3>4) Authentication</h3>
      <p><b>None.</b> This project uses public SFW endpoints with no API key / OAuth.</p>

      <h3>5) Sample JSON Response (only fields used in this UI)</h3>
      <p>We only display fields used by cards: <code>url</code>, <code>artist_name</code>, <code>artist_href</code>, <code>source_url</code>, <code>anime_name</code>.</p>
      <pre><code>{
  "results": [
    {
      "url": "https://nekos.best/api/v2/neko/....png",
      "artist_name": "Artist Name",
      "artist_href": "https://....",
      "source_url": "https://...."
    }
  ]
}</code></pre>
      <p>GIF-style entries may include <code>anime_name</code>:</p>
      <pre><code>{
  "results": [
    {
      "url": "https://nekos.best/api/v2/hug/....gif",
      "anime_name": "Anime Title"
    }
  ]
}</code></pre>

      <h3>6) Fetch the Data (JavaScript)</h3>
      <p>This project uses <code>fetch()</code> + <code>async/await</code> in <code>fetchNekoResults()</code>. URL example:</p>
      <p><code>${escapeHtml(exampleUrl)}</code></p>

      <h3>7) Display in HTML (DOM)</h3>
      <ul>
        <li><b>Cards</b> (each result becomes a card)</li>
        <li><b>Grid gallery</b> (responsive)</li>
        <li><b>Images/GIFs</b> displayed inside each card</li>
      </ul>

      <h3>8) Error Handling</h3>
      <ul>
        <li>No results found (unknown category)</li>
        <li>Invalid input (empty / invalid characters)</li>
        <li>Failed API call (network or HTTP error)</li>
        <li>Loading message + spinner</li>
      </ul>

      <h3>9) Input Validation</h3>
      <ul>
        <li>Auto-trim whitespace</li>
        <li>Reject empty input</li>
        <li>Reject invalid characters (only letters a-z for categories)</li>
        <li>Disable controls while loading</li>
      </ul>

      <h3>10) Loading State</h3>
      <p>Shows a spinner + “Loading…” while fetching; controls are disabled until completion.</p>

      <h3>11) Responsive Design</h3>
      <p>Navbar collapses to stacked layout on smaller screens; results grid shifts 4 → 3 → 2 → 1 columns.</p>

      <h3>Bonus Features Implemented</h3>
      <ul>
        <li><b>Favorites</b> using <code>localStorage</code></li>
        <li><b>Load more</b> button (appends results)</li>
        <li><b>Theme toggle</b> (night peach)</li>
      </ul>
    </div>
  `;
}

/* ==========================
   SEARCH / SUGGESTIONS
   ========================== */

/**
 * Get matching categories by query (search bar requirement).
 * We treat "search" as searching the category list (since the API is random by category).
 */
function getMatches(query){
  const q = query.toLowerCase().trim();
  if(!q) return [];
  return CATEGORIES.filter(c => c.name.includes(q)).slice(0, 10);
}

/**
 * Show suggestions dropdown (custom CSS dropdown).
 */
function openSuggestions(items){
  if(items.length === 0){
    suggestionsEl.classList.remove("open");
    suggestionsEl.innerHTML = "";
    return;
  }

  suggestionsEl.innerHTML = "";
  for(const it of items){
    const row = document.createElement("div");
    row.className = "sugg-item";
    row.setAttribute("role", "option");

    const left = document.createElement("div");
    left.className = "sugg-name";
    left.textContent = it.name;

    const right = document.createElement("div");
    right.className = "sugg-type";
    right.textContent = it.type;

    row.appendChild(left);
    row.appendChild(right);

    // Clicking a suggestion sets the category select
    row.addEventListener("click", () => {
      categorySelect.value = it.name;
      searchInput.value = it.name;
      suggestionsEl.classList.remove("open");
      suggestionsEl.innerHTML = "";
    });

    suggestionsEl.appendChild(row);
  }

  suggestionsEl.classList.add("open");
}

/* ==========================
   APP ACTIONS
   ========================== */

/**
 * Validate inputs and return normalized category + amount.
 * Requirement: empty fields, invalid characters, trim whitespace.
 */
function readInputs(){
  const rawSearch = searchInput.value.trim().toLowerCase();
  const selectedCategory = categorySelect.value;
  const category = rawSearch || selectedCategory; // search can override

  if(!category){
    throw new Error("Please enter or select a category.");
  }

  if(!isValidCategoryText(category)){
    throw new Error("Invalid category. Use letters only (a-z). Example: neko, hug, pat.");
  }

  const exists = CATEGORIES.some(c => c.name === category);
  if(!exists){
    // Requirement: "No results found"
    throw new Error(`No results found: "${category}" is not in the available category list.`);
  }

  const amount = clamp(Number(amountSelect.value) || 5, MIN_AMOUNT, MAX_AMOUNT);
  return { category, amount };
}

/**
 * Fetch and render results (replace or append).
 */
async function doFetch({ append }){
  clearError();

  // If user is in favorites view, switch back to live view before fetching
  if(viewFavorites){
    viewFavorites = false;
    favoritesBtn.setAttribute("aria-pressed", "false");
  }

  let input;
  try{
    input = readInputs();
  }catch(err){
    showError(err.message || "Invalid input.");
    return;
  }

  // remember last fetch for "load more"
  lastFetch = { category: input.category, amount: input.amount };

  setLoading(true, `Loading ${input.amount} from "${input.category}"…`);

  try{
    const results = await fetchNekoResults(input.category, input.amount);

    // If API returns empty (rare), treat as "no results"
    if(results.length === 0){
      showError("No results returned by API.");
      renderResults([], input.category, false);
      return;
    }

    renderResults(results, input.category, append);
    panelTitle.textContent = `Results — ${input.category}`;
    panelMeta.textContent = `Showing ${resultsEl.children.length} card(s). Amount per request: ${input.amount}.`;
  }catch(err){
    // Requirement: Failed API call
    showError(err.message || "Failed API call.");
  }finally{
    setLoading(false);
  }
}

/**
 * Pick a random category and fetch.
 */
function doRandom(){
  const pick = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];
  categorySelect.value = pick.name;
  searchInput.value = pick.name;
  doFetch({ append: false });
}

/**
 * Toggle favorites view.
 */
function toggleFavorites(){
  viewFavorites = !viewFavorites;
  favoritesBtn.setAttribute("aria-pressed", String(viewFavorites));

  clearError();

  if(viewFavorites){
    // show favorites only
    renderFavorites();
  }else{
    // go back to live mode; keep existing results if any, otherwise show empty
    if(resultsEl.children.length === 0){
      emptyState.classList.remove("hidden");
      panelTitle.textContent = "Latest results";
      panelMeta.textContent = "";
    }else{
      panelTitle.textContent = "Latest results";
      panelMeta.textContent = "";
    }
  }
}

/**
 * Theme toggle (optional but recommended).
 */
function toggleTheme(){
  const night = document.body.getAttribute("data-theme") === "night";
  if(night){
    document.body.removeAttribute("data-theme");
    themeBtn.setAttribute("aria-pressed", "false");
  }else{
    document.body.setAttribute("data-theme", "night");
    themeBtn.setAttribute("aria-pressed", "true");
  }
}

/* ==========================
   MODAL (API DOCS)
   ========================== */

function openModal(){
  docsBody.innerHTML = buildDocsHtml();
  modalOverlay.classList.remove("hidden");
}
function closeModal(){
  modalOverlay.classList.add("hidden");
}

/* ==========================
   EVENT WIRING
   ========================== */

function wireEvents(){
  fetchBtn.addEventListener("click", () => doFetch({ append: false }));

  loadMoreBtn.addEventListener("click", () => {
    // Load more uses the same category/amount and appends
    // Requirement: Pagination/Load more (bonus)
    searchInput.value = lastFetch.category;
    categorySelect.value = lastFetch.category;
    amountSelect.value = String(lastFetch.amount);
    doFetch({ append: true });
  });

  randomBtn.addEventListener("click", doRandom);

  favoritesBtn.addEventListener("click", toggleFavorites);

  docsBtn.addEventListener("click", openModal);
  closeModalBtn.addEventListener("click", closeModal);

  // close when clicking outside modal
  modalOverlay.addEventListener("click", (e) => {
    if(e.target === modalOverlay) closeModal();
  });

  // close on ESC
  document.addEventListener("keydown", (e) => {
    if(e.key === "Escape" && !modalOverlay.classList.contains("hidden")){
      closeModal();
    }
  });

  themeBtn.addEventListener("click", toggleTheme);

  // Search suggestions
  searchInput.addEventListener("input", () => {
    const q = searchInput.value;
    const matches = getMatches(q);
    openSuggestions(matches);
  });

  // Press Enter in search => fetch
  searchInput.addEventListener("keydown", (e) => {
    if(e.key === "Enter"){
      suggestionsEl.classList.remove("open");
      suggestionsEl.innerHTML = "";
      doFetch({ append: false });
    }
  });

  // Click anywhere else closes suggestions dropdown
  document.addEventListener("click", (e) => {
    const within = e.target === searchInput || suggestionsEl.contains(e.target);
    if(!within){
      suggestionsEl.classList.remove("open");
      suggestionsEl.innerHTML = "";
    }
  });

  // Changing category updates search box (keeps UI consistent)
  categorySelect.addEventListener("change", () => {
    searchInput.value = categorySelect.value;
  });
}

/* ==========================
   INIT
   ========================== */

function init(){
  fillCategorySelect();
  updateFavCount();

  // Default: neko so user sees something quickly (boot-up content)
  categorySelect.value = "neko";
  searchInput.value = "neko";

  // Render empty state first
  emptyState.classList.remove("hidden");
  resultsEl.innerHTML = "";

  // Build modal content once (will refresh when opened too)
  docsBody.innerHTML = buildDocsHtml();

  wireEvents();

  // Auto-fetch on boot so the UI is not empty
  doFetch({ append: false });
}

init();
