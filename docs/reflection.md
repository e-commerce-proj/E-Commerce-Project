# Reflection and Interpretation – CampusShelf

## 1. Business insights from the analytics dashboard (Lab 8)

Figures from the live dashboard (`dashboard.html`) on 1 December 2026. Cancelled orders are not counted as sales.

| KPI | Value |
|---|---|
| Total revenue | AED 4,340.00 |
| Orders (not cancelled) | 33 of 42 |
| Average order value | AED 131.52 |
| Products / low-stock products | 27 / 9 |

**Insight 1: Cheap, everyday items earn the most.** University Merchandise brought in the most revenue (AED 1,060, **24%** of sales) although it has only 4 of the 27 products (15%). Notebooks & Stationery came second (AED 1,031). Textbooks, our largest category (7 products), earned the least (AED 570, 13%). The top 5 products by units sold are all items under AED 40: pencil kits, notebooks, mugs, gel pens and lanyards. → *Keep these well stocked and place them near the checkout. Students buy them often.*

**Insight 2: Laptops tie up most of our stock money.** Laptops & Accessories hold **AED 37,432** of stock value, about **50% of all stock** (AED 74,306), but earned only AED 919 (21% of sales). → *Order fewer expensive laptops at a time and promote the ones we already have, for example through a student discount.*

**Insight 3: Sales are growing.** Monthly revenue roughly **doubled from June (AED 490, 3 orders) to November (AED 1,016, 9 orders)**. December shows only AED 139 because the month has just started, so that point should not be read as a drop.

**Insight 4: The cancellation rate is high.** 9 of 42 orders (**21%**) were cancelled. → *Find out why, for example with a short question when a customer cancels. Wrong items, delivery time and price are typical reasons.*

**Insight 5: Restock soon.** 9 products have 5 or fewer left, and 2 are sold out (Casio fx-82MS, Introduction to Psychology). The Casio fx-991EX is one of our best sellers (8 units), so its stock should be watched.

**Limitation of these insights.** Most orders are *generated sample data* (`database/sample-orders.sql`). The script only picked products with more than 15 in stock, so expensive low-stock items such as laptops and textbooks were rarely ordered. That partly explains Insights 1 and 2. With real customers, the numbers would show actual buying behaviour.

## 2. Smart search: rule-based, not AI (Lab 9)

Our smart search understands **price rules** ("under 100", "between 50 and 200"), **stock words** ("in stock"), **category words** ("calculator", "laptop") and **several keywords**. The filtering happens in the database (Supabase REST filters), and the results are then ranked with a points system.

**What we learned from testing it:**
- *"laptop under 3000"* first listed the **Wireless Mouse** at the top. The word "laptop" only selected the category, and results were then sorted cheapest first. We fixed the ranking so that a product whose *main noun* matches the search ("Lenovo IdeaPad Student **Laptop**") comes before products that only mention it ("**Laptop** Backpack"). Whole-word matches now also beat partial ones, so "pen" ranks the Gel **Pen** Set above the **Pen**cil Kit.
- *"budget notebook computer"* still returns nothing, although the user means a cheap laptop. "Notebook" is read as the stationery category, and "budget" isn't a rule we wrote.

**Reflection.** This is pattern matching. It understands only the exact words and patterns we coded. A real AI search would turn the question and each product into *embeddings* (meaning vectors) or ask a language model, so "cheap", "budget-friendly" and "notebook computer" would be understood by meaning. That needs a secret API key, which cannot be stored in a public GitHub Pages site. It would need a small server, such as a Supabase Edge Function.

## 3. Problems we found and how we solved them

| Problem | What we did |
|---|---|
| The lab schema had **two order tables** (`order` and `orderr`) with different `customer_id` types (integer vs UUID), so the RLS policies could never match. | One `orders` table whose `customer_id` is the Supabase Auth user's UUID (the Lab 6 note). Tables renamed to the brief's names (`customers`, `orders`, `order_items`). This also removes the reserved word `order`. |
| The Lab 7 exercise added policies that let **anyone (anon) insert, update and delete products**. | Removed. Only admins (`is_admin()`) can change products. Tested with curl: 401. |
| The browser decided **prices and totals** (Lab 10 "client-side trust"). | Database triggers use the real price, check and reduce stock, and calculate the total. Tested by editing the cart price to AED 1: the order was still saved at the correct total. |
| A storage policy let anyone **list every file** in the photo bucket (flagged by Supabase's security advisor). | Replaced with an admin-only listing policy. Photos still load from their public links. |
| After pushing an update, browsers sometimes mixed the **new page with the old JavaScript** (GitHub Pages caches files for about 10 minutes). | Added a version tag to the changed script links (`admin.js?v=2`, `smart-search.js?v=2`). |
| Customer emails showed in an admin screenshot meant for a **public** repository. | We hid them before taking the screenshot, because the brief asks us not to expose customer information. |

## 4. Limitations and what we would do next

- **Payment is simulated** (Lab 6). A real shop would mark an order "Paid" only after a payment provider (e.g. Stripe) confirms it. That needs a server-side function.
- **Checkout uses two requests** (insert the order, then its items). If the second fails, we cancel the empty order. A single database function (RPC) would make it one transaction.
- **Email confirmation is turned off** for classroom testing. It should be on for real users.
- **No pagination.** Fine for 27 products, but a large catalogue would need pages or "load more".
- **AI search** through an Edge Function, as described in section 2.

## 5. Use of AI assistance

As allowed by the project guidelines (section 9), we used an AI coding assistant (Claude) while building this project. It helped with planning, writing and testing code, and with the documentation. We based the project on our own lab work (Labs 1–10). We reviewed the generated code, tested every feature on the live site ourselves, and can explain and change each part: the database design, the RLS policies, the triggers and the JavaScript for each page.
