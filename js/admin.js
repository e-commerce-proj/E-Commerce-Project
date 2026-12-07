/* ==========================================================================
   admin.js – all four REST operations on real tables (Part E)
     SELECT  product, category, orders, customers
     INSERT  product            (add product form)
     UPDATE  product            (edit product form)
     UPDATE  orders.status     (order status dropdown)
     DELETE  product            (delete button)

   Only works for customers with is_admin = true. Hiding the page is not the
   security – the RLS policies "Admins insert/update/delete products" and
   "Admins update order status" are. A normal user calling these same
   requests from the console gets an RLS error.
   ========================================================================== */

let adminProducts = [];
let adminCategories = [];
const STATUSES = ["Pending", "Paid", "Processing", "Shipped", "Delivered", "Cancelled"];

const form = document.getElementById("product-form");
const rowsEl = document.getElementById("product-rows");

/* ---------- Tabs ---------- */
document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t === tab));
        document.getElementById("products-tab").classList.toggle("hidden", tab.dataset.tab !== "products-tab");
        document.getElementById("orders-tab").classList.toggle("hidden", tab.dataset.tab !== "orders-tab");
        if (tab.dataset.tab === "orders-tab") loadOrders();
    });
});

/* ---------- SELECT products + categories ---------- */
async function loadAdminData() {
    const [cats, prods] = await Promise.all([
        supabaseClient.from("category").select("*").order("category_name"),
        supabaseClient.from("product").select("*, category(category_name)").order("product_id")
    ]);

    if (cats.error || prods.error) {
        rowsEl.innerHTML = `<tr><td colspan="6">Error: ${escapeHtml((cats.error || prods.error).message)}</td></tr>`;
        return;
    }
    adminCategories = cats.data;
    adminProducts = prods.data;

    document.getElementById("p-category").innerHTML = adminCategories
        .map(c => `<option value="${c.category_id}">${escapeHtml(c.category_name)}</option>`).join("");
    renderProductRows();
}

function renderProductRows() {
    const filter = document.getElementById("admin-search").value.trim().toLowerCase();
    const list = adminProducts.filter(p => p.name.toLowerCase().includes(filter));

    rowsEl.innerHTML = list.length ? list.map(p => `
        <tr>
            <td>${p.product_id}</td>
            <td>${escapeHtml(p.name)}</td>
            <td>${escapeHtml(p.category?.category_name)}</td>
            <td class="num">${formatAED(p.price)}</td>
            <td class="num">${p.stock <= 5 ? `<span class="badge ${p.stock === 0 ? "badge-out" : "badge-low"}">${p.stock}</span>` : p.stock}</td>
            <td style="white-space:nowrap">
                <button class="btn btn-sm btn-ghost edit-btn" data-id="${p.product_id}">Edit</button>
                <button class="btn btn-sm btn-danger delete-btn" data-id="${p.product_id}">Delete</button>
            </td>
        </tr>`).join("")
        : `<tr><td colspan="6">No products match.</td></tr>`;
}

document.getElementById("admin-search").addEventListener("input", renderProductRows);

/* ---------- Form: INSERT or UPDATE ---------- */
function resetForm() {
    form.reset();
    document.getElementById("product-id").value = "";
    document.getElementById("form-title").textContent = "Add a product";
    document.getElementById("save-btn").textContent = "Add product";
    document.getElementById("cancel-edit").classList.add("hidden");
    showImagePreview(null);
    showAlert("product-msg", "");
}

document.getElementById("cancel-edit").addEventListener("click", resetForm);

