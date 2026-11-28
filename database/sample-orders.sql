/* ==========================================================================
   sample-orders.sql  (OPTIONAL – run AFTER database.sql)

   The analytics dashboard (Lab 8) needs order history to show anything
   useful. Orders must belong to a real Supabase Auth user, so:

     1. Register at least one account on the website (two or three is better).
     2. Run this script in Supabase → SQL Editor.

   It creates about 40 orders spread over the last 6 months, randomly
   assigned to the registered users. The same triggers the website uses
   run here too: real prices are applied, stock is reduced, totals are
   calculated, and cancelled orders give their stock back.
   ========================================================================== */

DO $$
DECLARE
    users      UUID[];
    month_back INT;
    n          INT;
    new_order  BIGINT;
    item_count INT;
    pick       RECORD;
    statuses   TEXT[] := ARRAY['Delivered','Delivered','Delivered','Shipped','Processing','Paid','Cancelled'];
    final_status TEXT;
BEGIN
    SELECT array_agg(id) INTO users FROM auth.users;
    IF users IS NULL THEN
        RAISE EXCEPTION 'Register at least one account on the website first.';
    END IF;

    FOR month_back IN 0..5 LOOP
        -- more orders in recent months, so the trend line goes up
        FOR n IN 1..(4 + (5 - month_back)) LOOP

            INSERT INTO orders (customer_id, order_date, status, shipping_name, shipping_address, phone)
            VALUES (
                users[1 + floor(random() * array_length(users, 1))::int],
                date_trunc('month', now()) - make_interval(months => month_back)
                    + make_interval(days => floor(random() * 27)::int, hours => floor(random() * 23)::int),
                'Paid',
                'Sample Customer',
                'University Campus, Building ' || (1 + floor(random() * 9)::int),
                '+971500000000'
            )
            RETURNING order_id INTO new_order;

            item_count := 1 + floor(random() * 3)::int;
            FOR pick IN
                SELECT product_id FROM product
                WHERE stock > 15                       -- keep low-stock items untouched
                ORDER BY random()
                LIMIT item_count
            LOOP
                INSERT INTO order_items (order_id, product_id, quantity, price)
                VALUES (new_order, pick.product_id, 1 + floor(random() * 2)::int, 0);  -- price is replaced by the trigger
            END LOOP;

            -- older orders are mostly delivered; the newest month is still in progress
            IF month_back = 0 THEN
                final_status := (ARRAY['Paid','Processing','Shipped','Cancelled'])[1 + floor(random() * 4)::int];
            ELSE
                final_status := statuses[1 + floor(random() * array_length(statuses, 1))::int];
            END IF;

            IF final_status <> 'Paid' THEN
                UPDATE orders SET status = final_status WHERE order_id = new_order;
            END IF;
        END LOOP;
    END LOOP;
END $$;

-- Check the result
SELECT status, COUNT(*) FROM orders GROUP BY status;
