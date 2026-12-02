# Presentation Notes – CampusShelf

The slides follow the brief's suggested order (section 7). Each slide has speaker notes. This page is the **live-demo checklist** and the **questions you are likely to be asked**, with short answers.

## Before you start (5 minutes before)

- [ ] Open the live site: https://e-commerce-proj.github.io/E-Commerce-Project/ and press **Ctrl+F5**.
- [ ] Log in as the **admin** (`admin@campusshelf.com`) in one browser window.
- [ ] Log in as the **student** (`student@campusshelf.com`) in a private/incognito window (for the RLS demo).
- [ ] Open Supabase: *Database → Schema Visualizer*, *Database → Policies*, and the SQL Editor snippet **3 - analytics.sql**.
- [ ] Open the GitHub repository and *Settings → Pages*.
- [ ] Have `docs/rest-api.md` ready for the curl commands (optional).
- [ ] **Never run all of snippet "1 - database.sql"**: it resets the whole shop.

## Live demo order (matches the slides)

| # | Brief step | What to show |
|---|---|---|
| 1 | Introduce the project | Cover + objectives slides |
| 2 | Website structure | Repository folders; one page = one JS file |
| 3 | Tables and relationships | ERD slide, then Supabase Schema Visualizer |
| 4 | Main features | Home → Calculators → sort by price → product page → add to cart → refresh (cart stays) |
| 5 | Registration and login | Log out → checkout redirects to login → register → back to checkout |
| 6 | Database operations | Place an order (INSERT) → My Orders → cancel (UPDATE) → Admin: add / edit / delete a product |
| 7 | REST API | DevTools → Network → reload Shop → click the `rest/v1/product` request (GET, 200, JSON) |
| 8 | Smart search | `laptop under 3000`, `scientific calculator under 100`, then the failing `budget notebook computer` |
| 9 | Analytics dashboard | Dashboard page; run one query from the analytics snippet |
| 10 | GitHub deployment | Settings → Pages; explain git push → redeploy |
| 11 | Security risks | Risks slide; log in as the student account, open `order-confirmation.html?id=1` → "Order not found" |

## Likely questions and short answers

**Why is it safe to put the Supabase key in the JavaScript?**
It is the *publishable* (anon) key, which is meant to be public. It can only do what the RLS policies allow. The dangerous ones, the service_role key and the database password, are not in the code. (`js/supabase.js`)

**What is RLS? Show me one policy.**
Row Level Security: the database checks every row before returning or changing it. `USING (auth.uid() = customer_id OR public.is_admin())` on `orders` means you only see your own orders unless you are an admin. (`database/database.sql`, `CREATE POLICY` statements)

**What is `auth.uid()`?**
A Supabase function that returns the UUID of the logged-in user who sent the request, taken from their login token.

**Why is `orders.customer_id` a UUID and not an integer?**
Supabase Auth user ids are UUIDs, so `auth.uid() = customer_id` only works if both are UUIDs (Lab 6 schema note). The lab's `orderr` table used an integer, so its policies could never match.

**How do you stop someone from paying AED 1 for a laptop?**
The browser's price is ignored. A trigger (`order_item_before_insert`) copies the real price from `product`, checks stock and reduces it. Another (`order_item_after_insert`) recalculates the order total. We tested it by editing the cart price: the order was still saved at AED 190.

**What happens if two items are bought but stock runs out?**
The trigger raises "Not enough stock…", all items are rejected together (one insert), and `checkout.js` cancels the empty order and shows the message.

**Why can't a normal user make themselves an admin?**
Column privileges: `GRANT UPDATE (name) ON customers` means users can only change their name, never `is_admin`. Admins are set in the SQL Editor.

**Explain SELECT / INSERT / UPDATE / DELETE in your app.**
SELECT `product` + `category` (`products.js`); INSERT `orders` + `order_items` (`checkout.js`); UPDATE `orders.status` (`orders.js` cancel, `admin.js` status) and `product` (`admin.js` edit); DELETE `product` (`admin.js`).

**How does the smart search work? Is it AI?**
No, it is rule-based (Lab 9). Rules read price, stock and category words; Supabase filters with `.lte`, `.gt`, `.in`, `.ilike`; then a points system ranks the results. (`js/smart-search.js`: `parseSmartQuery`, `fetchSmartCandidates`, `scoreProduct`)

**Why didn't you use a real AI model for search?**
It needs a secret API key, and a static GitHub Pages site can't hide one. It would need a server-side Supabase Edge Function.

**Where does the dashboard data come from?**
Six SQL views (`v_kpi_summary`, `v_top_products`, …) with the Lab 8 queries. They use `security_invoker = true`, so they obey RLS: an admin sees the whole shop, a customer only their own orders.

**Why is the cart in localStorage and not the database?**
The brief and Lab 5 ask for it. It survives refreshes and needs no login. The prices in it are not trusted (see the trigger answer).

**How do you prevent XSS?**
All database and user text goes through `escapeHtml()` (`js/app.js`) before `innerHTML`, buttons use `data-id` instead of inline `onclick` with product data, and image URLs must start with `https://`.

**Where are the product photos stored?**
In the Supabase Storage bucket `product-images`; `product.image_url` holds each file's public link. Only admins can upload, replace, delete or list files (storage policies in `database.sql`).

**Supabase shows "API DISABLED" on your tables. Is the API broken?**
No. It means the tables have custom API permissions, because `database.sql` revokes everything and then grants only what the site needs. The live site and the 200/401 tests show the API works.

**What would you improve?**
A real payment gateway, checkout as one database transaction (RPC), email confirmation turned on, AI search through an Edge Function, and pagination. (`docs/reflection.md`)
