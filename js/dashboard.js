/* ==========================================================================
   dashboard.js – Lab 8 analytics on the website
   Reads the v_* views from database.sql (same SQL as Lab 8) and draws them
   with Chart.js. The views use security_invoker, so only admins see all orders.
   ========================================================================== */

const SERIES = "#2a78d6";          // one colour per chart: each chart has a single series
const GRID = "#e1e0d9";
const AXIS_TEXT = "#898781";

function money(v) {
    return Number(v || 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

function dataTable(headers, rows) {
    return `<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join("")}</tr></thead>
        <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

function baseOptions(horizontal, valueLabel) {
    const valueAxis = {
        beginAtZero: true,
        grid: { color: GRID },
        border: { display: false },
        ticks: { color: AXIS_TEXT, callback: v => money(v) }
    };
    const categoryAxis = {
        grid: { display: false },
        border: { color: "#c3c2b7" },
        ticks: { color: AXIS_TEXT, autoSkip: false }
    };
    return {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: horizontal ? "y" : "x",
        interaction: { mode: "index", intersect: false },
        plugins: {
            legend: { display: false },          // single series – the card title names it
            tooltip: {
                callbacks: { label: ctx => ` ${valueLabel}: ${money(horizontal ? ctx.parsed.x : ctx.parsed.y)}` }
            }
        },
        scales: horizontal
            ? { x: valueAxis, y: categoryAxis }
            : { x: categoryAxis, y: valueAxis }
    };
}

function barChart(canvasId, labels, values, valueLabel, horizontal = true) {
    new Chart(document.getElementById(canvasId), {
        type: "bar",
        data: {
            labels,
            datasets: [{
                data: values,
                backgroundColor: SERIES,
                borderRadius: 4,
                borderSkipped: "start",
                maxBarThickness: 22
            }]
        },
        options: baseOptions(horizontal, valueLabel)
    });
}

async function loadDashboard() {
    const [kpi, monthly, top, category, status, low] = await Promise.all([
        supabaseClient.from("v_kpi_summary").select("*").single(),
        supabaseClient.from("v_monthly_sales").select("*"),
        supabaseClient.from("v_top_products").select("*"),
        supabaseClient.from("v_revenue_by_category").select("*"),
        supabaseClient.from("v_order_status").select("*"),
        supabaseClient.from("v_low_stock").select("*")
    ]);

    const firstError = [kpi, monthly, top, category, status, low].find(r => r.error);
    if (firstError) {
        document.getElementById("kpis").innerHTML =
            `<div class="empty">Could not load analytics: ${escapeHtml(firstError.error.message)}</div>`;
        return;
    }

    /* KPI tiles */
    const k = kpi.data;
    const tiles = [
        ["Total revenue", formatAED(k.total_revenue)],
        ["Orders", k.number_of_orders],
        ["Average order", formatAED(k.avg_order_value)],
        ["Customers", k.number_of_customers],
        ["Products", k.total_products],
        ["Low-stock products", k.low_stock_products]
    ];
    document.getElementById("kpis").innerHTML = tiles.map(([label, value]) => `
        <div class="kpi"><div class="label">${label}</div><div class="value">${escapeHtml(value)}</div></div>`).join("");

    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;

    /* Monthly revenue – line chart */
    const months = monthly.data.map(m => new Date(m.month + "-01").toLocaleDateString("en-GB", { month: "short", year: "numeric" }));
    new Chart(document.getElementById("chart-monthly"), {
        type: "line",
        data: {
            labels: months,
            datasets: [{
                data: monthly.data.map(m => Number(m.monthly_revenue)),
                borderColor: SERIES,
                backgroundColor: SERIES,
                borderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBorderColor: "#fff",
                pointBorderWidth: 2,
                tension: 0
            }]
        },
        options: baseOptions(false, "Revenue AED")
    });
    document.getElementById("table-monthly").innerHTML = dataTable(
        ["Month", "Orders", "Revenue (AED)"],
        monthly.data.map((m, i) => [months[i], m.orders, money(m.monthly_revenue)]));

    /* Top products – horizontal bars */
    barChart("chart-top", top.data.map(t => t.name), top.data.map(t => Number(t.units_sold)), "Units sold");
    document.getElementById("table-top").innerHTML = dataTable(
        ["Product", "Units", "Revenue (AED)"],
        top.data.map(t => [t.name, t.units_sold, money(t.revenue)]));

    /* Revenue by category – horizontal bars (easier to compare than a pie) */
    barChart("chart-category", category.data.map(c => c.category_name), category.data.map(c => Number(c.category_revenue)), "Revenue AED");
    document.getElementById("table-category").innerHTML = dataTable(
        ["Category", "Revenue (AED)"],
        category.data.map(c => [c.category_name, money(c.category_revenue)]));

    /* Order status – columns in lifecycle order */
    const order = ["Pending", "Paid", "Processing", "Shipped", "Delivered", "Cancelled"];
    const statusRows = order
        .map(s => ({ status: s, orders: status.data.find(r => r.status === s)?.orders || 0 }))
        .filter(r => r.orders > 0);
    barChart("chart-status", statusRows.map(r => r.status), statusRows.map(r => Number(r.orders)), "Orders", false);
    document.getElementById("table-status").innerHTML = dataTable(
        ["Status", "Orders"], statusRows.map(r => [r.status, r.orders]));

    /* Low stock table */
    document.getElementById("low-stock-rows").innerHTML = low.data.length
        ? low.data.map(p => `
            <tr>
                <td>${escapeHtml(p.name)}</td>
                <td>${escapeHtml(p.category_name)}</td>
                <td class="num"><span class="badge ${p.stock === 0 ? "badge-out" : "badge-low"}">${p.stock === 0 ? "Out" : p.stock}</span></td>
            </tr>`).join("")
        : `<tr><td colspan="3">Everything is well stocked.</td></tr>`;
}

(async () => {
    if (!SUPABASE_CONFIGURED) {
        document.getElementById("kpis").innerHTML = notConfiguredHtml();
        return;
    }
    const admin = await requireAdmin();
    if (admin) loadDashboard();
})();
