-- Full-text search over items (spec §5.1). External-content FTS5 table kept in sync by triggers.
CREATE VIRTUAL TABLE items_fts USING fts5(title, description, sku, tags, notes, content='items', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2');
--> statement-breakpoint
CREATE TRIGGER items_fts_ai AFTER INSERT ON items BEGIN
  INSERT INTO items_fts(rowid, title, description, sku, tags, notes) VALUES (new.rowid, new.title, new.description, new.sku, new.tags, new.notes);
END;
--> statement-breakpoint
CREATE TRIGGER items_fts_ad AFTER DELETE ON items BEGIN
  INSERT INTO items_fts(items_fts, rowid, title, description, sku, tags, notes) VALUES ('delete', old.rowid, old.title, old.description, old.sku, old.tags, old.notes);
END;
--> statement-breakpoint
CREATE TRIGGER items_fts_au AFTER UPDATE OF title, description, sku, tags, notes ON items BEGIN
  INSERT INTO items_fts(items_fts, rowid, title, description, sku, tags, notes) VALUES ('delete', old.rowid, old.title, old.description, old.sku, old.tags, old.notes);
  INSERT INTO items_fts(rowid, title, description, sku, tags, notes) VALUES (new.rowid, new.title, new.description, new.sku, new.tags, new.notes);
END;
