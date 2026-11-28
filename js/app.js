/* ==========================================================================
   app.js – shared code loaded on EVERY page (after supabase.js)
     • small helpers (escaping, money format, toast messages)
     • shopping cart in localStorage (Lab 5, Part A)
     • login state, logout, requireLogin, admin check (Lab 5, Part B)
     • header / footer and the product card used on several pages
   ========================================================================== */


/* --------------------------------------------------------------------------
   1. Helpers
   -------------------------------------------------------------------------- */

// Turn text into safe HTML. Every value that comes from the database or from a
// user goes through this before it is put into innerHTML (prevents XSS – Lab 10).
function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

function formatAED(amount) {
    return "AED " + Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function formatDate(value) {
    return new Date(value).toLocaleDateString("en-GB", {
        day: "numeric", month: "short", year: "numeric"
    });
}

// Small message at the bottom of the screen (nicer than alert()).
function showToast(message, isError = false) {
    let toast = document.getElementById("toast");
    if (!toast) {
        toast = document.createElement("div");
        toast.id = "toast";
        toast.className = "toast";
        toast.setAttribute("role", "status");
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.toggle("error", isError);
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 2800);
}

// Show a message box inside an element, e.g. showAlert("form-msg", "Saved", "ok")
function showAlert(elementId, message, type = "error") {
    const box = document.getElementById(elementId);
    if (!box) return;
    if (!message) {
        box.innerHTML = "";
        return;
    }
    box.innerHTML = `<div class="alert alert-${type}">${escapeHtml(message)}</div>`;
}

// Message shown instead of data while js/supabase.js still has placeholder keys.
function notConfiguredHtml() {
    return `<div class="empty">The store isn't connected to a database yet.<br>
            Add your Supabase URL and key to <code>js/supabase.js</code>.</div>`;
}

// Only allow redirects to pages of this website (no open redirect to other sites).
function safeNextPage(value, fallback = "index.html") {
    return /^[a-z0-9-]+\.html(\?[a-z0-9=&_-]*)?$/i.test(value || "") ? value : fallback;
}


/* --------------------------------------------------------------------------
   2. Shopping cart – stored in localStorage (Lab 5, Part A)
      Each item: { product_id, name, price, stock, quantity }
   -------------------------------------------------------------------------- */
function getCart() {
    try {
        const cart = JSON.parse(localStorage.getItem("cart") || "[]");
        return Array.isArray(cart) ? cart : [];
    } catch {
        return [];
    }
}

function saveCart(cart) {
    localStorage.setItem("cart", JSON.stringify(cart));
    updateCartCount();
}

function addToCart(product, quantity = 1) {
    const cart = getCart();
    const productId = product.product_id;
    const existing = cart.find(item => item.product_id === productId);
    const alreadyInCart = existing ? existing.quantity : 0;

    if (product.stock <= 0) {
        showToast("Sorry, this item is out of stock.", true);
        return false;
    }
    if (alreadyInCart + quantity > product.stock) {
        showToast(`Only ${product.stock} in stock.`, true);
        return false;
    }

    if (existing) {
        existing.quantity += quantity;
        existing.price = Number(product.price);
        existing.stock = product.stock;
    } else {
        cart.push({
            product_id: productId,
            name: product.name,
            price: Number(product.price),
            stock: product.stock,
            quantity: quantity
        });
    }
    saveCart(cart);
    showToast(`“${product.name}” added to cart`);
    return true;
}

function updateQuantity(productId, quantity) {
    const newQuantity = parseInt(quantity, 10);
    if (isNaN(newQuantity)) return;
    if (newQuantity <= 0) return removeFromCart(productId);

    const cart = getCart();
    const item = cart.find(p => p.product_id === productId);
    if (!item) return;
    item.quantity = Math.min(newQuantity, item.stock ?? newQuantity);
    saveCart(cart);
}

function removeFromCart(productId) {
    saveCart(getCart().filter(item => item.product_id !== productId));
}

function cartSubtotal(cart = getCart()) {
    return cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

function updateCartCount() {
    const badge = document.getElementById("cart-count");
    if (!badge) return;
    const count = getCart().reduce((sum, item) => sum + item.quantity, 0);
    badge.textContent = count;
    badge.classList.toggle("hidden", count === 0);
}


/* --------------------------------------------------------------------------
   3. Authentication helpers (Lab 5, Part B)
   -------------------------------------------------------------------------- */
async function getCurrentUser() {
    if (!SUPABASE_CONFIGURED) return null;
    const { data: { session } } = await supabaseClient.auth.getSession();
    return session ? session.user : null;
}

// The logged-in person's row from the customers table (name, is_admin, …)
let cachedProfile;
async function getCustomerProfile() {
    if (cachedProfile !== undefined) return cachedProfile;
    const user = await getCurrentUser();
    if (!user) return (cachedProfile = null);

    const { data } = await supabaseClient
        .from("customers")
        .select("customer_id, name, email, is_admin")
        .eq("auth_user_id", user.id)
        .maybeSingle();
    return (cachedProfile = data);
}

// Send visitors to login.html if they are not logged in.
async function requireLogin() {
    const user = await getCurrentUser();
    if (!user) {
        const here = location.pathname.split("/").pop() || "index.html";
        location.href = "login.html?next=" + encodeURIComponent(here + location.search);
        return null;
    }
    return user;
}

// Admin pages: must be logged in AND have customers.is_admin = true.
// (This only hides the page – the real protection is the RLS policies.)
async function requireAdmin() {
    const user = await requireLogin();
    if (!user) return null;
    const profile = await getCustomerProfile();
    if (!profile || !profile.is_admin) {
        document.querySelector("main").innerHTML = `
            <div class="container page">
                <div class="empty">
                    <h2>Admins only</h2>
                    <p>Your account doesn't have admin access.</p>
                    <a class="btn" href="index.html">Back to the shop</a>
                </div>
            </div>`;
        return null;
    }
    return profile;
}

async function logout() {
    const { error } = await supabaseClient.auth.signOut();
    if (error) {
        showToast(error.message, true);
        return;
    }
    location.href = "index.html";
}


/* --------------------------------------------------------------------------
   4. Header and footer (same on every page)
   -------------------------------------------------------------------------- */
function renderHeader() {
    const slot = document.getElementById("site-header");
    if (!slot) return;
    const page = document.body.dataset.page || "";
    const link = (href, label, key) =>
        `<a href="${href}" class="${page === key ? "active" : ""}">${label}</a>`;

    slot.outerHTML = `
        ${SUPABASE_CONFIGURED ? "" : `
        <div class="setup-banner">
            <div class="container">
                Setup needed: put your Supabase Project URL and anon key in <code>js/supabase.js</code>,
                then run <code>database/database.sql</code> in the Supabase SQL Editor.
            </div>
        </div>`}
        <header class="site-header">
            <div class="container header-inner">
                <a class="logo" href="index.html"><span class="logo-mark" aria-hidden="true">📚</span>CampusShelf</a>
                <button class="nav-toggle" id="nav-toggle" aria-label="Open menu" aria-expanded="false">Menu</button>
                <nav class="main-nav" id="main-nav">
                    ${link("index.html", "Home", "home")}
                    ${link("products.html", "Shop", "products")}
                    ${link("about.html", "About", "about")}
                    <span id="member-links" style="display:contents"></span>
                    ${link("cart.html", 'Cart<span class="cart-count hidden" id="cart-count">0</span>', "cart")}
                    <span class="auth-slot" id="auth-nav-slot"></span>
                </nav>
            </div>
        </header>`;

    document.getElementById("nav-toggle").addEventListener("click", e => {
        const nav = document.getElementById("main-nav");
        const open = nav.classList.toggle("open");
        e.currentTarget.setAttribute("aria-expanded", open);
    });
    updateCartCount();
}

async function updateNavForAuth() {
    const navSlot = document.getElementById("auth-nav-slot");
    const memberLinks = document.getElementById("member-links");
    if (!navSlot) return;
    const page = document.body.dataset.page || "";
    const cls = key => (page === key ? "active" : "");

    const user = await getCurrentUser();
    if (!user) {
        navSlot.innerHTML = `
            <a href="login.html" class="${cls("login")}">Log in</a>
            <a href="register.html" class="${cls("register")}">Register</a>`;
        return;
    }

    const profile = await getCustomerProfile();
    const name = profile?.name || user.email;

    memberLinks.innerHTML =
        `<a href="my-orders.html" class="${cls("orders")}">My Orders</a>` +
        (profile?.is_admin
            ? `<a href="admin.html" class="${cls("admin")}">Admin</a>
               <a href="dashboard.html" class="${cls("dashboard")}">Dashboard</a>`
            : "");

    navSlot.innerHTML = `
        <span class="who">Hi, ${escapeHtml(name)}</span>
        <a href="#" id="logout-link">Log out</a>`;
    document.getElementById("logout-link").addEventListener("click", e => {
        e.preventDefault();
        logout();
    });
}

function renderFooter() {
    const slot = document.getElementById("site-footer");
    if (!slot) return;
    slot.outerHTML = `
        <footer class="site-footer">
            <div class="container">
                <span>&copy; ${new Date().getFullYear()} CampusShelf – University Bookstore (INT424 project)</span>
                <span>Built with HTML, CSS, JavaScript &amp; Supabase</span>
            </div>
        </footer>`;
}


/* --------------------------------------------------------------------------
   5. Product card (used by home, products and smart search)
   -------------------------------------------------------------------------- */
function stockBadge(stock) {
    if (stock <= 0) return `<span class="badge badge-out">Out of stock</span>`;
    if (stock <= 5) return `<span class="badge badge-low">Only ${stock} left</span>`;
    return `<span class="badge badge-ok">In stock</span>`;
}

// A product picture, or a generated "book cover" if there is no image_url.
function coverHtml(prod, showTitle = true) {
    const colour = "c" + (((prod.category_id || 1) - 1) % 5 + 1);
    const safeUrl = /^https:\/\//i.test(prod.image_url || "") ? prod.image_url : "";
    return `
        <div class="cover ${colour}">
            ${safeUrl
                ? `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(prod.name)}" loading="lazy">`
                : showTitle ? `<span class="cover-title">${escapeHtml(prod.name)}</span>` : ""}
        </div>`;
}

// Products loaded on the current page, so buttons can find them by id
// (instead of putting JSON.stringify(prod) inside onclick – see Lab 5 troubleshooting).
const productCache = new Map();

function productCardHtml(prod) {
    productCache.set(prod.product_id, prod);
    const category = prod.category?.category_name || "";
    return `
        <article class="product">
            <a href="product-detail.html?id=${prod.product_id}" tabindex="-1">${coverHtml(prod)}</a>
            <div class="product-body">
                <span class="product-cat">${escapeHtml(category)}</span>
                <h3><a href="product-detail.html?id=${prod.product_id}">${escapeHtml(prod.name)}</a></h3>
                <div class="product-meta">
                    <span class="price">${formatAED(prod.price)}</span>
                    ${stockBadge(prod.stock)}
                </div>
                <div class="product-actions">
                    <button class="btn btn-sm add-to-cart" data-id="${prod.product_id}" ${prod.stock <= 0 ? "disabled" : ""}>
                        Add to cart
                    </button>
                    <a class="btn btn-sm btn-ghost" href="product-detail.html?id=${prod.product_id}">Details</a>
                </div>
            </div>
        </article>`;
}

// One click listener for every "Add to cart" button on the page.
document.addEventListener("click", e => {
    const button = e.target.closest(".add-to-cart");
    if (!button) return;
    const product = productCache.get(Number(button.dataset.id));
    if (product) addToCart(product);
});


/* --------------------------------------------------------------------------
   6. Start-up on every page
   -------------------------------------------------------------------------- */
renderHeader();
renderFooter();
updateNavForAuth();

// Keep the cart badge correct if the cart changes in another tab.
window.addEventListener("storage", e => {
    if (e.key === "cart") updateCartCount();
});
