//! "Toolbench" in File Explorer's right-click menu: an IExplorerCommand that Explorer loads. It only draws the menu
//! for the selected files and starts Toolbench with the choice; the tools run in Toolbench (src-tauri/src/quick.rs).
//! This code runs inside Explorer, where a panic would take the desktop down: nothing here may index or unwrap.
#![cfg(windows)]

mod com;
mod menu;