/* ---------- Product images: Supabase Storage ---------- */
const IMAGE_BUCKET = "product-images";
const IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Upload a picture (File or Blob) to the bucket and return its public https link.
// The storage policies only let admins upload (storage.objects policies in database.sql).
async function uploadProductImage(file) {
    const ext = IMAGE_TYPES[file.type];
    if (!ext) throw new Error("Only JPEG, PNG or WebP images are allowed.");
    if (file.size > 2 * 1024 * 1024) throw new Error("The image must be 2 MB or smaller.");

    const path = `product-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabaseClient.storage
        .from(IMAGE_BUCKET)
        .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (error) throw error;

    return supabaseClient.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

// If an image lives in our bucket, delete the file too (used when a product is deleted).
async function deleteProductImage(imageUrl) {
    const marker = `/storage/v1/object/public/${IMAGE_BUCKET}/`;
    if (!imageUrl || !imageUrl.includes(marker)) return;
    await supabaseClient.storage.from(IMAGE_BUCKET).remove([imageUrl.split(marker)[1]]);
}

// Small preview of the current / chosen image
function showImagePreview(src) {
    const img = document.getElementById("p-preview");
    img.classList.toggle("hidden", !src);
    if (src) img.src = src;
}
document.getElementById("p-file").addEventListener("change", e => {
    const file = e.target.files[0];
    showImagePreview(file ? URL.createObjectURL(file) : document.getElementById("p-image").value);
});

form.addEventListener("submit", async e => {
    e.preventDefault();
    showAlert("product-msg", "");

    const id = document.getElementById("product-id").value;
    const product = {
        name: document.getElementById("p-name").value.trim(),
        category_id: Number(document.getElementById("p-category").value),
        description: document.getElementById("p-description").value.trim() || null,
        price: Number(document.getElementById("p-price").value),
        stock: Number(document.getElementById("p-stock").value),
        image_url: document.getElementById("p-image").value.trim() || null
    };

    // Validation (the database CHECK constraints also reject negative values)
    if (product.name.length < 2) return showAlert("product-msg", "Name is required.");
    if (!(product.price >= 0)) return showAlert("product-msg", "Price must be 0 or more.");
    if (!Number.isInteger(product.stock) || product.stock < 0) return showAlert("product-msg", "Stock must be a whole number, 0 or more.");
    if (product.image_url && !/^https:\/\//i.test(product.image_url)) return showAlert("product-msg", "Image URL must start with https://");

    // A chosen file is uploaded to Supabase Storage first; its public link becomes image_url.
    const file = document.getElementById("p-file").files[0];
    if (file) {
        const saveBtn = document.getElementById("save-btn");
        saveBtn.disabled = true;
        try {
            product.image_url = await uploadProductImage(file);
        } catch (err) {
            showAlert("product-msg", "Image upload failed: " + err.message);
            return;
        } finally {
            saveBtn.disabled = false;
        }
    }

    const request = id
        ? supabaseClient.from("product").update(product).eq("product_id", id).select()   // UPDATE
        : supabaseClient.from("product").insert([product]).select();                      // INSERT

    const { data, error } = await request;
    if (error || !data.length) {
        showAlert("product-msg", error ? error.message : "Not saved – check that your account is an admin (RLS).");
        return;
    }
    showToast(id ? "Product updated." : "Product added.");
    resetForm();
    loadAdminData();
});

/* ---------- Edit / Delete buttons ---------- */
rowsEl.addEventListener("click", async e => {
    const editBtn = e.target.closest(".edit-btn");
    const deleteBtn = e.target.closest(".delete-btn");

    if (editBtn) {
        const p = adminProducts.find(x => x.product_id === Number(editBtn.dataset.id));
        document.getElementById("product-id").value = p.product_id;
        document.getElementById("p-name").value = p.name;
        document.getElementById("p-category").value = p.category_id;
        document.getElementById("p-description").value = p.description || "";
        document.getElementById("p-price").value = p.price;
        document.getElementById("p-stock").value = p.stock;
        document.getElementById("p-image").value = p.image_url || "";
        document.getElementById("p-file").value = "";
        showImagePreview(p.image_url);
        document.getElementById("form-title").textContent = `Edit product #${p.product_id}`;
        document.getElementById("save-btn").textContent = "Save changes";
        document.getElementById("cancel-edit").classList.remove("hidden");
        form.scrollIntoView({ behavior: "smooth" });
    }

    if (deleteBtn) {
        const p = adminProducts.find(x => x.product_id === Number(deleteBtn.dataset.id));
        if (!confirm(`Delete “${p.name}”? This can't be undone.`)) return;

        // DELETE FROM product WHERE product_id = …
        const { data, error } = await supabaseClient
            .from("product")
            .delete()
            .eq("product_id", p.product_id)
            .select();

        if (error) {
            // 23503 = foreign key violation: the product appears in an order
            showToast(error.code === "23503"
                ? "This product is in past orders, so it can't be deleted. Set its stock to 0 instead."
                : error.message, true);
            return;
        }
        if (!data.length) {
            showToast("Not deleted – RLS blocked it (admin only).", true);
            return;
        }
        await deleteProductImage(p.image_url);   // remove its picture from Storage too
        showToast("Product deleted.");
        loadAdminData();
    }
});

