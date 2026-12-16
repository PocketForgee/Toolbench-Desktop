//! Plays a picked video in the web view. A picked file is only a content:// grant the page can't load, so the
//! file stays open here and is served from the `media:` origin with byte ranges, which is what a <video> asks for
//! when it seeks. Only the few most recent files stay open, each under a random token.

use std::borrow::Cow;
use std::collections::VecDeque;
use std::fs::File;
use std::io::{Read, Seek, SeekFrom};
use std::sync::Mutex;

use tauri::http::{Request, Response, StatusCode};
use tauri::{AppHandle, State};

use crate::jobs::{Src, cache, open};

const KEEP: usize = 3;
/// The most one response carries; the player asks again for the rest.
const CHUNK: u64 = 2 << 20;

#[derive(Default)]
pub struct Streams(Mutex<VecDeque<(String, File, u64, String)>>);

fn token() -> Result<String, String> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

/// Opens a picked file for playing and returns the token to load it by (`media://localhost/<token>`).
#[tauri::command]
pub fn media_open(
    app: AppHandle,
    s: State<Streams>,
    src: Src,
    mime: String,
) -> Result<String, String> {
    let f = open(&src, &cache(&app)?).map_err(|e| e.to_string())?;
    let len = f.metadata().map_err(|e| e.to_string())?.len();
    let t = token()?;
    let mut q = s.0.lock().map_err(|_| "busy".to_string())?;
    q.push_back((t.clone(), f, len, mime));
    while q.len() > KEEP {
        q.pop_front();
    }
    Ok(t)
}

/// `bytes=a-b`, `bytes=a-` or `bytes=-n`, as the first and last byte, clamped to the file.
fn range(h: Option<&str>, len: u64) -> Option<(u64, u64)> {
    let spec = h?.strip_prefix("bytes=")?.split(',').next()?.trim();
    let (a, b) = spec.split_once('-')?;
    let (start, end) = if a.is_empty() {
        let n: u64 = b.parse().ok()?;
        (len.saturating_sub(n), len.checked_sub(1)?)
    } else {
        let s: u64 = a.parse().ok()?;
        let e = if b.is_empty() {
            len.checked_sub(1)?
        } else {
            b.parse::<u64>().ok()?.min(len.checked_sub(1)?)
        };
        (s, e)
    };
    (start <= end && start < len).then_some((start, end))
}

pub fn serve(s: &Streams, req: &Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    let want = req.uri().path().trim_start_matches('/');
    let fail = |code: StatusCode| {
        Response::builder()
            .status(code)
            .body(Cow::Borrowed(&b""[..]))
            .unwrap_or_else(|_| Response::new(Cow::Borrowed(&b""[..])))
    };
    let Ok(mut q) = s.0.lock() else {
        return fail(StatusCode::SERVICE_UNAVAILABLE);
    };
    let Some((_, f, len, mime)) = q.iter_mut().find(|(t, ..)| t == want) else {
        return fail(StatusCode::NOT_FOUND);
    };
    let len = *len;
    let asked = req.headers().get("range").and_then(|v| v.to_str().ok());
    let (start, end, partial) = match range(asked, len) {
        Some((a, b)) => (a, b.min(a + CHUNK - 1), true),
        None if asked.is_some() => {
            return Response::builder()
                .status(StatusCode::RANGE_NOT_SATISFIABLE)
                .header("Content-Range", format!("bytes */{len}"))
                .body(Cow::Borrowed(&b""[..]))
                .unwrap_or_else(|_| Response::new(Cow::Borrowed(&b""[..])));
        }
        // No range: the start of the file, as a partial answer so the player keeps asking by range.
        None => (0, len.saturating_sub(1).min(CHUNK - 1), true),
    };
    let mut buf = vec![0u8; (end + 1 - start) as usize];
    if len == 0 || f.seek(SeekFrom::Start(start)).is_err() || f.read_exact(&mut buf).is_err() {
        return fail(StatusCode::INTERNAL_SERVER_ERROR);
    }
    Response::builder()
        .status(if partial {
            StatusCode::PARTIAL_CONTENT
        } else {
            StatusCode::OK
        })
        .header("Content-Type", mime.as_str())
        .header("Accept-Ranges", "bytes")
        .header("Content-Range", format!("bytes {start}-{end}/{len}"))
        .header("Content-Length", buf.len().to_string())
        .header("Cache-Control", "no-store")
        .header("Access-Control-Allow-Origin", "*")
        .body(Cow::Owned(buf))
        .unwrap_or_else(|_| Response::new(Cow::Borrowed(&b""[..])))
}

#[cfg(test)]
mod tests {
    use super::range;

    #[test]
    fn reads_the_ranges_a_player_asks_for() {
        assert_eq!(range(Some("bytes=0-"), 100), Some((0, 99)));
        assert_eq!(range(Some("bytes=10-19"), 100), Some((10, 19)));
        assert_eq!(range(Some("bytes=90-500"), 100), Some((90, 99)));
        assert_eq!(range(Some("bytes=-10"), 100), Some((90, 99)));
        assert_eq!(range(Some("bytes=100-"), 100), None);
        assert_eq!(range(Some("items=0-1"), 100), None);
        assert_eq!(range(None, 100), None);
        assert_eq!(range(Some("bytes=0-"), 0), None);
    }
}
