-- D1 owns the transaction for each Wrangler file import. Use a dedicated database.
CREATE TABLE IF NOT EXISTS plans (
  id TEXT PRIMARY KEY, brand TEXT NOT NULL, product TEXT NOT NULL, name TEXT NOT NULL,
  period TEXT NOT NULL CHECK (period IN ('monthly','annual','weekly'))
) STRICT;
CREATE TABLE IF NOT EXISTS observations (
  day TEXT PRIMARY KEY, captured TEXT NOT NULL, quotes INTEGER NOT NULL, usable INTEGER NOT NULL,
  basket_version TEXT NOT NULL, basket TEXT NOT NULL
) STRICT;
-- Only state transitions. A missing quote ends a series until it is seen again.
CREATE TABLE IF NOT EXISTS price_history (
  day TEXT NOT NULL REFERENCES observations(day) ON DELETE CASCADE,
  plan TEXT NOT NULL REFERENCES plans(id), code TEXT NOT NULL, channel TEXT NOT NULL,
  currency TEXT, amount REAL, net REAL, tax TEXT, status TEXT NOT NULL, kind TEXT,
  stale INTEGER, eligible INTEGER, usable INTEGER NOT NULL, fx_valid INTEGER,
  PRIMARY KEY(day,plan,code,channel)
) STRICT;
CREATE INDEX IF NOT EXISTS quote_changes ON price_history(plan,code,channel,day);
CREATE TABLE IF NOT EXISTS exchange_rates (
  day TEXT NOT NULL REFERENCES observations(day) ON DELETE CASCADE,
  channel TEXT NOT NULL, currency TEXT NOT NULL, fx_date TEXT NOT NULL,
  usd_rate REAL NOT NULL CHECK(usd_rate>0), is_default INTEGER NOT NULL,
  PRIMARY KEY(day,channel,currency,fx_date)
) STRICT;
-- Some quotes use an older FX day than their peers. This is not a vendor repricing.
CREATE TABLE IF NOT EXISTS fx_exceptions (
  day TEXT NOT NULL REFERENCES observations(day) ON DELETE CASCADE,
  plan TEXT NOT NULL REFERENCES plans(id), code TEXT NOT NULL, channel TEXT NOT NULL,
  fx_date TEXT NOT NULL, PRIMARY KEY(day,plan,code,channel)
) STRICT;
CREATE TABLE IF NOT EXISTS daily_lowest_prices (
  day TEXT NOT NULL REFERENCES observations(day) ON DELETE CASCADE,
  plan TEXT NOT NULL REFERENCES plans(id), code TEXT, channel TEXT,
  lowest_usd REAL, us_price_usd REAL, discount REAL,
  PRIMARY KEY(day,plan)
) STRICT;
CREATE TABLE IF NOT EXISTS daily_country_index (
  day TEXT NOT NULL REFERENCES observations(day) ON DELETE CASCADE,
  code TEXT NOT NULL, coefficient REAL, rank INTEGER, sample_count INTEGER NOT NULL,
  cheaper INTEGER NOT NULL, basket_version TEXT NOT NULL,
  PRIMARY KEY(day,code)
) STRICT;
-- For a single series, filter by plan, code, channel and date range.
-- Missing observations are never filled forward. No FX fallback across channels.
CREATE VIEW IF NOT EXISTS usd_history AS
SELECT d.day, h.plan, h.code, h.channel, h.currency, h.amount, h.net, h.tax,
       r.fx_date, r.usd_rate, h.net*r.usd_rate/(CASE WHEN p.period='annual' THEN 12.0 ELSE 1 END) AS usd,
       p.period
FROM price_history h JOIN plans p ON p.id=h.plan
JOIN observations d ON d.day>=h.day AND d.day<COALESCE((
  SELECT MIN(next.day) FROM price_history next
  WHERE next.plan=h.plan AND next.code=h.code AND next.channel=h.channel AND next.day>h.day
),'9999-12-31')
LEFT JOIN fx_exceptions e ON e.day=d.day AND e.plan=h.plan AND e.code=h.code AND e.channel=h.channel
JOIN exchange_rates r ON r.day=d.day AND r.channel=h.channel AND r.currency=h.currency
  AND CASE WHEN e.fx_date IS NULL THEN r.is_default=1 ELSE r.fx_date=e.fx_date END
WHERE h.usable=1;