/* ---------- Orders: SELECT all + UPDATE status ---------- */
async function loadOrders() {
    const body = document.getElementById("order-rows");
    const [ordersRes, customersRes] = await Promise.all([
        supabaseClient
            .from("orders")
            .select("order_id, order_date, status, total, customer_id, order_items(quantity)")
            .order("order_date", { ascending: false })
            .limit(200),
        supabaseClient.from("customers").select("auth_user_id, name, email")
    ]);

    if (ordersRes.error) {
        body.innerHTML = `<tr><td colspan="6">Error: ${escapeHtml(ordersRes.error.message)}</td></tr>`;
        return;
    }
    // orders.customer_id and customers.auth_user_id both point to auth.users(id)
    const customers = new Map((customersRes.data || []).map(c => [c.auth_user_id, c]));

    body.innerHTML = ordersRes.data.length ? ordersRes.data.map(o => {
        const c = customers.get(o.customer_id);
        const units = o.order_items.reduce((s, i) => s + i.quantity, 0);
        return `
            <tr>
                <td>#${o.order_id}<br><a class="small" href="invoice.html?id=${o.order_id}">Invoice</a></td>
                <td>${formatDate(o.order_date)}</td>
                <td>${escapeHtml(c ? c.name : "—")}<br><span class="muted small">${escapeHtml(c ? c.email : "")}</span></td>
                <td>${units}</td>
                <td class="num">${formatAED(o.total)}</td>
                <td>
                    <select class="status-select" data-id="${o.order_id}" data-old="${o.status}" aria-label="Status of order ${o.order_id}"
                            ${o.status === "Cancelled" ? "disabled title=\"Cancelled orders are final\"" : ""}>
                        ${STATUSES.map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}
                    </select>
                </td>
            </tr>`;
    }).join("") : `<tr><td colspan="6">No orders yet.</td></tr>`;
}

document.getElementById("order-rows").addEventListener("change", async e => {
    const select = e.target.closest(".status-select");
    if (!select) return;
    const status = select.value;

    if (status === "Cancelled" && !confirm("Cancel this order? Its items go back into stock.")) {
        select.value = select.dataset.old;
        return;
    }

    // UPDATE orders SET status = … WHERE order_id = …
    const { data, error } = await supabaseClient
        .from("orders")
        .update({ status })
        .eq("order_id", select.dataset.id)
        .select();

    if (error || !data.length) {
        showToast(error ? error.message : "Not updated (RLS).", true);
        select.value = select.dataset.old;
        return;
    }
    select.dataset.old = status;
    showToast(`Order #${select.dataset.id} → ${status}`);
    if (status === "Cancelled") loadAdminData();   // stock changed
});

/* ---------- Start ---------- */
(async () => {
    if (!SUPABASE_CONFIGURED) {
        rowsEl.innerHTML = `<tr><td colspan="6">${notConfiguredHtml()}</td></tr>`;
        return;
    }
    const admin = await requireAdmin();
    if (admin) loadAdminData();
})();
