# Security Review – CampusShelf

Five security risks in our application, why each is dangerous, and how we handled it. All policies are in `database/database.sql` (the `CREATE POLICY` statements).

---

## 1. Exposing secret keys

**Risk.** The Supabase URL and key are in `js/supabase.js`, and anyone can read them with Ctrl+U. If we used the **service_role** key or put the database password there, anyone could read and change everything, ignoring every security rule.

**Why it is dangerous.** The service_role key skips Row Level Security completely. Whoever has it controls the whole database.

**How we handled it.**
- Only the **anon / publishable** key is in the code. It is made to be public (Lab 4), and it can only do what the RLS policies allow.
- The service_role key and database password are not in the repository or the website.
- There are no secret API keys at all. This is also why the smart search is rule-based and doesn't call an AI service (Lab 9).

## 2. Customers seeing other customers' orders

**Risk.** Order pages load data by ID, for example `order-confirmation.html?id=12`. A user could change the ID, or send a request from the browser console, to read someone else's order, name, address and phone number.

**Why it is dangerous.** It leaks private personal data and breaks customers' trust.

**How we handled it.** RLS is turned on for `orders`, `order_items` and `customers`:
```sql
CREATE POLICY "Customers can view their own orders" ON orders
  FOR SELECT TO authenticated USING (auth.uid() = customer_id OR public.is_admin());
```
The database compares `auth.uid()` (the logged-in user) with the row's owner. If you change `?id=` to someone else's order, the page shows "Order not found". Logged-out visitors (`anon`) get nothing from these tables.

**How to demonstrate it.** Log in as user A, place an order and note its number. Log in as user B and open `order-confirmation.html?id=<A's number>`. The page shows "Order not found".

**Evidence.** Re-tested on the live site on 2 December 2026, logged in as the normal customer `student@campusshelf.com`: opening `order-confirmation.html?id=1` (an order of the admin account) showed "Order not found", reading `orders` from the console returned only the student's own order (#40), trying to set its own `is_admin` returned "permission denied for table customers", and the Admin page showed "Admins only". Logged out, the REST API answers **401 "permission denied for table orders"** (`screenshots/17-rest-api-orders-blocked-401.png`). Policy list: `screenshots/19-rls-policies-category-customers.jpg` and `screenshots/20-rls-policies-orders-product.jpg`.

## 3. Unauthorised changes to products, prices and orders

**Risk.** The Lab 7 exercise added policies like `CREATE POLICY ... ON product FOR INSERT TO anon WITH CHECK (true)`. That means **anyone on the internet** could add, edit or delete products with one curl command. A customer could also try to edit their own order, for example its total, or change its status to "Delivered".

**Why it is dangerous.** Attackers could set prices to 0, delete the catalogue, or change orders.

**How we handled it.**
- We removed the public write policies. Only admins (`customers.is_admin = true`) can insert, update or delete products:
  ```sql
  CREATE POLICY "Admins update products" ON product FOR UPDATE TO authenticated
    USING (public.is_admin()) WITH CHECK (public.is_admin());
  ```
- Customers can update an order **only to cancel it**, and only while it is Pending or Paid:
  ```sql
  USING (auth.uid() = customer_id AND status IN ('Pending','Paid'))
  WITH CHECK (auth.uid() = customer_id AND status = 'Cancelled');
  ```
- Column privileges: the browser can only update `orders.status` and `customers.name`. So nobody can change an order's total or make themselves an admin:
  ```sql
  REVOKE ALL ON ... orders ... FROM anon, authenticated;
  GRANT SELECT, INSERT ON orders TO authenticated;
  GRANT UPDATE (status) ON orders TO authenticated;   -- never the total
  ```
- Order items can never be updated or deleted from the browser.
- **Product photos (Supabase Storage)** follow the same rule. Only admins can upload, replace, delete or list files in the `product-images` bucket; visitors can only open a photo by its public link:
  ```sql
  CREATE POLICY "Admins upload product images" ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'product-images' AND public.is_admin());
  ```
  We first had a policy that let *anyone* list every file in the bucket. Supabase's security advisor flagged it, so we replaced it with an admin-only one. The photos are still public, but the file list isn't.

