//! The COM side: the class Explorer creates (registered by src-tauri/windows/hooks.nsh) and the menu items.

use std::cell::Cell;
use std::ffi::{OsString, c_void};
use std::io::Write;
use std::os::windows::ffi::OsStringExt;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, AtomicUsize, Ordering};

use windows::Win32::Foundation::*;
use windows::Win32::System::Com::{CoTaskMemFree, IBindCtx, IClassFactory, IClassFactory_Impl};
use windows::Win32::System::LibraryLoader::*;
use windows::Win32::UI::Shell::*;
use windows::Win32::UI::WindowsAndMessaging::AllowSetForegroundWindow;
use windows::core::{
    BOOL, GUID, HRESULT, HSTRING, IUnknown, Interface, PCWSTR, PWSTR, Ref, Result,
};
use windows_core::implement;

use crate::menu::{Tool, ext_of, plan};

/// Also in src-tauri/windows/hooks.nsh.
const CLASS: GUID = GUID::from_u128(0x7b0c1d52_94c3_4f0e_9a67_2f5b8e3d6a41);
const EXE: &str = "toolkit.exe";
/// Looking at more names than this would hold the menu up; Toolbench checks every file itself.
const LOOK: u32 = 200;

enum Kind {
    Root,
    Group(&'static str, Vec<&'static Tool>),
    Tool(&'static Tool),
    Find,
    Line,
}

#[implement(IExplorerCommand)]
struct Item {
    kind: Kind,
    /// The selection. Explorer passes it along with most calls, but not when it asks for the submenu.
    files: Cell<Option<IShellItemArray>>,
}

impl Item {
    fn command(kind: Kind, files: Option<IShellItemArray>) -> IExplorerCommand {
        let files = Cell::new(files);
        Item { kind, files }.into()
    }

    fn files(&self) -> Option<IShellItemArray> {
        let f = self.files.take();
        self.files.set(f.clone());
        f
    }

    fn see(&self, now: Ref<IShellItemArray>) -> Option<IShellItemArray> {
        if let Some(f) = now.as_ref() {
            self.files.set(Some(f.clone()));
        }
        self.files()
    }
}

fn owned(s: &str) -> Result<PWSTR> {
    unsafe { SHStrDupW(&HSTRING::from(s)) }
}

fn name_of(i: &IShellItem, form: SIGDN) -> Option<OsString> {
    unsafe {
        let p = i.GetDisplayName(form).ok()?;
        let s = OsString::from_wide(p.as_wide());
        CoTaskMemFree(Some(p.0 as *const c_void));
        Some(s)
    }
}

fn each(files: &IShellItemArray, most: u32) -> impl Iterator<Item = IShellItem> {
    let n = unsafe { files.GetCount() }.unwrap_or(0).min(most);
    (0..n).filter_map(move |i| unsafe { files.GetItemAt(i) }.ok())
}

/// The kinds of file selected, each once. None when something has no extension.
fn kinds(files: &IShellItemArray) -> Option<Vec<String>> {
    let mut out: Vec<String> = Vec::new();
    for i in each(files, LOOK) {
        let e = ext_of(&name_of(&i, SIGDN_PARENTRELATIVEPARSING)?.to_string_lossy())?;
        if !out.contains(&e) {
            out.push(e);
        }
    }
    (!out.is_empty()).then_some(out)
}

fn submenu(files: &IShellItemArray) -> Option<Vec<Kind>> {
    let count = unsafe { files.GetCount() }.unwrap_or(0) as usize;
    let p = plan(&kinds(files)?, count)?;
    let mut out: Vec<Kind> = p.top.into_iter().map(Kind::Tool).collect();
    out.push(Kind::Line);
    out.extend(p.groups.into_iter().map(|(n, t)| Kind::Group(n, t)));
    out.push(Kind::Line);
    out.push(Kind::Find);
    Some(out)
}

/// The folder this DLL is in, which is Toolbench's own.
fn home() -> Option<PathBuf> {
    let mut m = HMODULE::default();
    let mut buf = vec![0u16; 2048];
    let n = unsafe {
        GetModuleHandleExW(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            PCWSTR(home as *const () as *const u16),
            &mut m,
        )
        .ok()?;
        GetModuleFileNameW(Some(m), &mut buf) as usize
    };
    let path = PathBuf::from(OsString::from_wide(buf.get(..n)?));
    path.parent().map(Path::to_path_buf)
}

/// What Toolbench reads: where to open the tool, the tool ("-" for the list), then one path a line.
fn job_text(tool: Option<&Tool>, paths: &[String]) -> String {
    let at = if tool.is_some_and(|t| t.app) {
        "app"
    } else {
        "quick"
    };
    let id = tool.map_or("-", |t| t.id);
    format!("{at}\t{id}\n{}\n", paths.join("\n"))
}

/// Starts Toolbench. The files go in a temporary file, as a big selection doesn't fit on a command line.
fn launch(tool: Option<&Tool>, files: &IShellItemArray) -> Option<()> {
    static SEQ: AtomicU32 = AtomicU32::new(0);
    let paths: Vec<String> = each(files, u32::MAX)
        .filter_map(|i| name_of(&i, SIGDN_FILESYSPATH)?.into_string().ok())
        .collect();
    let at = std::time::UNIX_EPOCH.elapsed().ok()?.as_nanos();
    let job = std::env::temp_dir().join(format!(
        "toolbench-menu-{}-{at}-{}.txt",
        std::process::id(),
        SEQ.fetch_add(1, Ordering::Relaxed)
    ));
    std::fs::File::create_new(&job)
        .ok()?
        .write_all(job_text(tool, &paths).as_bytes())
        .ok()?;
    // Explorer is in front; without this Windows may open Toolbench behind it.
    let _ = unsafe { AllowSetForegroundWindow(u32::MAX) };
    let dir = home()?;
    std::process::Command::new(dir.join(EXE))
        .arg("--menu")
        .arg(&job)
        .current_dir(&dir)
        .spawn()
        .ok()
        .map(|_| ())
}

impl IExplorerCommand_Impl for Item_Impl {
    fn GetTitle(&self, files: Ref<IShellItemArray>) -> Result<PWSTR> {
        self.see(files);
        owned(match &self.kind {
            Kind::Root => "Toolbench",
            Kind::Group(name, _) => name,
            Kind::Tool(t) => t.title,
            Kind::Find => "Find a tool…",
            Kind::Line => "",
        })
    }

