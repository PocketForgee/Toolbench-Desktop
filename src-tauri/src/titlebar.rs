//! Our own title bar (src/shell/desktop.tsx draws it). Moving the window is WebView2's job (`app-region: drag`). The
//! three buttons need Windows to see them as real caption buttons, or resting on Maximise never offers the snap
//! layouts. So a see-through child window lies over them, says which button a point is on, passes hover and press to
//! the page, and works the window itself. That also keeps the buttons working while a dialog covers the page.

use std::ptr::{null, null_mut};
use std::sync::Once;

use serde::Serialize;
use tauri::{Emitter, WebviewWindow};
use windows_sys::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows_sys::Win32::Graphics::Gdi::{BeginPaint, EndPaint, PAINTSTRUCT, ScreenToClient};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT, TrackMouseEvent,
};
use windows_sys::Win32::UI::WindowsAndMessaging::*;
use windows_sys::w;

const CLASS: *const u16 = w!("TOOLBENCH_CAPTION");

/// What the page draws: the button under the mouse and whether it is held down.
#[derive(Clone, Copy, PartialEq, Serialize)]
struct Look {
    over: Option<&'static str>,
    down: bool,
}
const PLAIN: Look = Look {
    over: None,
    down: false,
};

struct Caption {
    page: WebviewWindow,
    look: Look,
    pressed: u32,
}

/// The button at `x` in a strip of three equal ones: minimise, maximise, close.
fn button_at(x: i32, width: i32) -> u32 {
    match x * 3 / width.max(1) {
        ..=0 => HTMINBUTTON,
        1 => HTMAXBUTTON,
        _ => HTCLOSE,
    }
}

fn name(hit: u32) -> Option<&'static str> {
    match hit {
        HTMINBUTTON => Some("min"),
        HTMAXBUTTON => Some("max"),
        HTCLOSE => Some("close"),
        _ => None,
    }
}

impl Caption {
    fn show(&mut self, look: Look) {
        if look != self.look {
            self.look = look;
            let _ = self.page.emit_to(self.page.label(), "caption", look);
        }
    }
}

unsafe extern "system" fn proc(hwnd: HWND, msg: u32, wp: WPARAM, lp: LPARAM) -> LRESULT {
    // SAFETY: the pointer is the box `place` stored when it made this window; it is freed once, in WM_NCDESTROY, and
    // every message arrives on the thread that owns the window. No call below re-enters while `me` is in use.
    unsafe {
        let me = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut Caption;
        if me.is_null() {
            return DefWindowProcW(hwnd, msg, wp, lp);
        }
        let hit = wp as u32;
        match msg {
            WM_NCHITTEST => {
                let mut p = POINT {
                    x: (lp & 0xffff) as i16 as i32,
                    y: (lp >> 16 & 0xffff) as i16 as i32,
                };
                let mut r = RECT::default();
                ScreenToClient(hwnd, &mut p);
                GetClientRect(hwnd, &mut r);
                button_at(p.x, r.right) as LRESULT
            }
            WM_NCMOUSEMOVE => {
                let mut t = TRACKMOUSEEVENT {
                    cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE | TME_NONCLIENT,
                    hwndTrack: hwnd,
                    dwHoverTime: 0,
                };
                TrackMouseEvent(&mut t);
                let down = (*me).pressed == hit;
                (*me).show(Look {
                    over: name(hit),
                    down,
                });
                // Windows shows the snap layouts from its own handling of this message.
                DefWindowProcW(hwnd, msg, wp, lp)
            }
            WM_NCMOUSELEAVE => {
                (*me).pressed = 0;
                (*me).show(PLAIN);
                DefWindowProcW(hwnd, msg, wp, lp)
            }
            WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => {
                (*me).pressed = hit;
                (*me).show(Look {
                    over: name(hit),
                    down: true,
                });
                0
            }
            WM_NCLBUTTONUP => {
                let same = (*me).pressed == hit;
                (*me).pressed = 0;
                (*me).show(Look {
                    over: name(hit),
                    down: false,
                });
                let top = GetAncestor(hwnd, GA_ROOT);
                let act = match hit {
                    HTMINBUTTON => SC_MINIMIZE,
                    HTMAXBUTTON if IsZoomed(top) != 0 => SC_RESTORE,
                    HTMAXBUTTON => SC_MAXIMIZE,
                    HTCLOSE => SC_CLOSE,
                    _ => return 0,
                };
                if same {
                    PostMessageW(top, WM_SYSCOMMAND, act as WPARAM, lp);
                }
                0
            }
            WM_PAINT => {
                let mut ps = PAINTSTRUCT::default();
                BeginPaint(hwnd, &mut ps);
                EndPaint(hwnd, &ps);
                0
            }
            WM_ERASEBKGND => 1,
            WM_NCDESTROY => {
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
                drop(Box::from_raw(me));
                DefWindowProcW(hwnd, msg, wp, lp)
            }
            _ => DefWindowProcW(hwnd, msg, wp, lp),
        }
    }
}

/// Puts the see-through window over the buttons, making it the first time. Runs on the window's own thread.
pub fn place(page: WebviewWindow, rect: Option<[i32; 4]>) {
    let Ok(parent) = page.hwnd() else { return };
    let parent = parent.0 as HWND;
    // SAFETY: plain window calls on live handles, on the thread that owns them.
    unsafe {
        let mut hwnd = FindWindowExW(parent, null_mut(), CLASS, null());
        let Some([x, y, w, h]) = rect else {
            if !hwnd.is_null() {
                ShowWindow(hwnd, SW_HIDE);
            }
            return;
        };
        let app = GetModuleHandleW(null());
        static ONCE: Once = Once::new();
        ONCE.call_once(|| {
            RegisterClassW(&WNDCLASSW {
                lpfnWndProc: Some(proc),
                hInstance: app,
                lpszClassName: CLASS,
                hCursor: LoadCursorW(null_mut(), IDC_ARROW),
                ..Default::default()
            });
        });
        if hwnd.is_null() {
            hwnd = CreateWindowExW(
                WS_EX_LAYERED | WS_EX_NOREDIRECTIONBITMAP,
                CLASS,
                null(),
                WS_CHILD,
                x,
                y,
                w,
                h,
                parent,
                null_mut(),
                app,
                null(),
            );
            // Without it the page's own buttons still work; only the snap layouts are missing.
            if hwnd.is_null() {
                return;
            }
            SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
            let me = Box::new(Caption {
                page,
                look: PLAIN,
                pressed: 0,
            });
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(me) as isize);
        }
        SetWindowPos(hwnd, HWND_TOP, x, y, w, h, SWP_NOACTIVATE | SWP_SHOWWINDOW);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_third_of_the_strip_is_its_button() {
        let at = |x| name(button_at(x, 138));
        assert_eq!(
            [at(0), at(45), at(46), at(91), at(92), at(137)],
            [
                Some("min"),
                Some("min"),
                Some("max"),
                Some("max"),
                Some("close"),
                Some("close")
            ]
        );
        assert_eq!(button_at(5, 0), HTCLOSE);
    }
}