**How to demonstrate it.** Run the Lab 7 PATCH or DELETE curl command on `product` with the anon key. You get 401/403, or `[]` (no rows changed).

**Evidence.** Logged out: POST and PATCH on `product` returned **401**. Logged in as a normal customer: adding a product → *"new row violates row-level security policy"*; cancelling another customer's order → 0 rows changed; changing an order's `total` or setting your own `is_admin` → *"permission denied"*; uploading a file to the bucket → *"new row violates row-level security policy"*. As admin, all of these work (`screenshots/09-admin-edit-product-with-image-upload.jpg`, `10-admin-order-status.jpg`).

## 4. Trusting prices and totals from the browser

**Risk.** The cart is stored in `localStorage`, which the user can edit. Someone could change a laptop's price to AED 1 in the cart, or send a fake `total` with the order (the Lab 10 "client-side trust" problem).

**Why it is dangerous.** Customers could pay less than the real price, and the sales figures would be wrong.

**How we handled it.** The database decides prices and totals, using triggers:
- `order_before_insert` always starts a new order with `total = 0`.
- `order_item_before_insert` replaces each item's price with the **real price from `product`**, checks there is enough stock (the order fails if not), and reduces the stock.
- `order_item_after_insert` recalculates the order total from the saved items.

So even an edited cart produces an order with correct prices. The cart page also reloads prices and stock from Supabase and tells the user if anything changed.

**Evidence.** We edited the cart in `localStorage` so a AED 95 calculator cost AED 1. The checkout page showed a total of AED 2.00, but the order saved in the database was **AED 190.00** (2 × 95). Stock went 25 → 23 after ordering and back to 25 after cancelling.

*Known limitation.* There is no real payment gateway; payment is simulated, as in Lab 6. In a real shop, the order would only be marked "Paid" after the payment provider confirms the payment.

## 5. Invalid input and cross-site scripting (XSS)

**Risk.** Text typed by users (names, addresses, product descriptions added by an admin) is shown on pages. If a name like `<img src=x onerror=alert(1)>` were inserted with `innerHTML`, it would run as code in other users' browsers. Empty or extreme values (a negative price, quantity 0, a 3-digit phone number) could also break the data.

**Why it is dangerous.** XSS can steal login sessions or change the page. Bad data breaks orders and reports.

**How we handled it.**
- **Escaping:** every value from the database or a user goes through `escapeHtml()` (in `js/app.js`) before it reaches `innerHTML`, or is set with `textContent`. Product images are only shown if the URL starts with `https://`.
- **No inline `onclick` with product data:** buttons use `data-id` plus one event listener, instead of `onclick='addToCart(${JSON.stringify(prod)})'`.
- **Form validation** in JavaScript: required fields, phone number format `^\+?[0-9 ]{7,15}$`, password at least 8 characters with a letter and a number, quantities limited to the stock available.
- **Database constraints** reject bad data even if JavaScript is bypassed: `price >= 0`, `stock >= 0`, `quantity > 0`, `NOT NULL` columns, and a fixed list of order statuses.
- **Safe redirects:** the `?next=` value after login only accepts a page of this site (`safeNextPage()`), so a link can't send users to another website.

---

### Other checks (Lab 10)
- **HTTPS:** GitHub Pages and Supabase both use HTTPS only. All CDN links in the code start with `https://`.
- **RLS coverage:** run the queries at the end of `database/analytics.sql`. Every table shows `rowsecurity = true` and has a policy for each operation the app uses.
- **Public data:** only `product` and `category` can be read by everyone. Customer emails are never in a public table.
- **Analytics views** use `security_invoker = true`, so they follow the RLS of the person asking. A normal customer calling `v_kpi_summary` only sees their own orders (tested: orders = 0, revenue = 0 for a new customer).
- **Admin pages** (`admin.html`, `dashboard.html`) show "Admins only" to normal customers. This only hides the page; the real protection is the RLS policies above.

### Note on the "API DISABLED" label in Supabase
On *Database → Policies*, Supabase shows **API DISABLED** next to each table, with the message *"This table has custom Data API permissions"*. This is expected. It appears because `database.sql` first runs `REVOKE ALL` and then `GRANT`s only what the website needs (for example only `UPDATE (status)` on `orders`). The API itself works, as the live site and the 200/401 tests show.
