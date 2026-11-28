/* ==========================================================================
   checkout.js – Lab 6: validate the form, then INSERT into orders and order_items

   The database also protects the order (see the triggers in database.sql):
     • the order total starts at 0 and is recalculated from the items
     • each item's price is replaced with the real price from the product table
     • stock is checked and reduced; the insert fails if there isn't enough
   ========================================================================== */

const checkoutForm = document.getElementById("checkout-form");
const placeOrderBtn = document.getElementById("place-order-btn");

function renderCheckoutSummary() {
    const cart = getCart();
    document.getElementById("checkout-items").innerHTML = cart.map(item => `
        <div class="summary-row">
            <span>${escapeHtml(item.name)} × ${item.quantity}</span>
            <span>${formatAED(item.price * item.quantity)}</span>
        </div>`).join("");
    document.getElementById("checkout-total").textContent = formatAED(cartSubtotal(cart));
}

async function initCheckout() {
    const user = await requireLogin();      // Lab 5, Step 7
    if (!user) return;

    if (getCart().length === 0) {
        location.href = "cart.html";
        return;
    }
    renderCheckoutSummary();

    // Pre-fill the name from the customers table
    const profile = await getCustomerProfile();
    if (profile?.name) document.getElementById("name").value = profile.name;
}

// STEP 1: validate the form (Lab 6, Step 1)
checkoutForm.addEventListener("submit", async e => {
    e.preventDefault();
    showAlert("checkout-msg", "");

    const name = document.getElementById("name").value.trim();
    const address = document.getElementById("address").value.trim();
    const phone = document.getElementById("phone").value.trim();

    if (name.length < 2 || address.length < 5) {
        showAlert("checkout-msg", "Please enter your full name and a complete address.");
        return;
    }
    if (!/^\+?[0-9 ]{7,15}$/.test(phone)) {
        showAlert("checkout-msg", "Enter a valid phone number (7–15 digits).");
        return;
    }

    placeOrderBtn.disabled = true;
    placeOrderBtn.textContent = "Placing order…";
    await placeOrder(name, address, phone);
    placeOrderBtn.disabled = false;
    placeOrderBtn.textContent = "Place Order";
});

// STEP 2: create the order and its items (Lab 6, Step 2)
async function placeOrder(name, address, phone) {
    const user = await getCurrentUser();
    if (!user) {
        location.href = "login.html?next=checkout.html";
        return;
    }

    const cart = getCart();
    if (cart.length === 0) {
        showAlert("checkout-msg", "Your cart is empty.");
        return;
    }

    // INSERT INTO orders … RETURNING *
    const { data: order, error } = await supabaseClient
        .from("orders")
        .insert([{
            customer_id: user.id,
            status: "Paid",
            total: cartSubtotal(cart),        // replaced by the database trigger
            shipping_name: name,
            shipping_address: address,
            phone: phone
        }])
        .select()
        .single();

    if (error) {
        console.error(error);
        showAlert("checkout-msg", "Could not place order: " + error.message);
        return;
    }

    // INSERT INTO order_items (one row per cart item, in one request)
    const items = cart.map(item => ({
        order_id: order.order_id,
        product_id: item.product_id,
        quantity: item.quantity,
        price: item.price                     // replaced by the real price in the database
    }));

    const { error: itemsError } = await supabaseClient
        .from("order_items")
        .insert(items);

    if (itemsError) {
        console.error(itemsError);
        // All items are inserted together, so none were saved. Cancel the empty order.
        await supabaseClient.from("orders").update({ status: "Cancelled" }).eq("order_id", order.order_id);
        showAlert("checkout-msg", itemsError.message.startsWith("Not enough stock")
            ? itemsError.message + ". Please update your cart."
            : "Could not save the order items: " + itemsError.message);
        return;
    }

    // Success: clear the cart and show the confirmation page
    localStorage.removeItem("cart");
    location.href = `order-confirmation.html?id=${order.order_id}`;
}

initCheckout();
