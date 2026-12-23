-- Loaded automatically when the SQL client starts (tables only, no queries).

-- Source: fake order events, 20 per second
CREATE TABLE orders (
  order_id      BIGINT,
  restaurant_id INT,
  card_id       INT,
  amount        DECIMAL(6, 2),
  ts AS LOCALTIMESTAMP,                           -- event time
  WATERMARK FOR ts AS ts - INTERVAL '2' SECOND    -- "wait 2s for latecomers"
) WITH (
  'connector' = 'datagen',
  'rows-per-second' = '20',
  'fields.order_id.min' = '1',
  'fields.order_id.max' = '99999999',
  'fields.restaurant_id.min' = '1',
  'fields.restaurant_id.max' = '5',
  'fields.card_id.min' = '1',
  'fields.card_id.max' = '1000',
  'fields.amount.min' = '100',
  'fields.amount.max' = '900'
);

-- Sink: prints to the TaskManager log
CREATE TABLE fraud_alerts (
  window_end TIMESTAMP(3),
  card_id    INT,
  orders     BIGINT,
  total      DECIMAL(10, 2)
) WITH ('connector' = 'print');
