//! App data in one SQLite file: recents, pins, settings, trackers, pipelines, presets.
//! Owned by Rust so it survives WebView data resets and backs up as one file.

use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use std::path::Path;

pub use rusqlite::Error;

/// The 8 starter pins (src/core/search.ts PINNED).
pub const DEFAULT_PINS: [&str; 8] = [
    "image-compressor",
    "merge-pdf",
    "images-to-pdf",
    "json-formatter",
    "qr-code-generator",
    "emi-calculator",
    "word-counter",
    "password-generator",
];
const RECENTS_MAX: i64 = 50;

/// Append-only: each entry upgrades the schema by one version (PRAGMA user_version).
const MIGRATIONS: &[&str] = &[
    "
CREATE TABLE recents (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE pins (id TEXT PRIMARY KEY, pos INTEGER NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE tracker_series (
  id INTEGER PRIMARY KEY, tool TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE tracker_entries (
  series INTEGER NOT NULL REFERENCES tracker_series(id) ON DELETE CASCADE,
  day TEXT NOT NULL, value REAL NOT NULL, PRIMARY KEY (series, day));
CREATE TABLE pipelines (
  id INTEGER PRIMARY KEY, steps TEXT NOT NULL UNIQUE, uses INTEGER NOT NULL DEFAULT 0,
  saved INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL);
CREATE TABLE presets (
  id INTEGER PRIMARY KEY, tool TEXT NOT NULL, name TEXT NOT NULL, opts TEXT NOT NULL,
  UNIQUE (tool, name));
",
    "
CREATE TABLE docs (
  id TEXT PRIMARY KEY, tool TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  schema INTEGER NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL);
CREATE INDEX docs_by_tool ON docs (tool, updated);
CREATE TABLE records (
  id INTEGER PRIMARY KEY, tool TEXT NOT NULL, at INTEGER NOT NULL, data TEXT NOT NULL);
CREATE INDEX records_by_tool ON records (tool, at);
",
];

#[derive(Debug, Serialize, PartialEq)]
pub struct Recent {
    pub id: String,
    pub at: i64,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Series {
    pub id: i64,
    pub name: String,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Entry {
    pub series: i64,
    pub day: String,
    pub value: f64,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Pipeline {
    pub id: i64,
    /// Tool ids in order, e.g. ["image-compressor", "zip-creator"].
    pub steps: Vec<String>,
    pub uses: i64,
    pub saved: bool,
}

/// A studio document without its body, for lists.
#[derive(Debug, Serialize, PartialEq)]
pub struct DocMeta {
    pub id: String,
    pub tool: String,
    pub title: String,
    pub schema: i64,
    pub created: i64,
    pub updated: i64,
    pub size: i64,
}

#[derive(Debug, Serialize, Deserialize, PartialEq)]
pub struct Doc {
    pub id: String,
    pub tool: String,
    pub title: String,
    pub body: String,
    pub schema: i64,
    pub created: i64,
    pub updated: i64,
}

#[derive(Debug, Serialize, Deserialize, PartialEq)]
pub struct Rec {
    pub id: i64,
    pub tool: String,
    pub at: i64,
    pub data: String,
}

/// Everything the user made, for "Back up all data" (recents are left out: they rebuild themselves).
#[derive(Debug, Serialize, Deserialize, Default)]
pub struct Dump {
    pub version: u32,
    pub settings: Vec<(String, String)>,
    pub pins: Vec<String>,
    pub series: Vec<(i64, String, String, i64)>,
    pub entries: Vec<(i64, String, f64)>,
    pub presets: Vec<(String, String, String)>,
    pub docs: Vec<Doc>,
    pub records: Vec<Rec>,
}

pub struct Db(Connection);

impl Db {
    pub fn open(path: &Path) -> Result<Self, Error> {
        Self::init(Connection::open(path)?)
    }

    pub fn memory() -> Result<Self, Error> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(c: Connection) -> Result<Self, Error> {
        c.execute_batch("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;")?;
        let v: i64 = c.query_row("PRAGMA user_version", [], |r| r.get(0))?;
        for (i, sql) in MIGRATIONS.iter().enumerate().skip(v as usize) {
            c.execute_batch(&format!(
                "BEGIN; {sql} PRAGMA user_version = {}; COMMIT;",
                i + 1
            ))?;
        }
        let db = Db(c);
        if db.setting("pins_init")?.is_none() {
            db.reset_pins()?;
        }
        Ok(db)
    }

    // ---------- recents ----------
    pub fn touch(&self, id: &str, at: i64) -> Result<(), Error> {
        self.0.execute(
            "INSERT OR REPLACE INTO recents (id, at) VALUES (?1, ?2)",
            params![id, at],
        )?;
        self.0.execute(
            "DELETE FROM recents WHERE id NOT IN (SELECT id FROM recents ORDER BY at DESC LIMIT ?1)",
            [RECENTS_MAX],
        )?;
        Ok(())
    }

    pub fn recents(&self) -> Result<Vec<Recent>, Error> {
        let mut s = self
            .0
            .prepare("SELECT id, at FROM recents ORDER BY at DESC")?;
        s.query_map([], |r| {
            Ok(Recent {
                id: r.get(0)?,
                at: r.get(1)?,
            })
        })?
        .collect()
    }

    pub fn clear_recents(&self) -> Result<(), Error> {
        self.0.execute("DELETE FROM recents", []).map(|_| ())
    }

    // ---------- pins ----------
    pub fn pins(&self) -> Result<Vec<String>, Error> {
        let mut s = self.0.prepare("SELECT id FROM pins ORDER BY pos")?;
        s.query_map([], |r| r.get(0))?.collect()
    }

    /// Returns true when the tool is pinned afterwards.
    pub fn toggle_pin(&self, id: &str) -> Result<bool, Error> {
        if self.0.execute("DELETE FROM pins WHERE id = ?1", [id])? > 0 {
            return Ok(false);
        }
        self.0.execute(
            "INSERT INTO pins (id, pos) VALUES (?1, (SELECT COALESCE(MAX(pos), -1) + 1 FROM pins))",
            [id],
        )?;
        Ok(true)
    }

    pub fn reset_pins(&self) -> Result<(), Error> {
        self.0.execute("DELETE FROM pins", [])?;
        for (i, id) in DEFAULT_PINS.iter().enumerate() {
            self.0.execute(
                "INSERT INTO pins (id, pos) VALUES (?1, ?2)",
                params![id, i as i64],
            )?;
        }
        self.set_setting("pins_init", "1")
    }

    // ---------- settings ----------
    pub fn setting(&self, key: &str) -> Result<Option<String>, Error> {
        self.0
            .query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| {
                r.get(0)
            })
            .optional()
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), Error> {
        self.0
            .execute(
                "INSERT OR REPLACE INTO settings (key, value) VALUES (?1, ?2)",
                [key, value],
            )
            .map(|_| ())
    }

    // ---------- trackers ----------
    pub fn series(&self, tool: &str) -> Result<Vec<Series>, Error> {
        let mut s = self
            .0
            .prepare("SELECT id, name FROM tracker_series WHERE tool = ?1 ORDER BY id")?;
        s.query_map([tool], |r| {
            Ok(Series {
                id: r.get(0)?,
                name: r.get(1)?,
            })
        })?
        .collect()
    }

    pub fn add_series(&self, tool: &str, name: &str, at: i64) -> Result<i64, Error> {
        self.0.execute(
            "INSERT INTO tracker_series (tool, name, created) VALUES (?1, ?2, ?3)",
            params![tool, name, at],
        )?;
        Ok(self.0.last_insert_rowid())
    }

    pub fn remove_series(&self, id: i64) -> Result<(), Error> {
        self.0
            .execute("DELETE FROM tracker_series WHERE id = ?1", [id])
            .map(|_| ())
    }

    /// `value: None` deletes the entry for that day.
    pub fn set_entry(&self, series: i64, day: &str, value: Option<f64>) -> Result<(), Error> {
        match value {
            Some(v) => self.0.execute(
                "INSERT OR REPLACE INTO tracker_entries (series, day, value) VALUES (?1, ?2, ?3)",
                params![series, day, v],
            ),
            None => self.0.execute(
                "DELETE FROM tracker_entries WHERE series = ?1 AND day = ?2",
                params![series, day],
            ),
        }
        .map(|_| ())
    }

    /// Entries of all series of a tool, from `from_day` (YYYY-MM-DD) on.
    pub fn entries(&self, tool: &str, from_day: &str) -> Result<Vec<Entry>, Error> {
        let mut s = self.0.prepare(
            "SELECT e.series, e.day, e.value FROM tracker_entries e JOIN tracker_series s ON s.id = e.series
             WHERE s.tool = ?1 AND e.day >= ?2 ORDER BY e.day",
        )?;
        s.query_map([tool, from_day], |r| {
            Ok(Entry {
                series: r.get(0)?,
                day: r.get(1)?,
                value: r.get(2)?,
            })
        })?
        .collect()
    }

    // ---------- pipelines ----------
    /// Counts a Send to chain. Returns the pipeline; `uses == 2` and `!saved` means: offer to save it.
    pub fn record_chain(&self, steps: &[String], at: i64) -> Result<Pipeline, Error> {
        let key = serde_json::to_string(steps).expect("strings serialize");
        self.0.execute(
            "INSERT INTO pipelines (steps, uses, last) VALUES (?1, 1, ?2)
             ON CONFLICT(steps) DO UPDATE SET uses = uses + 1, last = ?2",
            params![key, at],
        )?;
        self.0.query_row(
            "SELECT id, steps, uses, saved FROM pipelines WHERE steps = ?1",
            [key],
            row_pipeline,
        )
    }

    pub fn save_pipeline(&self, id: i64, saved: bool) -> Result<(), Error> {
        self.0
            .execute(
                "UPDATE pipelines SET saved = ?2 WHERE id = ?1",
                params![id, saved],
            )
            .map(|_| ())
    }

    pub fn pipelines(&self) -> Result<Vec<Pipeline>, Error> {
        let mut s = self.0.prepare(
            "SELECT id, steps, uses, saved FROM pipelines WHERE saved = 1 ORDER BY last DESC",
        )?;
        s.query_map([], row_pipeline)?.collect()
    }

    // ---------- studio documents ----------
    pub fn doc_list(&self, tool: Option<&str>) -> Result<Vec<DocMeta>, Error> {
        let mut s = self.0.prepare(
            "SELECT id, tool, title, schema, created, updated, length(body) FROM docs
             WHERE ?1 IS NULL OR tool = ?1 ORDER BY updated DESC",
        )?;
        s.query_map([tool], |r| {
            Ok(DocMeta {
                id: r.get(0)?,
                tool: r.get(1)?,
                title: r.get(2)?,
                schema: r.get(3)?,
                created: r.get(4)?,
                updated: r.get(5)?,
                size: r.get(6)?,
            })
        })?
        .collect()
    }

    pub fn doc_get(&self, id: &str) -> Result<Option<Doc>, Error> {
        self.0
            .query_row(
                "SELECT id, tool, title, body, schema, created, updated FROM docs WHERE id = ?1",
                [id],
                |r| {
                    Ok(Doc {
                        id: r.get(0)?,
                        tool: r.get(1)?,
                        title: r.get(2)?,
                        body: r.get(3)?,
                        schema: r.get(4)?,
                        created: r.get(5)?,
                        updated: r.get(6)?,
                    })
                },
            )
            .optional()
    }

    /// Writes the whole document; `updated` always moves forward, so lists sort by the latest edit.
    pub fn doc_put(
        &self,
        id: &str,
        tool: &str,
        title: &str,
        body: &str,
        schema: i64,
        now: i64,
    ) -> Result<i64, Error> {
        let prev: Option<i64> = self
            .0
            .query_row("SELECT updated FROM docs WHERE id = ?1", [id], |r| r.get(0))
            .optional()?;
        let at = prev.map_or(now, |p| now.max(p + 1));
        self.0.execute(
            "INSERT INTO docs (id, tool, title, body, schema, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
             ON CONFLICT (id) DO UPDATE SET title = ?3, body = ?4, schema = ?5, updated = ?6",
            params![id, tool, title, body, schema, at],
        )?;
        Ok(at)
    }

    pub fn doc_delete(&self, id: &str) -> Result<(), Error> {
        self.0
            .execute("DELETE FROM docs WHERE id = ?1", [id])
            .map(|_| ())
    }

    // ---------- log records ----------
    pub fn rec_list(&self, tool: &str, from: i64, to: i64) -> Result<Vec<Rec>, Error> {
        let mut s = self.0.prepare(
            "SELECT id, tool, at, data FROM records WHERE tool = ?1 AND at >= ?2 AND at < ?3 ORDER BY at, id",
        )?;
        s.query_map(params![tool, from, to], |r| {
            Ok(Rec {
                id: r.get(0)?,
                tool: r.get(1)?,
                at: r.get(2)?,
                data: r.get(3)?,
            })
        })?
        .collect()
    }

    /// Adds a record (`id` None) or replaces one of the same tool; returns its id.
    pub fn rec_put(&self, tool: &str, id: Option<i64>, at: i64, data: &str) -> Result<i64, Error> {
        match id {
            Some(id) => {
                let n = self.0.execute(
                    "UPDATE records SET at = ?3, data = ?4 WHERE id = ?1 AND tool = ?2",
                    params![id, tool, at, data],
                )?;
                if n == 0 {
                    return Err(Error::QueryReturnedNoRows);
                }
                Ok(id)
            }
            None => {
                self.0.execute(
                    "INSERT INTO records (tool, at, data) VALUES (?1, ?2, ?3)",
                    params![tool, at, data],
                )?;
                Ok(self.0.last_insert_rowid())
            }
        }
    }

    pub fn rec_delete(&self, id: i64) -> Result<(), Error> {
        self.0
            .execute("DELETE FROM records WHERE id = ?1", [id])
            .map(|_| ())
    }

    // ---------- backup ----------
    pub fn dump(&self) -> Result<Dump, Error> {
        let mut d = Dump {
            version: 1,
            ..Dump::default()
        };
        let mut s = self.0.prepare("SELECT key, value FROM settings")?;
        d.settings = s
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<_, _>>()?;
        d.pins = self.pins()?;
        let mut s = self
            .0
            .prepare("SELECT id, tool, name, created FROM tracker_series")?;
        d.series = s
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))?
            .collect::<Result<_, _>>()?;
        let mut s = self
            .0
            .prepare("SELECT series, day, value FROM tracker_entries")?;
        d.entries = s
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<_, _>>()?;
        let mut s = self.0.prepare("SELECT tool, name, opts FROM presets")?;
        d.presets = s
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<_, _>>()?;
        for m in self.doc_list(None)? {
            if let Some(doc) = self.doc_get(&m.id)? {
                d.docs.push(doc);
            }
        }
        let mut s = self
            .0
            .prepare("SELECT id, tool, at, data FROM records ORDER BY id")?;
        d.records = s
            .query_map([], |r| {
                Ok(Rec {
                    id: r.get(0)?,
                    tool: r.get(1)?,
                    at: r.get(2)?,
                    data: r.get(3)?,
                })
            })?
            .collect::<Result<_, _>>()?;
        Ok(d)
    }

    /// Replaces everything with a backup, in one transaction: on any error nothing changes.
    pub fn restore(&mut self, d: &Dump) -> Result<(), Error> {
        let t = self.0.transaction()?;
        t.execute_batch(
            "DELETE FROM settings; DELETE FROM pins; DELETE FROM tracker_entries; DELETE FROM tracker_series;
             DELETE FROM presets; DELETE FROM docs; DELETE FROM records;",
        )?;
        for (k, v) in &d.settings {
            t.execute("INSERT INTO settings (key, value) VALUES (?1, ?2)", [k, v])?;
        }
        for (i, id) in d.pins.iter().enumerate() {
            t.execute(
                "INSERT INTO pins (id, pos) VALUES (?1, ?2)",
                params![id, i as i64],
            )?;
        }
        for (id, tool, name, created) in &d.series {
            t.execute(
                "INSERT INTO tracker_series (id, tool, name, created) VALUES (?1, ?2, ?3, ?4)",
                params![id, tool, name, created],
            )?;
        }
        for (series, day, value) in &d.entries {
            t.execute(
                "INSERT INTO tracker_entries (series, day, value) VALUES (?1, ?2, ?3)",
                params![series, day, value],
            )?;
        }
        for (tool, name, opts) in &d.presets {
            t.execute(
                "INSERT INTO presets (tool, name, opts) VALUES (?1, ?2, ?3)",
                [tool, name, opts],
            )?;
        }
        for x in &d.docs {
            t.execute(
                "INSERT INTO docs (id, tool, title, body, schema, created, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                params![x.id, x.tool, x.title, x.body, x.schema, x.created, x.updated],
            )?;
        }
        for r in &d.records {
            t.execute(
                "INSERT INTO records (id, tool, at, data) VALUES (?1, ?2, ?3, ?4)",
                params![r.id, r.tool, r.at, r.data],
            )?;
        }
        t.commit()
    }

    // ---------- presets ----------
    pub fn save_preset(&self, tool: &str, name: &str, opts_json: &str) -> Result<(), Error> {
        self.0
            .execute(
                "INSERT OR REPLACE INTO presets (tool, name, opts) VALUES (?1, ?2, ?3)",
                [tool, name, opts_json],
            )
            .map(|_| ())
    }

    pub fn presets(&self, tool: &str) -> Result<Vec<(String, String)>, Error> {
        let mut s = self
            .0
            .prepare("SELECT name, opts FROM presets WHERE tool = ?1 ORDER BY name")?;
        s.query_map([tool], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect()
    }
}

fn row_pipeline(r: &rusqlite::Row) -> rusqlite::Result<Pipeline> {
    let steps: String = r.get(1)?;
    Ok(Pipeline {
        id: r.get(0)?,
        steps: serde_json::from_str(&steps).unwrap_or_default(),
        uses: r.get(2)?,
        saved: r.get::<_, i64>(3)? != 0,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_pins_then_toggle_and_reset() {
        let db = Db::memory().unwrap();
        assert_eq!(db.pins().unwrap(), DEFAULT_PINS);
        assert!(!db.toggle_pin("merge-pdf").unwrap());
        assert!(db.toggle_pin("zip-creator").unwrap());
        assert_eq!(db.pins().unwrap().last().unwrap(), "zip-creator");
        db.reset_pins().unwrap();
        assert_eq!(db.pins().unwrap(), DEFAULT_PINS);
    }

    #[test]
    fn recents_newest_first_unique_and_capped() {
        let db = Db::memory().unwrap();
        db.touch("a", 1).unwrap();
        db.touch("b", 2).unwrap();
        db.touch("a", 3).unwrap();
        let ids: Vec<_> = db.recents().unwrap().into_iter().map(|r| r.id).collect();
        assert_eq!(ids, ["a", "b"]);
        for i in 0..80 {
            db.touch(&format!("t{i}"), 10 + i).unwrap();
        }
        assert_eq!(db.recents().unwrap().len(), RECENTS_MAX as usize);
        db.clear_recents().unwrap();
        assert!(db.recents().unwrap().is_empty());
    }

    #[test]
    fn docs_put_get_list_delete() {
        let db = Db::memory().unwrap();
        assert_eq!(db.doc_put("a", "notes", "One", "{}", 1, 100).unwrap(), 100);
        db.doc_put("b", "kanban", "Board", "[]", 1, 200).unwrap();
        // An edit at an older clock still moves `updated` forward.
        assert_eq!(
            db.doc_put("a", "notes", "One!", "{\"x\":1}", 2, 50)
                .unwrap(),
            101
        );
        let d = db.doc_get("a").unwrap().unwrap();
        assert_eq!((d.title.as_str(), d.schema, d.created), ("One!", 2, 100));
        let ids: Vec<_> = db
            .doc_list(None)
            .unwrap()
            .into_iter()
            .map(|m| m.id)
            .collect();
        assert_eq!(ids, ["b", "a"]);
        assert_eq!(db.doc_list(Some("notes")).unwrap()[0].size, 7);
        db.doc_delete("a").unwrap();
        assert!(db.doc_get("a").unwrap().is_none());
    }

    #[test]
    fn records_add_replace_range_delete() {
        let db = Db::memory().unwrap();
        let a = db.rec_put("weight", None, 10, "{\"kg\":70}").unwrap();
        db.rec_put("weight", None, 20, "{\"kg\":71}").unwrap();
        db.rec_put("sugar", None, 15, "{}").unwrap();
        db.rec_put("weight", Some(a), 10, "{\"kg\":69}").unwrap();
        // A record can't be replaced through another tool.
        assert!(db.rec_put("sugar", Some(a), 10, "{}").is_err());
        let got: Vec<_> = db
            .rec_list("weight", 0, 100)
            .unwrap()
            .into_iter()
            .map(|r| r.data)
            .collect();
        assert_eq!(got, ["{\"kg\":69}", "{\"kg\":71}"]);
        assert_eq!(db.rec_list("weight", 15, 100).unwrap().len(), 1);
        db.rec_delete(a).unwrap();
        assert_eq!(db.rec_list("weight", 0, 100).unwrap().len(), 1);
    }

    #[test]
    fn backup_round_trip_with_1000_records_and_50_docs() {
        let db = Db::memory().unwrap();
        db.set_setting("theme", "dark").unwrap();
        let s = db.add_series("habit-tracker", "Read", 1).unwrap();
        db.set_entry(s, "2026-12-01", Some(1.0)).unwrap();
        for i in 0..1000 {
            db.rec_put("workout-log", None, i, &format!("{{\"n\":{i}}}"))
                .unwrap();
        }
        for i in 0..50 {
            db.doc_put(&format!("d{i}"), "notes", &format!("Note {i}"), "{}", 1, i)
                .unwrap();
        }
        let json = serde_json::to_string(&db.dump().unwrap()).unwrap();
        let mut other = Db::memory().unwrap();
        other.rec_put("junk", None, 1, "{}").unwrap();
        other
            .restore(&serde_json::from_str(&json).unwrap())
            .unwrap();
        assert_eq!(
            other.rec_list("workout-log", 0, i64::MAX).unwrap().len(),
            1000
        );
        assert!(other.rec_list("junk", 0, i64::MAX).unwrap().is_empty());
        assert_eq!(other.doc_list(None).unwrap().len(), 50);
        assert_eq!(other.setting("theme").unwrap().as_deref(), Some("dark"));
        assert_eq!(
            other.entries("habit-tracker", "2026-01-01").unwrap().len(),
            1
        );
        assert_eq!(serde_json::to_string(&other.dump().unwrap()).unwrap(), json);
    }

    #[test]
    fn version_one_database_upgrades_in_place() {
        let path = std::env::temp_dir().join(format!("utk-mig-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        {
            let c = Connection::open(&path).unwrap();
            c.execute_batch(&format!("{} PRAGMA user_version = 1;", MIGRATIONS[0]))
                .unwrap();
            c.execute("INSERT INTO settings (key, value) VALUES ('k', 'v')", [])
                .unwrap();
        }
        let db = Db::open(&path).unwrap();
        assert_eq!(db.setting("k").unwrap().as_deref(), Some("v"));
        db.doc_put("x", "notes", "t", "{}", 1, 1).unwrap();
        drop(db);
        let _ = std::fs::remove_file(&path);
    }

    #[test]
    fn settings_roundtrip() {
        let db = Db::memory().unwrap();
        assert_eq!(db.setting("theme").unwrap(), None);
        db.set_setting("theme", "dark").unwrap();
        assert_eq!(db.setting("theme").unwrap().as_deref(), Some("dark"));
    }

    #[test]
    fn tracker_entries_cascade_with_series() {
        let db = Db::memory().unwrap();
        let s = db.add_series("habit-tracker", "Read 20 min", 0).unwrap();
        db.set_entry(s, "2026-12-10", Some(1.0)).unwrap();
        db.set_entry(s, "2026-12-11", Some(1.0)).unwrap();
        db.set_entry(s, "2026-12-11", None).unwrap();
        assert_eq!(db.entries("habit-tracker", "2026-12-01").unwrap().len(), 1);
        assert!(
            db.entries("habit-tracker", "2026-12-11")
                .unwrap()
                .is_empty()
        );
        db.remove_series(s).unwrap();
        assert!(
            db.entries("habit-tracker", "2000-01-01")
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn chain_used_twice_is_offered_then_saved() {
        let db = Db::memory().unwrap();
        let steps = vec!["image-compressor".to_string(), "zip-creator".to_string()];
        assert_eq!(db.record_chain(&steps, 1).unwrap().uses, 1);
        let p = db.record_chain(&steps, 2).unwrap();
        assert_eq!((p.uses, p.saved), (2, false));
        assert!(db.pipelines().unwrap().is_empty());
        db.save_pipeline(p.id, true).unwrap();
        assert_eq!(db.pipelines().unwrap()[0].steps, steps);
    }

    #[test]
    fn reopen_keeps_data_and_schema() {
        let dir = std::env::temp_dir().join(format!("utk-db-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("t.sqlite");
        Db::open(&path).unwrap().set_setting("k", "v").unwrap();
        let db = Db::open(&path).unwrap();
        assert_eq!(db.setting("k").unwrap().as_deref(), Some("v"));
        drop(db);
        std::fs::remove_dir_all(&dir).ok();
    }
}
