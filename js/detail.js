/* ==========================================================================
   detail.js – one product, read from the URL: product-detail.html?id=5 (Lab 4, Step 5)
   ========================================================================== */

const productId = Number(new URLSearchParams(location.search).get("id"));

async function loadProduct() {
    const detail = document.getElementById("detail");
    if (!SUPABASE_CONFIGURED) { detail.innerHTML = notConfiguredHtml(); return; }

    if (!Number.isInteger(productId) || productId <= 0) {
        detail.innerHTML = `<div class="empty">Product ID is missing from the URL. <a href="products.html">Back to the shop</a></div>`;
        return;
    }

    const { data: product, error } = await supabaseClient
        .from("product")
        .select("*, category(category_name)")
        .eq("product_id", productId)
        .maybeSingle();

    if (error) {
        console.error("Supabase error:", error);
        detail.innerHTML = `<div class="empty">Error loading product details.</div>`;
        return;
    }
    if (!product) {
        detail.innerHTML = `<div class="empty">Product not found. <a href="products.html">Back to the shop</a></div>`;
        return;
    }

    productCache.set(product.product_id, product);
    document.title = `${product.name} – CampusShelf`;
    const categoryName = product.category?.category_name || "";
    const maxQty = Math.max(product.stock, 1);

    detail.innerHTML = `
        <nav class="breadcrumb">
            <a href="products.html">Shop</a> /
            <a href="products.html?category=${product.category_id}">${escapeHtml(categoryName)}</a> /
            ${escapeHtml(product.name)}
        </nav>
        <div class="detail">
            ${coverHtml(product)}
            <div class="detail-info">
                <span class="product-cat">${escapeHtml(categoryName)}</span>
                <h1>${escapeHtml(product.name)}</h1>
                <p class="price">${formatAED(product.price)}</p>
                <p>${stockBadge(product.stock)} <span class="muted small">${product.stock} available</span></p>
                <p>${escapeHtml(product.description || "No description yet.")}</p>

                <div class="detail-buy">
                    <label for="qty" class="small" style="margin:0">Qty</label>
                    <input type="number" id="qty" min="1" max="${maxQty}" value="1" ${product.stock <= 0 ? "disabled" : ""}>
                    <button class="btn" id="add-btn" ${product.stock <= 0 ? "disabled" : ""}>Add to cart</button>
                    <a class="btn btn-ghost" href="cart.html">View cart</a>
                </div>
            </div>
        </div>`;

    document.getElementById("add-btn").addEventListener("click", () => {
        const qty = parseInt(document.getElementById("qty").value, 10);
        if (!qty || qty < 1) {
            showToast("Enter a quantity of 1 or more.", true);
            return;
        }
        addToCart(product, qty);
    });

    loadRelated(product);
}

// Up to 4 other products from the same category
async function loadRelated(product) {
    const { data } = await supabaseClient
        .from("product")
        .select("*, category(category_name)")
        .eq("category_id", product.category_id)
        .neq("product_id", product.product_id)
        .limit(4);

    if (data && data.length) {
        document.getElementById("related-products").innerHTML = data.map(productCardHtml).join("");
        document.getElementById("related-section").classList.remove("hidden");
    }
}

loadProduct();
