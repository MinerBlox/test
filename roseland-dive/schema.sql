CREATE TABLE IF NOT EXISTS game (id INTEGER PRIMARY KEY CHECK(id=1), data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS dives (dive_date TEXT PRIMARY KEY, data TEXT NOT NULL, invite_only INTEGER NOT NULL DEFAULT 0 CHECK(invite_only IN (0,1)));
CREATE TABLE IF NOT EXISTS dive_state (id INTEGER PRIMARY KEY CHECK(id=1), dive_date TEXT NOT NULL);

-- Additive scoring migration. No existing dive rows are modified.
CREATE TABLE IF NOT EXISTS dive_runs (
 browser TEXT NOT NULL,
 run_id TEXT NOT NULL,
 edition_date TEXT NOT NULL,
 played_at TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('first','replay','past')),
 score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 700),
 results TEXT NOT NULL,
 visibility TEXT NOT NULL DEFAULT 'pending' CHECK(visibility IN ('pending','private','public')),
 name TEXT,
 PRIMARY KEY(browser,run_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS dive_runs_first ON dive_runs(browser,edition_date) WHERE kind='first';
CREATE INDEX IF NOT EXISTS dive_runs_ranking ON dive_runs(edition_date,kind,score DESC);

-- Reversible exclusions; original runs and consent remain intact.
CREATE TABLE IF NOT EXISTS dive_test_runs (
 browser TEXT NOT NULL,
 run_id TEXT NOT NULL,
 PRIMARY KEY(browser,run_id),
 FOREIGN KEY(browser,run_id) REFERENCES dive_runs(browser,run_id) ON DELETE CASCADE
);

-- Future editions are private until their UK publication date.
CREATE TABLE IF NOT EXISTS scheduled_dives (dive_date TEXT PRIMARY KEY, data TEXT NOT NULL);
