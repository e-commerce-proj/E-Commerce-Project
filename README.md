# CampusShelf – University Bookstore

INT424 Final Project · **Project 1: University Bookstore Management System**

CampusShelf is an online bookstore for university students. Students can browse textbooks, stationery, calculators, laptops and university merchandise, search in plain words, add items to a cart, register and log in, check out, and track or cancel their orders. Admins manage products and orders and see a live analytics dashboard. All data lives in Supabase.

| | |
|---|---|
| **Students** | _Student Name – ID_, _Student Name – ID_ |
| **GitHub repository** | https://github.com/malikmufid/E-Commerce-Project |
| **Live site (GitHub Pages)** | https://malikmufid.github.io/E-Commerce-Project/ |

---

## Main features

| Feature | Where | Lab |
|---|---|---|
| Products loaded from Supabase, organised into categories | `products.html`, `index.html` | 4 |
| Search by name, filter by category, sort by price, in-stock filter (all done by the database) | `products.html` | 2, 4, 7 |
| Product details page (`?id=`) with related products | `product-detail.html` | 4 |
| Register / log in / log out with Supabase Auth | `register.html`, `login.html` | 5 |
| Shopping cart saved in `localStorage`, with stock and price refreshed from the database | `cart.html` | 5 |
| Checkout with form validation, saving to `orders` and `order_items` | `checkout.html` | 6 |
| Order confirmation page | `order-confirmation.html` | 6 |
| **My Orders**: view your own orders and cancel them (UPDATE) | `my-orders.html` | 6 |
| **Smart search**: price ranges, several keywords, in-stock and category words | `products.html`, `js/smart-search.js` | 9 |
| **Admin**: add, edit and delete products, and change order status | `admin.html` | 7 |
| **Product images** stored in Supabase Storage (bucket `product-images`, admin-only upload) | `admin.html`, `database/database.sql` §6 | – |
| **Analytics dashboard**: KPIs, charts and low-stock list | `dashboard.html` | 8 |
| Row Level Security on every table | `database/database.sql` | 4, 6, 10 |
| Deployed on GitHub Pages | – | 10 |

## Technologies

HTML5 · CSS3 (responsive, no framework) · JavaScript (no build step) · Supabase (PostgreSQL, Auth, REST API, RLS) · Chart.js (dashboard charts, from a CDN) · GitHub · GitHub Pages

## Project structure

```
├── index.html               Home: categories, new products, smart search box
├── products.html            Catalogue, filters, sorting, smart search
├── product-detail.html      One product
├── cart.html                Shopping cart
├── checkout.html            Shipping form → creates the order
├── order-confirmation.html  Thank-you page
├── my-orders.html           The customer's own orders (cancel)
├── login.html / register.html
├── admin.html               Product + order management (admins only)
├── dashboard.html           Analytics (admins only)
├── about.html
├── css/style.css
├── js/
│   ├── supabase.js          Supabase URL + anon key  ← edit this
│   ├── app.js               Shared: header, cart helpers, auth helpers, product card
│   ├── home.js  products.js  smart-search.js  detail.js
│   ├── cart.js  checkout.js  confirmation.js  orders.js
│   ├── auth.js  admin.js  dashboard.js
├── database/
│   ├── database.sql         Tables, triggers, RLS policies, views, sample products
│   ├── sample-orders.sql    Optional order history for the dashboard
│   └── analytics.sql        Lab 8 KPI queries + RLS check queries
├── docs/
│   ├── rest-api.md          curl tests for GET / POST / PATCH / DELETE (Lab 7)
│   ├── security-review.md   Five risks and how they are handled
│   └── image-credits.md     Unsplash photographers for the product photos
└── README.md
```

## Database structure

Five tables, named as in the project brief (Part B): `category`, `product`, `customers`, `orders`, `order_items`. The `orders` table links to the Supabase Auth user (UUID), as described in the Lab 6 schema note.

