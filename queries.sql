-- Paste these one at a time into the SQL client. Press Ctrl+C to leave a live result.

-- 0. Optional: tableau view (results print as a scrolling table)
SET 'sql-client.execution.result-mode' = 'tableau';

-- 1. The raw stream: events never stop
SELECT * FROM orders;

-- 2. Windows: orders and revenue per restaurant, every 10 seconds
SELECT window_end,
       CASE restaurant_id WHEN 1 THEN 'Pizza Palace' WHEN 2 THEN 'Biryani House'
            WHEN 3 THEN 'Burger Barn' WHEN 4 THEN 'Dosa Corner' ELSE 'Noodle Bar' END AS restaurant,
       COUNT(*)    AS orders,
       SUM(amount) AS revenue
FROM TABLE(TUMBLE(TABLE orders, DESCRIPTOR(ts), INTERVAL '10' SECOND))
GROUP BY window_start, window_end, restaurant_id;

-- 3. A real pipeline (source -> process -> sink): same card, 3+ orders in 10 seconds = suspicious
--    Runs in the background. See it at http://localhost:8081
--    Alerts appear in:  docker compose logs -f taskmanager
INSERT INTO fraud_alerts
SELECT window_end, card_id, COUNT(*), SUM(amount)
FROM TABLE(TUMBLE(TABLE orders, DESCRIPTOR(ts), INTERVAL '10' SECOND))
GROUP BY window_start, window_end, card_id
HAVING COUNT(*) >= 3;

-- 4. Crash demo (in another terminal):  docker compose restart taskmanager
--    Web UI shows the job go RESTARTING -> RUNNING, and alerts resume.