    fn GetIcon(&self, _: Ref<IShellItemArray>) -> Result<PWSTR> {
        match (&self.kind, home()) {
            (Kind::Root, Some(d)) => owned(&format!("{},0", d.join(EXE).display())),
            _ => Err(E_NOTIMPL.into()),
        }
    }

    fn GetToolTip(&self, _: Ref<IShellItemArray>) -> Result<PWSTR> {
        Err(E_NOTIMPL.into())
    }

    fn GetCanonicalName(&self) -> Result<GUID> {
        Ok(match self.kind {
            Kind::Root => CLASS,
            _ => GUID::zeroed(),
        })
    }

    fn GetState(&self, files: Ref<IShellItemArray>, _: BOOL) -> Result<u32> {
        let files = self.see(files);
        let hide = matches!(self.kind, Kind::Root) && files.and_then(|f| submenu(&f)).is_none();
        Ok(if hide { ECS_HIDDEN } else { ECS_ENABLED }.0 as u32)
    }

    fn Invoke(&self, files: Ref<IShellItemArray>, _: Ref<IBindCtx>) -> Result<()> {
        let tool = match &self.kind {
            Kind::Tool(t) => Some(*t),
            Kind::Find => None,
            _ => return Ok(()),
        };
        self.see(files)
            .and_then(|f| launch(tool, &f))
            .ok_or_else(|| E_FAIL.into())
    }

    fn GetFlags(&self) -> Result<u32> {
        Ok(match self.kind {
            Kind::Root | Kind::Group(..) => ECF_HASSUBCOMMANDS,
            Kind::Line => ECF_ISSEPARATOR,
            _ => ECF_DEFAULT,
        }
        .0 as u32)
    }

    fn EnumSubCommands(&self) -> Result<IEnumExplorerCommand> {
        let files = self.files();
        let kinds = match &self.kind {
            Kind::Root => files.as_ref().and_then(submenu).unwrap_or_default(),
            Kind::Group(_, tools) => tools.iter().map(|t| Kind::Tool(t)).collect(),
            _ => return Err(E_NOTIMPL.into()),
        };
        Ok(List {
            items: kinds
                .into_iter()
                .map(|k| Item::command(k, files.clone()))
                .collect(),
            at: AtomicUsize::new(0),
        }
        .into())
    }
}

#[implement(IEnumExplorerCommand)]
struct List {
    items: Vec<IExplorerCommand>,
    at: AtomicUsize,
}

impl IEnumExplorerCommand_Impl for List_Impl {
    fn Next(&self, want: u32, out: *mut Option<IExplorerCommand>, got: *mut u32) -> HRESULT {
        if out.is_null() {
            return E_POINTER;
        }
        let from = self.at.load(Ordering::Relaxed);
        let mut n = 0;
        for c in self.items.iter().skip(from).take(want as usize) {
            // SAFETY: the caller gives room for `want` pointers, which may hold anything: write, don't drop.
            unsafe { out.add(n).write(Some(c.clone())) };
            n += 1;
        }
        self.at.store(from + n, Ordering::Relaxed);
        if !got.is_null() {
            // SAFETY: checked just above.
            unsafe { got.write(n as u32) };
        }
        if n == want as usize { S_OK } else { S_FALSE }
    }

