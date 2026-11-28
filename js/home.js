/* ==========================================================================
   home.js – home page: category tiles + newest products (Lab 4)
   ========================================================================== */

// "Try:" example buttons fill the smart search box and submit it.
document.querySelectorAll(".try-chip").forEach(chip => {
    chip.addEventListener("click", () => {
        location.href = "products.html?q=" + encodeURIComponent(chip.dataset.q);
    });
});

async function loadCategoryTiles() {
    const box = document.getElementById("category-tiles");
    if (!SUPABASE_CONFIGURED) { box.innerHTML = notConfiguredHtml(); return; }

    // SELECT categories with the number of products in each (product(count))
    const { data, error } = await supabaseClient
        .from("category")
        .select("category_id, category_name, product(count)")
        .order("category_name");

    if (error) {
        box.innerHTML = `<div class="empty">Could not load categories: ${escapeHtml(error.message)}</div>`;
        return;
    }

    box.innerHTML = data.map(cat => `
        <a class="category-tile" href="products.html?category=${cat.category_id}">
            <strong>${escapeHtml(cat.category_name)}</strong>
            <span>${cat.product[0]?.count ?? 0} products</span>
        </a>`).join("");
}

async function loadFeatured() {
    const box = document.getElementById("featured-products");
    if (!SUPABASE_CONFIGURED) { box.innerHTML = notConfiguredHtml(); return; }

    // Newest 8 products that are in stock
    const { data, error } = await supabaseClient
        .from("product")
        .select("*, category(category_name)")
        .gt("stock", 0)
        .order("created_at", { ascending: false })
        .order("product_id", { ascending: false })
        .limit(8);

    if (error) {
        box.innerHTML = `<div class="empty">Could not load products: ${escapeHtml(error.message)}</div>`;
        return;
    }
    box.innerHTML = data.length
        ? data.map(productCardHtml).join("")
        : `<div class="empty">No products yet.</div>`;
}

loadCategoryTiles();
loadFeatured();
