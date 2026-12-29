#[cfg(desktop)]
mod desktop;
mod jobs;
mod media;
#[cfg(desktop)]
mod quick;
mod sandbox;
#[cfg(desktop)]
mod shell;
mod store;
#[cfg(windows)]
mod titlebar;
mod vault;
mod wifi;
#[cfg(desktop)]
mod window;

use tauri::Manager;

/// Engine version, so the UI can show which engine a build carries.
#[tauri::command]
fn engine_version() -> String {
    engine::version()
}

/// Every command; the desktop build adds its own after these.
macro_rules! handler {
    ($($extra:path),* $(,)?) => {
        tauri::generate_handler![
            engine_version,
            sandbox::sandbox_put,
            vault::vault_status,
            vault::vault_create,
            vault::vault_unlock,
            vault::vault_save,
            vault::vault_lock,
            vault::vault_change,
            vault::vault_export,
            wifi::wifi_start,
            wifi::wifi_add,
            wifi::wifi_status,
            wifi::wifi_stop,
            store::recents,
            store::touch_recent,
            store::clear_recents,
            store::pins,
            store::toggle_pin,
            store::reset_pins,
            store::setting,
            store::set_setting,
            store::tracker_series,
            store::add_series,
            store::remove_series,
            store::set_entry,
            store::tracker_entries,
            store::record_chain,
            store::save_pipeline,
            store::pipelines,
            store::doc_list,
            store::doc_get,
            store::doc_put,
            store::doc_delete,
            store::rec_list,
            store::rec_put,
            store::rec_delete,
            store::backup_make,
            store::backup_restore,
            jobs::run_job,
            jobs::cancel_job,
            jobs::probe_image,
            jobs::estimate_images,
            jobs::copy_to_fd,
            jobs::write_text_fd,
            jobs::read_text,
            jobs::read_range,
            jobs::write_bytes_fd,
            jobs::write_cache,
            media::media_open,
            $($extra),*
        ]
    };
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let b = tauri::Builder::default();
    // The single-instance check comes first, so a second launch hands its files over before anything else starts.
    #[cfg(desktop)]
    let b = b
        .plugin(tauri_plugin_single_instance::init(shell::second))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .on_window_event(shell::window_event);
    let b = b
        .plugin(tauri_plugin_toolkit::init())
        .manage(sandbox::Pages::default())
        .manage(vault::Vault::default())
        .manage(media::Streams::default())
        .register_uri_scheme_protocol("sandbox", |ctx, req| {
            sandbox::serve(&ctx.app_handle().state::<sandbox::Pages>(), &req)
        })
        .register_uri_scheme_protocol("media", |ctx, req| {
            media::serve(&ctx.app_handle().state::<media::Streams>(), &req)
        })
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = engine::db::Db::open(&dir.join("toolkit.sqlite"))?;
            app.manage(store::Store(std::sync::Mutex::new(db)));
            app.manage(jobs::Jobs::default());
            jobs::clear_cache(app.handle());
            #[cfg(desktop)]
            shell::setup(app.handle())?;
            Ok(())
        });
    #[cfg(desktop)]
    let b = b.manage(desktop::Desk::default()).invoke_handler(handler![
        desktop::pick_folder,
        desktop::reveal,
        desktop::open_coffee,
        desktop::fs_scan,
        desktop::fs_progress,
        desktop::fs_cancel,
        desktop::fs_remove_empty,
        desktop::fs_plan,
        desktop::fs_apply,
        desktop::fs_undo,
        desktop::fs_compare,
        desktop::screen_pixel,
        desktop::clip_state,
        desktop::clip_remove,
        desktop::clip_ignore,
        desktop::sticky_open,
        desktop::sticky_close,
        quick::take_tool,
        quick::open_in_app,
        quick::pick_save_folder,
        quick::save_beside,
        shell::pc_prefs,
        shell::save_place,
        shell::set_hotkey,
        shell::update_check,
        shell::update_install,
        shell::caption_buttons,
        shell::quit_app,
        window::hold,
        window::taskbar,
        window::zoom,
        window::paste_files,
        window::paste_picture,
    ]);
    #[cfg(mobile)]
    let b = b.invoke_handler(handler![]);
    b.run(tauri::generate_context!())
        .expect("error while running tauri application");
}
