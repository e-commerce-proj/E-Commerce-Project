/* ==========================================================================
   orders.js – "My Orders": SELECT own orders, UPDATE status to Cancelled
   RLS policies used:
     • "Customers can view their own orders"   (SELECT, auth.uid() = customer_id)
     • "Customers can cancel their own orders" (UPDATE, only Pending/Paid → Cancelled)
   ========================================================================== */

let currentUser = null;

async function loadMyOrders() {
    currentUser = await requireLogin();
    if (!currentUser) return;

    const box = document.getElementById("orders-list");
    const { data: orders, error } = await supabaseClient
        .from("orders")
        .select("order_id, order_date, status, total, order_items(quantity, price, product(name))")
        .eq("customer_id", currentUser.id)
        .order("order_date", { ascending: false });

    if (error) {
        box.innerHTML = `<div class="empty">Could not load orders: ${escapeHtml(error.message)}</div>`;
        return;
    }
    if (!orders.length) {
        box.innerHTML = `
            <div class="empty">
                <p>You haven't placed any orders yet.</p>
                <a class="btn" href="products.html">Start shopping</a>
            </div>`;
        return;
    }

    box.innerHTML = orders.map(order => {
        const canCancel = order.status === "Paid" || order.status === "Pending";
        return `
            <article class="order-card">
                <div class="order-head">
                    <div>
                        <h3>Order #${order.order_id}</h3>
                        <span class="muted small">${formatDate(order.order_date)}</span>
                    </div>
                    <span class="badge status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
                </div>
                <ul class="order-lines">
                    ${order.order_items.map(item => `
                        <li>
                            <span>${escapeHtml(item.product?.name)} × ${item.quantity}</span>
                            <span>${formatAED(item.price * item.quantity)}</span>
                        </li>`).join("")}
                </ul>
                <div class="order-foot">
                    <strong>Total: ${formatAED(order.total)}</strong>
                    <span class="order-actions">
                        <a class="btn btn-sm btn-ghost" href="invoice.html?id=${order.order_id}">View invoice</a>
                        ${canCancel
                            ? `<button class="btn btn-sm btn-outline cancel-btn" data-id="${order.order_id}">Cancel order</button>`
                            : ""}
                    </span>
                </div>
            </article>`;
    }).join("");
}

// UPDATE orders SET status = 'Cancelled' WHERE order_id = …
document.getElementById("orders-list").addEventListener("click", async e => {
    const btn = e.target.closest(".cancel-btn");
    if (!btn) return;
    const id = btn.dataset.id;
    if (!confirm(`Cancel order #${id}? This can't be undone.`)) return;

    btn.disabled = true;
    const { data, error } = await supabaseClient
        .from("orders")
        .update({ status: "Cancelled" })
        .eq("order_id", id)
        .select();

    if (error || !data.length) {
        // No rows returned = RLS did not allow it (e.g. the order was already shipped)
        showToast(error ? error.message : "This order can no longer be cancelled.", true);
        btn.disabled = false;
        return;
    }
    showToast(`Order #${id} cancelled.`);
    loadMyOrders();
});

loadMyOrders();
