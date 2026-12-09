PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS wallets(uid TEXT PRIMARY KEY,balance INTEGER NOT NULL DEFAULT 0 CHECK(typeof(balance)='integer' AND balance>=0),revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0));
CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY,name TEXT NOT NULL,slot TEXT NOT NULL,price INTEGER NOT NULL CHECK(typeof(price)='integer' AND price>=0),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN(0,1)));
CREATE TABLE IF NOT EXISTS inventory(uid TEXT NOT NULL REFERENCES wallets(uid),item_id TEXT NOT NULL REFERENCES products(id),acquired_at TEXT NOT NULL,PRIMARY KEY(uid,item_id));
CREATE TABLE IF NOT EXISTS operations(uid TEXT NOT NULL REFERENCES wallets(uid),request_id TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN('purchase','opening')),item_id TEXT REFERENCES products(id),delta INTEGER NOT NULL CHECK(typeof(delta)='integer'),created_at TEXT NOT NULL,PRIMARY KEY(uid,request_id));
CREATE UNIQUE INDEX IF NOT EXISTS one_opening_per_wallet ON operations(uid) WHERE kind='opening';
CREATE TABLE IF NOT EXISTS ledger(uid TEXT NOT NULL,request_id TEXT NOT NULL,kind TEXT NOT NULL,item_id TEXT,amount INTEGER NOT NULL,balance_after INTEGER NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(uid,request_id),FOREIGN KEY(uid,request_id) REFERENCES operations(uid,request_id));
CREATE INDEX IF NOT EXISTS ledger_recent ON ledger(uid,created_at DESC,request_id);
CREATE TABLE IF NOT EXISTS profiles(uid TEXT PRIMARY KEY REFERENCES wallets(uid),look_json TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0);
CREATE TRIGGER IF NOT EXISTS purchase_guard BEFORE INSERT ON operations WHEN NEW.kind='purchase' BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM products WHERE id=NEW.item_id AND active=1) THEN RAISE(ABORT,'PRODUCT_UNAVAILABLE') END;
 SELECT CASE WHEN NEW.delta != -(SELECT price FROM products WHERE id=NEW.item_id) THEN RAISE(ABORT,'PRICE_CHANGED') END;
 SELECT CASE WHEN EXISTS(SELECT 1 FROM inventory WHERE uid=NEW.uid AND item_id=NEW.item_id) THEN RAISE(ABORT,'ALREADY_OWNED') END;
 SELECT CASE WHEN (SELECT balance FROM wallets WHERE uid=NEW.uid)+NEW.delta<0 THEN RAISE(ABORT,'INSUFFICIENT_FUNDS') END;
END;
CREATE TRIGGER IF NOT EXISTS opening_guard BEFORE INSERT ON operations WHEN NEW.kind='opening' BEGIN
 SELECT CASE WHEN NEW.item_id IS NOT NULL OR NEW.delta<0 OR (SELECT balance FROM wallets WHERE uid=NEW.uid)+NEW.delta!=99999 THEN RAISE(ABORT,'INVALID_OPENING') END;
END;
CREATE TRIGGER IF NOT EXISTS apply_operation AFTER INSERT ON operations BEGIN
 UPDATE wallets SET balance=balance+NEW.delta,revision=revision+1 WHERE uid=NEW.uid;
 INSERT INTO inventory(uid,item_id,acquired_at) SELECT NEW.uid,NEW.item_id,NEW.created_at WHERE NEW.kind='purchase';
 INSERT INTO ledger(uid,request_id,kind,item_id,amount,balance_after,created_at) SELECT NEW.uid,NEW.request_id,NEW.kind,NEW.item_id,NEW.delta,balance,NEW.created_at FROM wallets WHERE uid=NEW.uid;
END;
CREATE TRIGGER IF NOT EXISTS ledger_no_update BEFORE UPDATE ON ledger BEGIN SELECT RAISE(ABORT,'IMMUTABLE_LEDGER'); END;
CREATE TRIGGER IF NOT EXISTS ledger_no_delete BEFORE DELETE ON ledger BEGIN SELECT RAISE(ABORT,'IMMUTABLE_LEDGER'); END;
CREATE TRIGGER IF NOT EXISTS operations_no_update BEFORE UPDATE ON operations BEGIN SELECT RAISE(ABORT,'IMMUTABLE_OPERATION'); END;
CREATE TRIGGER IF NOT EXISTS operations_no_delete BEFORE DELETE ON operations BEGIN SELECT RAISE(ABORT,'IMMUTABLE_OPERATION'); END;
