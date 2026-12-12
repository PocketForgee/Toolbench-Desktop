//! App data in one SQLite file: recents, pins, settings, trackers, pipelines, presets.
//! Owned by Rust so it survives WebView data resets and backs up as one file.

use rusqlite::{Connection, OptionalExtension, params};
use serde::Serialize;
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
const MIGRATIONS: &[&str] = &["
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
"];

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
