/* ==========================================================================
   invoice.js – printable invoice for one order (invoice.html?id=…)
   SELECT orders + order_items + product names, and the customer's name.
   RLS decides who can see it:
     • "Customers can view their own orders" / "…their own order items"
       → a customer only gets their own orders, an admin gets every order
     • "Customers view own profile" → the customer's own row, or any row for an admin
   Someone else's order number in the link simply returns no row: "Invoice not found".
   ========================================================================== */

const invoiceOrderId = new URLSearchParams(location.search).get("id");

async function loadInvoice() {
    const user = await requireLogin();
    if (!user) return;

    const box = document.getElementById("invoice");
    if (!/^\d+$/.test(invoiceOrderId || "")) {
        box.innerHTML = `<div class="empty">No order number in the link.</div>`;
        return;
    }

    const { data: order, error } = await supabaseClient
        .from("orders")
        .select("order_id, order_date, status, total, customer_id, shipping_name, shipping_address, phone, " +
                "order_items(order_item_id, quantity, price, product(name))")
        .eq("order_id", invoiceOrderId)
        .maybeSingle();

    if (error || !order) {
        box.innerHTML = `<div class="empty">Invoice not found.</div>`;
        return;
    }

    // Admins come from the admin Orders tab, so send them back there
    const profile = await getCustomerProfile();
    if (profile?.is_admin && order.customer_id !== user.id) {
        document.getElementById("back-link").href = "admin.html";
        document.getElementById("back-link").textContent = "← Back to admin";
    }

    // Billed to: the customer's account name and email
    const { data: customer } = await supabaseClient
        .from("customers")
        .select("name, email")
        .eq("auth_user_id", order.customer_id)
        .maybeSingle();

    const items = [...order.order_items].sort((a, b) => a.order_item_id - b.order_item_id);
    const units = items.reduce((sum, i) => sum + i.quantity, 0);
    const invoiceNo = "INV-" + String(order.order_id).padStart(6, "0");
    const cancelled = order.status === "Cancelled";

    document.title = `Invoice ${invoiceNo} – CampusShelf`;
    box.classList.toggle("is-cancelled", cancelled);
    box.innerHTML = `
        <header class="invoice-top">
            <div class="invoice-brand">
                <img src="images/logo.svg" alt="" width="40" height="40">
                <div>
                    <strong>CampusShelf</strong>
                    <span class="muted small">University Bookstore</span>
                </div>
            </div>
            <div class="invoice-title">
                <h1>Invoice</h1>
                <span class="badge status-${escapeHtml(order.status)}">${escapeHtml(order.status)}</span>
            </div>
        </header>

        <div class="invoice-meta">
            <dl>
                <dt>Invoice number</dt><dd>${invoiceNo}</dd>
                <dt>Order number</dt><dd>#${order.order_id}</dd>
                <dt>Order date</dt><dd>${formatDate(order.order_date)}</dd>
                <dt>Payment</dt><dd>${cancelled ? "Order cancelled" : "Paid online (simulated)"}</dd>
            </dl>
            <div>
                <h2>Billed to</h2>
                <p>${escapeHtml(customer?.name || order.shipping_name || "—")}<br>
                   <span class="muted">${escapeHtml(customer?.email || "")}</span></p>
                <h2>Ship to</h2>
                <p>${escapeHtml(order.shipping_name)}<br>
                   ${escapeHtml(order.shipping_address)}<br>
                   <span class="muted">${escapeHtml(order.phone)}</span></p>
            </div>
        </div>

        <table class="invoice-table">
            <thead>
                <tr><th>#</th><th>Product</th><th class="num">Unit price</th><th class="num">Qty</th><th class="num">Amount</th></tr>
            </thead>
            <tbody>
                ${items.map((item, n) => `
                    <tr>
                        <td>${n + 1}</td>
                        <td>${escapeHtml(item.product?.name)}</td>
                        <td class="num">${formatAED(item.price)}</td>
                        <td class="num">${item.quantity}</td>
                        <td class="num">${formatAED(item.price * item.quantity)}</td>
                    </tr>`).join("")}
            </tbody>
        </table>

        <div class="invoice-totals">
            <div class="summary-row"><span>Items</span><span>${units}</span></div>
            <div class="summary-row total"><span>Total</span><span>${formatAED(order.total)}</span></div>
        </div>

        <p class="muted small invoice-note">
            Prices are taken from the database when the order is placed, and the total is calculated by the database.
            Thank you for shopping at CampusShelf.
        </p>`;

    document.getElementById("print-btn").disabled = false;
}

document.getElementById("print-btn").addEventListener("click", () => window.print());

loadInvoice();
