/* ==========================================================================
   confirmation.js – Lab 6, Step 4
   RLS only returns the order if it belongs to the logged-in user, so changing
   ?id= in the URL to someone else's order shows "Order not found".
   ========================================================================== */

const orderId = new URLSearchParams(location.search).get("id");

async function loadConfirmation() {
    const user = await requireLogin();
    if (!user) return;

    const itemsBox = document.getElementById("items");
    if (!/^\d+$/.test(orderId || "")) {
        itemsBox.innerHTML = `<div class="empty">No order number in the link.</div>`;
        return;
    }

    // Order + its items + product names in one request
    const { data: order, error } = await supabaseClient
        .from("orders")
        .select("*, order_items(quantity, price, product(name))")
        .eq("order_id", orderId)
        .maybeSingle();

    if (error || !order) {
        itemsBox.innerHTML = `<div class="empty">Order not found.</div>`;
        return;
    }

    document.getElementById("order-number").textContent = "#" + order.order_id;
    document.getElementById("invoice-link").href = "invoice.html?id=" + order.order_id;
    document.getElementById("order-status").innerHTML =
        `<span class="badge status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>`;

    itemsBox.innerHTML = order.order_items.map(item => `
        <div class="summary-row">
            <span>${escapeHtml(item.product?.name)} × ${item.quantity}</span>
            <span>${formatAED(item.price * item.quantity)}</span>
        </div>`).join("");

    document.getElementById("order-total").textContent = formatAED(order.total);
    document.getElementById("ship-to").textContent =
        `Ships to ${order.shipping_name}, ${order.shipping_address} · ${order.phone}`;
}

loadConfirmation();
