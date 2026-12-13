//! The playgrounds' page server. Code typed in a playground is served from its own `sandbox:` origin with a CSP
//! that allows inline script but no network at all. The frame is also sandboxed without same-origin, so the code
//! can't reach the app, its IPC or the internet; the app's own CSP (inherited by srcdoc frames) would block it anyway.

use std::borrow::Cow;
use std::collections::VecDeque;
use std::sync::Mutex;

use tauri::State;
use tauri::http::{Request, Response, StatusCode};

/// The last few pages, by random token. Old ones are dropped, so a frame can't be reopened much later.
#[derive(Default)]
pub struct Pages(Mutex<VecDeque<(String, String)>>);

const KEEP: usize = 6;
const MAX: usize = 2 << 20;
const CSP: &str = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; \
img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'";

fn token() -> Result<String, String> {
    let mut b = [0u8; 16];
    getrandom::fill(&mut b).map_err(|e| e.to_string())?;
    Ok(b.iter().map(|x| format!("{x:02x}")).collect())
}

/// Keeps a page and returns the token to load it by (`sandbox://localhost/<token>`).
#[tauri::command]
pub fn sandbox_put(s: State<Pages>, html: String) -> Result<String, String> {
    if html.len() > MAX {
        return Err("The page is over 2 MB. Make it smaller to run it.".into());
    }
    let t = token()?;
    let mut q = s.0.lock().map_err(|_| "busy".to_string())?;
    q.push_back((t.clone(), html));
    while q.len() > KEEP {
        q.pop_front();
    }
    Ok(t)
}

pub fn serve(pages: &Pages, req: &Request<Vec<u8>>) -> Response<Cow<'static, [u8]>> {
    let want = req.uri().path().trim_start_matches('/');
    let page = pages
        .0
        .lock()
        .ok()
        .and_then(|q| q.iter().find(|(t, _)| t == want).map(|(_, h)| h.clone()));
    let (status, body) = match page {
        Some(h) => (StatusCode::OK, h),
        None => (
            StatusCode::NOT_FOUND,
            String::from("Run the playground again."),
        ),
    };
    Response::builder()
        .status(status)
        .header("Content-Type", "text/html; charset=utf-8")
        .header("Content-Security-Policy", CSP)
        .header("X-Content-Type-Options", "nosniff")
        .header("Cache-Control", "no-store")
        .body(Cow::Owned(body.into_bytes()))
        .unwrap_or_else(|_| Response::new(Cow::Borrowed(&b""[..])))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serves_the_latest_pages_with_the_csp() {
        let p = Pages::default();
        let mut q = p.0.lock().unwrap();
        for i in 0..8 {
            q.push_back((format!("t{i}"), format!("page {i}")));
            while q.len() > KEEP {
                q.pop_front();
            }
        }
        drop(q);
        let get = |path: &str| serve(&p, &Request::builder().uri(path).body(Vec::new()).unwrap());
        let r = get("sandbox://localhost/t7");
        assert_eq!(r.status(), StatusCode::OK);
        assert_eq!(&**r.body(), b"page 7");
        assert!(
            r.headers()["Content-Security-Policy"]
                .to_str()
                .unwrap()
                .starts_with("default-src 'none'")
        );
        assert_eq!(
            get("http://sandbox.localhost/t0").status(),
            StatusCode::NOT_FOUND
        );
        assert_eq!(get("http://sandbox.localhost/t2").status(), StatusCode::OK);
    }
}
