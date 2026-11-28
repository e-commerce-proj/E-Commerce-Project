/* ==========================================================================
   products.js – product catalogue (Labs 2, 4)
     • categories loaded from the category table
     • name search, category filter, in-stock filter and price sorting are all
       sent to Supabase as REST filters (ilike, eq, gt, order)
     • smart search (smart-search.js) runs when the smart box is used
   ========================================================================== */

let categories = [];
let currentCategory = "all";
let searchTerm = "";
let sortOrder = "name";
let inStockOnly = false;

const listEl = document.getElementById("product-list");
const countEl = document.getElementById("result-count");

function renderProducts(list) {
    if (list.length === 0) {
        listEl.innerHTML = `<div class="empty">No products found. Try a different search or category.</div>`;
        return;
    }
    listEl.innerHTML = list.map(productCardHtml).join("");
}

/* ---------- Categories (SELECT * FROM category) ---------- */
async function loadCategories() {
    const { data, error } = await supabaseClient
        .from("category")
        .select("category_id, category_name")
        .order("category_name");

    if (error) {
        console.error(error);
        return;
    }
    categories = data;

    const bar = document.getElementById("category-bar");
    bar.innerHTML =
        `<button class="category-btn" data-category="all">All</button>` +
        data.map(c => `<button class="category-btn" data-category="${c.category_id}">${escapeHtml(c.category_name)}</button>`).join("");

    bar.querySelectorAll(".category-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            currentCategory = btn.dataset.category;
            markActiveCategory();
            loadProducts();
        });
    });
    markActiveCategory();
}

function markActiveCategory() {
    document.querySelectorAll(".category-btn").forEach(btn =>
        btn.classList.toggle("active", btn.dataset.category === String(currentCategory)));
}

/* ---------- Products with filters (SELECT … WHERE … ORDER BY …) ---------- */
let requestNumber = 0;

async function loadProducts() {
    const thisRequest = ++requestNumber;
    listEl.innerHTML = `<div class="loading">Loading products…</div>`;

    let query = supabaseClient
        .from("product")
        .select("*, category(category_name)");

    if (currentCategory !== "all") query = query.eq("category_id", Number(currentCategory));
    if (searchTerm) {
        // escape the characters that have a special meaning in LIKE patterns
        const safe = searchTerm.replace(/[%_\\]/g, ch => "\\" + ch);
        query = query.ilike("name", `%${safe}%`);
    }
    if (inStockOnly) query = query.gt("stock", 0);

    if (sortOrder === "low-high") query = query.order("price", { ascending: true });
    else if (sortOrder === "high-low") query = query.order("price", { ascending: false });
    else if (sortOrder === "newest") query = query.order("created_at", { ascending: false });
    else query = query.order("name", { ascending: true });

    const { data, error } = await query;

    if (thisRequest !== requestNumber) return;   // a newer search already started
    if (error) {
        console.error("Supabase error:", error);
        listEl.innerHTML = `<div class="empty">Could not load products: ${escapeHtml(error.message)}</div>`;
        countEl.textContent = "";
        return;
    }
    countEl.textContent = `${data.length} product${data.length === 1 ? "" : "s"}`;
    renderProducts(data);
}

/* ---------- Controls ---------- */
let searchTimer;
document.getElementById("search-box").addEventListener("input", e => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
        searchTerm = e.target.value.trim();
        loadProducts();
    }, 300);   // wait until the user stops typing
});

document.getElementById("sort-select").addEventListener("change", e => {
    sortOrder = e.target.value;
    loadProducts();
});

document.getElementById("in-stock-only").addEventListener("change", e => {
    inStockOnly = e.target.checked;
    loadProducts();
});

/* ---------- Smart search ---------- */
const smartInput = document.getElementById("smart-search");
const smartClear = document.getElementById("smart-clear");
const understoodEl = document.getElementById("smart-understood");
const browseControls = document.getElementById("browse-controls");

async function runSmartSearch(query) {
    if (query.trim().length < 3) {
        showToast("Type at least 3 characters.", true);
        return;
    }
    listEl.innerHTML = `<div class="loading">Searching…</div>`;
    browseControls.classList.add("hidden");
    smartClear.classList.remove("hidden");

    const { parsed, error, results } = await smartSearch(query, categories);
    understoodEl.innerHTML = describeParsedQuery(parsed);

    if (error) {
        listEl.innerHTML = `<div class="empty">Search failed: ${escapeHtml(error.message)}</div>`;
        return;
    }
    countEl.textContent = `${results.length} match${results.length === 1 ? "" : "es"} for “${query}”`;
    renderProducts(results);

    const url = new URL(location.href);
    url.searchParams.set("q", query);
    history.replaceState(null, "", url);
}

function clearSmartSearch() {
    smartInput.value = "";
    understoodEl.innerHTML = "";
    smartClear.classList.add("hidden");
    browseControls.classList.remove("hidden");
    const url = new URL(location.href);
    url.searchParams.delete("q");
    history.replaceState(null, "", url);
    loadProducts();
}

document.getElementById("smart-form").addEventListener("submit", e => {
    e.preventDefault();
    runSmartSearch(smartInput.value);
});
smartClear.addEventListener("click", clearSmartSearch);

/* ---------- Start ---------- */
async function initProductsPage() {
    if (!SUPABASE_CONFIGURED) {
        listEl.innerHTML = notConfiguredHtml();
        return;
    }
    const params = new URLSearchParams(location.search);
    if (params.get("category")) currentCategory = params.get("category");

    await loadCategories();

    if (params.get("q")) {
        smartInput.value = params.get("q");
        runSmartSearch(params.get("q"));
    } else {
        loadProducts();
    }
}

initProductsPage();
