//! Kotlin bridge for Android-only abilities. Phase 1 has one method, `ping`.

use serde::{Deserialize, Serialize};
use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ping {
    /// "android 15 (sdk 35)" on a phone, "desktop" elsewhere.
    pub platform: String,
}

#[cfg(mobile)]
mod mobile {
    use super::Ping;
    use tauri::{Runtime, plugin::PluginHandle};

    pub struct Toolkit<R: Runtime>(pub PluginHandle<R>);

    impl<R: Runtime> Toolkit<R> {
        pub fn ping(&self) -> tauri::Result<Ping> {
            self.0.run_mobile_plugin("ping", ()).map_err(Into::into)
        }
    }
}

#[tauri::command]
fn ping<R: Runtime>(_app: tauri::AppHandle<R>) -> Result<Ping, String> {
    #[cfg(mobile)]
    {
        use tauri::Manager;
        return _app
            .state::<mobile::Toolkit<R>>()
            .ping()
            .map_err(|e| e.to_string());
    }
    #[cfg(not(mobile))]
    Ok(Ping {
        platform: "desktop".into(),
    })
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("toolkit")
        .invoke_handler(tauri::generate_handler![ping])
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            {
                use tauri::Manager;
                let handle =
                    _api.register_android_plugin("com.ultimatetoolkit.toolkit", "ToolkitPlugin")?;
                _app.manage(mobile::Toolkit(handle));
            }
            Ok(())
        })
        .build()
}
