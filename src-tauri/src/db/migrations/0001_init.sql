-- Seed tables for the Master skeleton (mirrors database.json + auth needs).
CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT
);

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    token TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS storage (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT
);

-- Default admin seeded at boot (see auth.rs ensure_default_user).
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('force_pw_change', '1');
INSERT OR IGNORE INTO app_meta (key, value) VALUES ('db_migration', '1');
