package com.ultimatetoolkit.toolkit

import android.app.Activity
import android.os.Build
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@TauriPlugin
class ToolkitPlugin(private val activity: Activity) : Plugin(activity) {
    /** Proves the bridge works: returns the Android version the app runs on. */
    @Command
    fun ping(invoke: Invoke) {
        val ret = JSObject()
        ret.put("platform", "android ${Build.VERSION.RELEASE} (sdk ${Build.VERSION.SDK_INT})")
        invoke.resolve(ret)
    }
}
