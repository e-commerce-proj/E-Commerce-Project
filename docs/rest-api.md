# REST API tests (Lab 7 / Part E)

Every `supabaseClient.from(...)` call in the website is an HTTP request to Supabase's auto-generated REST API (PostgREST). These commands send the same requests from a terminal (GitHub Codespaces or Git Bash).

Set these once, using **your** values:

```bash
URL="https://YOUR-PROJECT-REF.supabase.co"
KEY="YOUR_ANON_KEY"
```

## SELECT – GET (public, works with the anon key)

```bash
# All products
curl "$URL/rest/v1/product?select=*" -H "apikey: $KEY" -H "Authorization: Bearer $KEY"

# Filter + sort: calculators under AED 200, cheapest first
curl "$URL/rest/v1/product?select=name,price,stock&category_id=eq.3&price=lt.200&order=price.asc" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY"

# Products with their category name (join)
curl "$URL/rest/v1/product?select=name,price,category(category_name)&limit=5" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY"
```
Expected: **200 OK** with a JSON array.

## INSERT – POST (blocked for anon)

```bash
curl -i -X POST "$URL/rest/v1/product" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -H "Prefer: return=representation" \
  --data-raw '{"name":"Hacked","price":1,"stock":1,"category_id":1}'
```
Expected: **401 / 403** – `new row violates row-level security policy`. Only admins can insert, using `admin.html`.

## UPDATE – PATCH (blocked for anon)

```bash
curl -i -X PATCH "$URL/rest/v1/product?product_id=eq.1" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
  -H "Content-Type: application/json" -H "Prefer: return=representation" \
  -d '{"price":1}'
```
Expected: **200 with `[]`** (no row was visible to update) or **401/403**. The price is unchanged.

## DELETE (blocked for anon)

```bash
curl -i -X DELETE "$URL/rest/v1/product?product_id=eq.1" \
  -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H "Prefer: return=representation"
```
Expected: **200 with `[]`** or **401/403**. Nothing is deleted.

## Private data (blocked for anon)

```bash
curl "$URL/rest/v1/orders?select=*"    -H "apikey: $KEY" -H "Authorization: Bearer $KEY"
curl "$URL/rest/v1/customers?select=*" -H "apikey: $KEY" -H "Authorization: Bearer $KEY"
```
Expected: **200 with `[]`**. RLS hides every row from logged-out visitors.

## Where each operation happens in the website

| Operation | Table | File |
|---|---|---|
| SELECT | product, category | `js/products.js`, `js/home.js`, `js/detail.js`, `js/smart-search.js` |
| SELECT | orders, order_items | `js/orders.js`, `js/confirmation.js`, `js/admin.js`, `js/dashboard.js` (views) |
| INSERT | orders, order_items | `js/checkout.js` |
| INSERT | product | `js/admin.js` |
| UPDATE | orders.status | `js/orders.js` (cancel), `js/admin.js` (status dropdown) |
| UPDATE | product | `js/admin.js` |
| DELETE | product | `js/admin.js` |

To see the real requests, open the site → right-click → Inspect → **Network** tab → reload. Click a request to `supabase.co/rest/v1/...` to see its method, status code, headers and JSON response.