```mermaid
erDiagram
    AUTH_USERS ||--|| CUSTOMER : "has profile"
    AUTH_USERS ||--o{ ORDER : places
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : "appears in"
    CATEGORY ||--o{ PRODUCT : groups

    CATEGORY {
        serial category_id PK
        text category_name "NOT NULL, UNIQUE"
    }
    PRODUCT {
        serial product_id PK
        text name "NOT NULL"
        text description
        numeric price "NOT NULL, >= 0"
        int stock "NOT NULL, >= 0"
        text image_url "link to the photo in Supabase Storage"
        int category_id FK
        timestamptz created_at
    }
    CUSTOMER {
        serial customer_id PK
        text name "NOT NULL"
        text email "NOT NULL, UNIQUE"
        timestamptz created_at
        uuid auth_user_id FK "UNIQUE"
        boolean is_admin
    }
    ORDER {
        bigserial order_id PK
        uuid customer_id FK
        timestamptz order_date
        text status "Pending/Paid/Processing/Shipped/Delivered/Cancelled"
        numeric total
        text shipping_name
        text shipping_address
        text phone
    }
    ORDER_ITEM {
        serial order_item_id PK
        bigint order_id FK
        int product_id FK
        int quantity "> 0"
        numeric price
    }
```

**Database logic (triggers in `database.sql`):**
- When someone registers, a `customers` row is created automatically.
- When an order item is saved, the database checks stock, uses the real product price, and reduces the stock.
- The order total is always calculated from its items, so the browser can't send a fake total.
- When an order is cancelled, its items go back into stock.

**Analytics views** (the Lab 8 queries): `v_kpi_summary`, `v_top_products`, `v_revenue_by_category`, `v_monthly_sales`, `v_order_status`, `v_low_stock`.

## How to run the project

1. **Create the Supabase project.** Go to supabase.com → New project.
2. **Create the database.** Open SQL Editor → New query, paste all of `database/database.sql`, then click **Run**.
3. **Turn off email confirmation (for class testing).** Authentication → Sign In / Providers → Email → turn off "Confirm email".
4. **Connect the website.** Copy the Project URL and the anon/publishable key (Project Settings → API) into `js/supabase.js`.
5. **Open the site.** Use VS Code Live Server, or `python -m http.server`, or just push to GitHub Pages.
6. **Register an account** on the site, then make it an admin in the SQL Editor:
   ```sql
   UPDATE customers SET is_admin = true WHERE email = 'you@example.com';
   ```
7. *(Optional)* Run `database/sample-orders.sql` so the dashboard has six months of orders to show.

### Deploy to GitHub Pages
Repository → Settings → Pages → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)` → Save. After 1–2 minutes the site is live at `https://USERNAME.github.io/REPO/`. Every `git push` to `main` redeploys it.

## Smart search (Lab 9 + Part F)

`js/smart-search.js` reads a query in three steps:

1. **Rules** pick out the price (`under 100`, `below 50`, `over 200`, `between 50 and 200`, `50-200`), stock words (`in stock`, `available`), and category words (`calculator`, `textbooks`, `laptop`, `stationery`, `merchandise`).
2. **The database filters** with `.gte/.lte("price")`, `.gt("stock", 0)`, `.in("category_id")` and `.or(name.ilike…, description.ilike…)`, so results always come from Supabase.
3. **Scoring** (as in Lab 9) ranks the results: +3 when a keyword is in the name, +1 in the description or category, and +2 when all keywords match.

The page shows what it understood, for example *Max AED 100 · Category: Calculators · "scientific"*.

| Query | Result |
|---|---|
| `scientific calculator under 100` | Casio fx-991EX, fx-82MS |
| `accessories under 200` | Mouse, backpack, USB-C hub |
| `notebook pen under 30 in stock` | Gel Pen Set, Mechanical Pencil Kit |
| `laptop between 2000 and 3000` | Lenovo IdeaPad |
| `budget notebook computer` ❌ | "notebook" is read as the *Notebooks & Stationery* category, and "budget" and "computer" match nothing there, so there are no results, although the user meant a cheap laptop |

**Reflection:** This is pattern matching, not AI. It only understands the exact words and patterns we coded. A real AI search would use embeddings or a language model, so "cheap", "budget-friendly" or "notebook computer" would be understood by meaning, not spelling. That needs a secret API key, and a secret key can't be kept in a static GitHub Pages site. It would need a server, such as a Supabase Edge Function.

## Security

The five risks and how each one is handled are in [docs/security-review.md](docs/security-review.md). In short, every table has RLS turned on; customers only see and cancel their own orders; only admins can change products; prices, totals and stock are enforced by the database; all text from the database is escaped before it goes on the page.
