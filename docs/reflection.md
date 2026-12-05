# Reflection and Interpretation – CampusShelf

## 1. Business insights from the analytics dashboard (Lab 8)

Figures from the live dashboard (`dashboard.html`) on 2 December 2026. Cancelled orders are not counted as sales.

| KPI | Value |
|---|---|
| Total revenue | AED 6,222.00 |
| Orders (not cancelled) | 37 of 40 |
| Average order value | AED 168.16 |
| Customers / products / low-stock products | 2 / 27 / 9 |

**Insight 1: University-branded products sell best.** University Merchandise brought in the most revenue (AED 1,923, **31%** of sales), although it has only 4 of the 27 products (15%). Second was Textbooks (AED 1,235, 20%), and the least was Notebooks & Stationery (AED 951, 15%). → *Give merchandise more space on the home page and make sure it is never out of stock.*

**Insight 2: The cheaper the product, the more people buy.** The University Lanyard & ID Holder (15 units, AED 12) and the Mechanical Pencil Kit (14 units, AED 18) are the top sellers by units sold. Both are small and inexpensive. → *Items like these are purchased frequently; put them near the checkout as extras.*

**Insight 3: Laptops take up most of our stock money.** There are **AED 37,283** worth of Laptops & Accessories on hand, about **52% of all stock value** (AED 72,266), but they earned only AED 1,068 (17% of sales). → *Order fewer expensive laptops at a time and promote the ones we currently have, for example with a student discount.*

**Insight 4: Sales are increasing.** Monthly revenue has increased from **AED 834 in July (4 orders) to AED 1,531 in November (8 orders), +84%**. December is just beginning, so it shouldn't be compared to full months yet.

**Insight 5: Few cancellations, but some products need restocking soon.** Only 3 of 40 orders (**7.5%**) were cancelled. However, 9 products have 5 or fewer left, and 2 of them are sold out (Casio fx-82MS, Introduction to Psychology). → *Restock these before the beginning of the next semester.*

**Limitations of these insights.** The majority of the orders are *sample data* (`database/sample-orders.sql`). The script only picked products which had over 15 in stock, so costly low-stock items like laptops and textbooks were rarely ordered. In part, that is why Insights 1 and 2 are as they are. With real customers, the numbers would show actual purchasing behaviour.

## 2. The rule-based search is not an AI search (Lab 9)

Our smart search understands **price terms** like "under 100" and "between 50 and 200", **stock words** like "in stock", **category words** ("calculator", "laptop") and **several keywords**. The filtering is done during the database query with Supabase REST filters, and the results are then ranked using a points system.

**Our experience with the test:**
- In the *"laptop under 3000"* list, the **Wireless Mouse** was the first to appear. The word "laptop" only selected the category, and the results were then sorted from the cheapest. We changed the ranking so that a product whose *main noun* matches the search ("Lenovo IdeaPad Student **Laptop**") comes before products that only mention it ("**Laptop** Backpack"). Whole-word matches are now also ranked above partial-word matches, so "pen" now ranks the Gel **Pen** Set on top of the **Pen**cil Kit.
- Even if the user types *"budget notebook computer"*, meaning a cheap laptop, it doesn't find any results. "Notebook" is read as the stationery category, and "budget" is not a rule we have written.

**Reflection.** This is pattern matching. It can only understand the exact words and patterns that we have written. A real AI search would transform the question and every product into *embeddings* (vectors) or ask a language model, so it would understand the meaning of words like "cheap", "budget-friendly" and "notebook computer". That needs a secret API key, which cannot be stored in a public GitHub Pages site. It would require a small server function, such as a Supabase Edge Function.

## 3. Problems we found and how we solved them

| Problem | What we did |
|---|---|
| The lab schema had **two order tables** (`order` and `orderr`) with different `customer_id` types (integer vs UUID), so the RLS policies could never match. | One `orders` table whose `customer_id` is the Supabase Auth user's UUID (the Lab 6 note). Tables renamed to the brief's names (`customers`, `orders`, `order_items`). This also removes the reserved word `order`. |
| The Lab 7 exercise added policies that let **anyone (anon) insert, update and delete products**. | Removed. Only admins (`is_admin()`) can change products. Tested with curl: 401. |
| The browser decided **prices and totals** (Lab 10 "client-side trust"). | Database triggers use the real price, check and reduce stock, and calculate the total. Tested by editing the cart price to AED 1: the order was still saved at the correct total. |
| A storage policy let anyone **list every file** in the photo bucket (flagged by Supabase's security advisor). | Replaced with an admin-only listing policy. Photos still load from their public links. |
| After pushing an update, browsers sometimes mixed the **new page with the old JavaScript** (GitHub Pages caches files for about 10 minutes). | Added a version tag to the changed script links (`admin.js?v=2`, `smart-search.js?v=2`). |
| Customer emails showed in an admin screenshot meant for a **public** repository. | We hid them before taking the screenshot, because the brief asks us not to expose customer information. |

## 4. Limitations and plans for the next steps

- **Simulated payment** (Lab 6). A real shop would mark an order as "Paid" only after the payment is confirmed by the provider (e.g. Stripe). This requires a function on the server.
- **Checkout requires two requests**: insert the order, and then the order's items. If the second one fails, we cancel the empty order. With one database function (RPC), it would be one transaction.
- **Email confirmation is off** for classroom testing. It should be turned on for real users.
- **No pagination.** OK for 27 products, but a big catalogue would require pages or "load more".
- **AI search** using an Edge Function, as described in section 2.
