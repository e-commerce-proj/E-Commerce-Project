/* ==========================================================================
   cart.js – cart page (Lab 5, Part A + Lab 6 "Proceed to Checkout")
   The cart helpers (getCart, saveCart, updateQuantity, …) are in app.js.
   ========================================================================== */

function renderCart() {
    const cart = getCart();
    const container = document.getElementById("cart-items");
    const checkoutBtn = document.getElementById("checkout-btn");

    document.getElementById("item-count").textContent =
        cart.reduce((sum, item) => sum + item.quantity, 0);
    document.getElementById("subtotal").textContent = cartSubtotal(cart).toFixed(2);
    checkoutBtn.disabled = cart.length === 0;
    document.getElementById("clear-cart").classList.toggle("hidden", cart.length === 0);

    if (cart.length === 0) {
        container.innerHTML = `
            <div class="empty" style="border:none">
                <p>Your cart is empty.</p>
                <a class="btn" href="products.html">Browse products</a>
            </div>`;
        return;
    }

    container.innerHTML = cart.map(item => `
        <div class="cart-item">
            <div>
                <div class="name"><a href="product-detail.html?id=${item.product_id}">${escapeHtml(item.name)}</a></div>
                <div class="muted small">${formatAED(item.price)} each${item.stock <= 5 ? ` · only ${item.stock} left` : ""}</div>
            </div>
            <div class="line-total">${formatAED(item.price * item.quantity)}</div>
            <div class="controls">
                <label class="small" style="margin:0" for="qty-${item.product_id}">Qty</label>
                <input type="number" id="qty-${item.product_id}" class="qty-input"
                       data-id="${item.product_id}" min="1" max="${item.stock}" value="${item.quantity}">
                <button class="btn btn-sm btn-ghost remove-btn" data-id="${item.product_id}">Remove</button>
            </div>
        </div>`).join("");
}

// Quantity changes and Remove buttons (event delegation instead of inline onclick)
document.getElementById("cart-items").addEventListener("change", e => {
    if (!e.target.classList.contains("qty-input")) return;
    const id = Number(e.target.dataset.id);
    const item = getCart().find(i => i.product_id === id);
    if (item && Number(e.target.value) > item.stock) {
        showToast(`Only ${item.stock} in stock.`, true);
    }
    updateQuantity(id, e.target.value);
    renderCart();
});

document.getElementById("cart-items").addEventListener("click", e => {
    const btn = e.target.closest(".remove-btn");
    if (!btn) return;
    removeFromCart(Number(btn.dataset.id));
    renderCart();
});

document.getElementById("clear-cart").addEventListener("click", () => {
    if (confirm("Remove everything from your cart?")) {
        saveCart([]);
        renderCart();
    }
});

// Lab 6: go to checkout only if the cart has items
document.getElementById("checkout-btn").addEventListener("click", () => {
    if (getCart().length === 0) {
        showToast("Your cart is empty.", true);
        return;
    }
    location.href = "checkout.html";
});

// Prices and stock may have changed since the item was added – refresh them from Supabase.
async function refreshCartFromDatabase() {
    const cart = getCart();
    if (!cart.length || !SUPABASE_CONFIGURED) return;

    const { data, error } = await supabaseClient
        .from("product")
        .select("product_id, name, price, stock")
        .in("product_id", cart.map(i => i.product_id));
    if (error) return;

    const notes = [];
    const updated = [];
    for (const item of cart) {
        const fresh = data.find(p => p.product_id === item.product_id);
        if (!fresh) { notes.push(`“${item.name}” is no longer sold and was removed.`); continue; }
        if (fresh.stock <= 0) { notes.push(`“${fresh.name}” is now out of stock and was removed.`); continue; }
        if (Number(fresh.price) !== item.price) notes.push(`The price of “${fresh.name}” changed to ${formatAED(fresh.price)}.`);
        let quantity = item.quantity;
        if (quantity > fresh.stock) {
            quantity = fresh.stock;
            notes.push(`Only ${fresh.stock} of “${fresh.name}” left – quantity adjusted.`);
        }
        updated.push({ ...item, name: fresh.name, price: Number(fresh.price), stock: fresh.stock, quantity });
    }
    saveCart(updated);
    if (notes.length) {
        document.getElementById("cart-notice").innerHTML =
            `<div class="alert alert-warn">${notes.map(escapeHtml).join("<br>")}</div>`;
    }
    renderCart();
}

renderCart();
refreshCartFromDatabase();
