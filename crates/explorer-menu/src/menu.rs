//! Which tools the selection gets. The table is written from the tool catalog by tests/explorer.test.ts.

use std::sync::OnceLock;

pub struct Tool {
    pub id: &'static str,
    pub title: &'static str,
    /// Opens in Toolbench itself rather than in the small window.
    pub app: bool,
    /// Takes a selection of several files.
    many: bool,
}

struct Kind {
    exts: Vec<&'static str>,
    top: Vec<&'static str>,
    groups: Vec<(&'static str, Vec<&'static str>)>,
}

struct Table {
    tools: Vec<Tool>,
    kinds: Vec<Kind>,
}

/// The menu for one selection.
pub struct Plan {
    pub top: Vec<&'static Tool>,
    pub groups: Vec<(&'static str, Vec<&'static Tool>)>,
}

fn table() -> &'static Table {
    static T: OnceLock<Table> = OnceLock::new();
    T.get_or_init(|| parse(include_str!("../menu.tsv")))
}

fn parse(text: &'static str) -> Table {
    let mut t = Table {
        tools: Vec::new(),
        kinds: Vec::new(),
    };
    for line in text.lines() {
        let mut p = line.split('\t');
        match p.next() {
            Some("t") => {
                if let (Some(id), Some(title), Some(at), Some(n)) =
                    (p.next(), p.next(), p.next(), p.next())
                {
                    t.tools.push(Tool {
                        id,
                        title,
                        app: at == "app",
                        many: n == "many",
                    });
                }
            }
            Some("e") => {
                if let (Some(exts), Some(top)) = (p.next(), p.next()) {
                    t.kinds.push(Kind {
                        exts: exts.split(' ').collect(),
                        top: top.split(' ').collect(),
                        groups: p
                            .filter_map(|g| g.split_once('='))
                            .map(|(name, ids)| (name, ids.split(' ').collect()))
                            .collect(),
                    });
                }
            }
            _ => {}
        }
    }
    t
}

/// How a type takes a tool: not at all, only beside a file of the tool's main type (+), or by itself.
fn takes(k: &Kind, id: &str) -> Option<bool> {
    if k.top.contains(&id) {
        return Some(true);
    }
    k.groups.iter().flat_map(|g| &g.1).find_map(|x| {
        if *x == id {
            Some(true)
        } else if x.strip_prefix('+') == Some(id) {
            Some(false)
        } else {
            None
        }
    })
}

/// The menu for files with these extensions (lower case, each listed once); None when one of them isn't supported.
pub fn plan(exts: &[String], files: usize) -> Option<Plan> {
    let t = table();
    let kinds = exts
        .iter()
        .map(|e| t.kinds.iter().find(|k| k.exts.contains(&e.as_str())))
        .collect::<Option<Vec<_>>>()?;
    let fits = |id: &str| {
        let id = id.trim_start_matches('+');
        let tool = t.tools.iter().find(|x| x.id == id)?;
        let how = kinds
            .iter()
            .map(|k| takes(k, id))
            .collect::<Option<Vec<_>>>()?;
        ((files < 2 || tool.many) && how.contains(&true)).then_some(tool)
    };
    let mut top: Vec<&Tool> = Vec::new();
    let mut groups: Vec<(&str, Vec<&Tool>)> = Vec::new();
    for k in &kinds {
        for tool in k.top.iter().filter_map(|id| fits(id)) {
            if top.len() < 8 && !top.iter().any(|x| x.id == tool.id) {
                top.push(tool);
            }
        }
        for (name, ids) in &k.groups {
            let new: Vec<&Tool> = ids
                .iter()
                .filter_map(|id| fits(id))
                .filter(|x| !groups.iter().any(|g| g.1.iter().any(|y| y.id == x.id)))
                .collect();
            if new.is_empty() {
                continue;
            }
            match groups.iter_mut().find(|g| g.0 == *name) {
                Some(g) => g.1.extend(new),
                None => groups.push((name, new)),
            }
        }
    }
    (!top.is_empty() || !groups.is_empty()).then_some(Plan { top, groups })
}

pub fn ext_of(name: &str) -> Option<String> {
    let (stem, ext) = name.rsplit_once('.')?;
    (!stem.is_empty()).then(|| ext.to_lowercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ids(exts: &[&str], files: usize) -> Vec<&'static str> {
        let e: Vec<String> = exts.iter().map(|s| s.to_string()).collect();
        plan(&e, files).map_or(Vec::new(), |p| {
            let all = p.groups.into_iter().flat_map(|g| g.1);
            p.top.into_iter().chain(all).map(|t| t.id).collect()
        })
    }

    #[test]
    fn a_type_gets_its_own_tools_and_an_unknown_one_gets_no_menu() {
        assert!(ids(&["pdf"], 1).contains(&"compress-pdf"));
        assert!(!ids(&["pdf"], 1).contains(&"image-compressor"));
        assert!(ids(&["exe"], 1).is_empty());
        assert!(ids(&["pdf", "exe"], 2).is_empty());
    }

    #[test]
    fn several_files_get_only_tools_that_take_them_all() {
        assert!(ids(&["pdf"], 1).contains(&"pdf-viewer"));
        assert!(!ids(&["pdf"], 2).contains(&"pdf-viewer"));
        assert!(ids(&["pdf"], 2).contains(&"merge-pdf"));
        let mixed = ids(&["jpg", "pdf"], 2);
        assert!(mixed.contains(&"zip-creator") && !mixed.contains(&"compress-pdf"));
    }

    #[test]
    fn a_cover_photo_needs_its_song() {
        let tags = "id3-tag-and-album-art-editor";
        assert!(ids(&["mp3"], 1).contains(&tags));
        assert!(ids(&["jpg", "mp3"], 2).contains(&tags));
        assert!(!ids(&["jpg"], 1).contains(&tags));
        assert!(!ids(&["jpg", "png"], 2).contains(&tags));
    }

    #[test]
    fn extensions() {
        assert_eq!(ext_of("A.b.PDF").as_deref(), Some("pdf"));
        assert_eq!(ext_of(".env").as_deref(), None);
        assert_eq!(ext_of("none"), None);
    }
}