    fn Skip(&self, n: u32) -> Result<()> {
        self.at.fetch_add(n as usize, Ordering::Relaxed);
        Ok(())
    }

    fn Reset(&self) -> Result<()> {
        self.at.store(0, Ordering::Relaxed);
        Ok(())
    }

    fn Clone(&self) -> Result<IEnumExplorerCommand> {
        Ok(List {
            items: self.items.clone(),
            at: AtomicUsize::new(self.at.load(Ordering::Relaxed)),
        }
        .into())
    }
}

#[implement(IClassFactory)]
struct Factory;

impl IClassFactory_Impl for Factory_Impl {
    fn CreateInstance(
        &self,
        outer: Ref<IUnknown>,
        id: *const GUID,
        out: *mut *mut c_void,
    ) -> Result<()> {
        if out.is_null() || id.is_null() {
            return Err(E_POINTER.into());
        }
        if outer.is_some() {
            return Err(CLASS_E_NOAGGREGATION.into());
        }
        // SAFETY: both pointers were checked, and query fills `out` or clears it.
        unsafe { Item::command(Kind::Root, None).query(id, out).ok() }
    }

    fn LockServer(&self, _: BOOL) -> Result<()> {
        Ok(())
    }
}

/// # Safety
/// Called by COM with valid pointers.
#[unsafe(no_mangle)]
unsafe extern "system" fn DllGetClassObject(
    class: *const GUID,
    id: *const GUID,
    out: *mut *mut c_void,
) -> HRESULT {
    if class.is_null() || id.is_null() || out.is_null() {
        return E_POINTER;
    }
    // SAFETY: checked above; COM passes a class id, an interface id and room for one pointer.
    unsafe {
        *out = std::ptr::null_mut();
        if *class != CLASS {
            return CLASS_E_CLASSNOTAVAILABLE;
        }
        IUnknown::from(Factory).query(id, out)
    }
}

/// Never: Rust's statics don't survive being unloaded. The installer moves a loaded DLL aside to replace it.
#[unsafe(no_mangle)]
extern "system" fn DllCanUnloadNow() -> HRESULT {
    S_FALSE
}

#[cfg(test)]
mod tests {
    use super::*;
    use windows::Win32::System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx};

    fn selection(name: &str) -> IShellItemArray {
        let p = std::env::temp_dir().join(format!("toolbench-{}-{name}", std::process::id()));
        std::fs::write(&p, "x").unwrap();
        unsafe {
            let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let i: IShellItem =
                SHCreateItemFromParsingName(&HSTRING::from(p.as_path()), None).unwrap();
            SHCreateShellItemArrayFromShellItem(&i).unwrap()
        }
    }

    fn titles(c: &IExplorerCommand) -> Vec<String> {
        let list = unsafe { c.EnumSubCommands() }.unwrap();
        let mut out = Vec::new();
        loop {
            let mut one = [None];
            let mut got = 0;
            let _ = unsafe { list.Next(&mut one, Some(&mut got)) };
            let Some(c) = one[0].take() else { break };
            out.push(unsafe { c.GetTitle(None).unwrap().to_string().unwrap() });
        }
        out
    }

    /// The menu as Explorer asks for it: class object, state, then the submenu.
    fn root() -> IExplorerCommand {
        let mut p = std::ptr::null_mut();
        unsafe {
            DllGetClassObject(&CLASS, &IClassFactory::IID, &mut p)
                .ok()
                .unwrap();
            IClassFactory::from_raw(p).CreateInstance(None).unwrap()
        }
    }

    #[test]
    fn explorer_sees_the_menu_for_a_pdf() {
        let (c, sel) = (root(), selection("a.pdf"));
        assert_eq!(
            unsafe { c.GetState(&sel, false) }.unwrap(),
            ECS_ENABLED.0 as u32
        );
        let t = titles(&c);
        assert_eq!(t.first().map(String::as_str), Some("Merge PDF…"));
        assert_eq!(t.last().map(String::as_str), Some("Find a tool…"));
        assert!(t.iter().any(|x| x == "Pages"), "{t:?}");
    }

    #[test]
    fn explorer_hides_it_for_other_files() {
        let (c, sel) = (root(), selection("a.exe"));
        assert_eq!(
            unsafe { c.GetState(&sel, false) }.unwrap(),
            ECS_HIDDEN.0 as u32
        );
    }

    #[test]
    fn the_job_names_the_tool_and_every_file() {
        let p = ["C:\\a b.pdf".to_string(), "C:\\c.pdf".to_string()];
        assert_eq!(job_text(None, &p), "quick\t-\nC:\\a b.pdf\nC:\\c.pdf\n");
    }
}
