-- Phase H: block persistence. Blocks are the storage unit for the block
-- editor (user-owned BlockEditor.tsx). Each block is an independent content
-- unit (text / image / component / row) the editor composes into pages. We
-- store them as a flat table keyed by id; the editor owns the composition.
CREATE TABLE IF NOT EXISTS blocks (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL DEFAULT 'text',
    title TEXT,
    content TEXT,
    meta TEXT,
    page_id TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_blocks_page ON blocks (page_id, position);
