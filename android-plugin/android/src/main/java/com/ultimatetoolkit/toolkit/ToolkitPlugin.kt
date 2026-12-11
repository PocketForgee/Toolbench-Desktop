package com.ultimatetoolkit.toolkit

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSArray
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class PickArgs {
    var mimes: Array<String> = arrayOf()
    var multiple: Boolean = true
}

@InvokeArg
class FdArgs {
    lateinit var uri: String
    var mode: String = "r"
}

@InvokeArg
class ShareArgs {
    lateinit var text: String
    var title: String? = null
}

@InvokeArg
class SaveArgs {
    lateinit var name: String
    lateinit var mime: String
}

/**
 * Android abilities the web view lacks. Files stay content:// URIs (Storage Access Framework):
 * Rust gets a detached file descriptor and owns it from then on, so no broad storage permission is needed.
 */
@TauriPlugin
class ToolkitPlugin(private val activity: Activity) : Plugin(activity) {
    /** Files shared to the app before the web view asked for them (cold start). */
    private var pendingShare: JSArray? = null

    @Command
    fun ping(invoke: Invoke) {
        val ret = JSObject()
        ret.put("platform", "android ${Build.VERSION.RELEASE} (sdk ${Build.VERSION.SDK_INT})")
        invoke.resolve(ret)
    }

    @Command
    fun pickFiles(invoke: Invoke) {
        val args = invoke.parseArgs(PickArgs::class.java)
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = if (args.mimes.size == 1) args.mimes[0] else "*/*"
            if (args.mimes.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, args.mimes)
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, args.multiple)
        }
        startActivityForResult(invoke, intent, "picked")
    }

    @ActivityCallback
    fun picked(invoke: Invoke, result: ActivityResult) {
        val data = result.data
        val uris = mutableListOf<Uri>()
        if (result.resultCode == Activity.RESULT_OK && data != null) {
            val clip = data.clipData
            if (clip != null) for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri)
            else data.data?.let { uris.add(it) }
        }
        val ret = JSObject()
        ret.put("files", describe(uris))
        invoke.resolve(ret)
    }

    /** A file descriptor the caller owns ("r", "w" truncates). */
    @Command
    fun openFd(invoke: Invoke) {
        val args = invoke.parseArgs(FdArgs::class.java)
        try {
            val mode = if (args.mode == "w") "wt" else "r"
            val pfd = activity.contentResolver.openFileDescriptor(Uri.parse(args.uri), mode)
                ?: return invoke.reject("That file can't be opened.")
            val ret = JSObject()
            ret.put("fd", pfd.detachFd())
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("That file can't be opened. It may have been moved or deleted.", e)
        }
    }

    /** "Save as": the user picks the folder and can rename. Resolves uri = null on back. */
    @Command
    fun createDocument(invoke: Invoke) {
        val args = invoke.parseArgs(SaveArgs::class.java)
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = args.mime
            putExtra(Intent.EXTRA_TITLE, args.name)
        }
        startActivityForResult(invoke, intent, "created")
    }

    @ActivityCallback
    fun created(invoke: Invoke, result: ActivityResult) {
        val ret = JSObject()
        val uri = if (result.resultCode == Activity.RESULT_OK) result.data?.data else null
        ret.put("uri", uri?.toString())
        invoke.resolve(ret)
    }

    /** A new file in Downloads (Android 10+, no permission). Older phones get "Save as" instead. */
    @Command
    fun saveToDownloads(invoke: Invoke) {
        val args = invoke.parseArgs(SaveArgs::class.java)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return invoke.reject("Downloads needs Android 10 or later.", "NO_DOWNLOADS")
        }
        try {
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, args.name)
                put(MediaStore.MediaColumns.MIME_TYPE, args.mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
            }
            val uri = activity.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                ?: return invoke.reject("Couldn't create the file in Downloads.")
            val ret = JSObject()
            ret.put("uri", uri.toString())
            invoke.resolve(ret)
        } catch (e: Exception) {
            invoke.reject("Couldn't save to Downloads.", e)
        }
    }

    /** Android share sheet with plain text. The web view keeps it under the binder limit. */
    @Command
    fun shareText(invoke: Invoke) {
        val args = invoke.parseArgs(ShareArgs::class.java)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, args.text)
            args.title?.let { putExtra(Intent.EXTRA_SUBJECT, it) }
        }
        try {
            activity.startActivity(Intent.createChooser(send, args.title))
            invoke.resolve()
        } catch (e: Exception) {
            invoke.reject("Couldn't open the share sheet.", e)
        }
    }

    /** Shared files waiting since a cold start; empty after the first call. */
    @Command
    fun takeShared(invoke: Invoke) {
        val ret = JSObject()
        ret.put("files", pendingShare ?: JSArray())
        pendingShare = null
        invoke.resolve(ret)
    }

    override fun load(webView: WebView) {
        sharedFrom(activity.intent)?.let { pendingShare = it }
    }

    override fun onNewIntent(intent: Intent) {
        val files = sharedFrom(intent) ?: return
        val payload = JSObject()
        payload.put("files", files)
        trigger("shared", payload)
    }

    private fun sharedFrom(intent: Intent?): JSArray? {
        if (intent == null) return null
        val uris = mutableListOf<Uri>()
        when (intent.action) {
            Intent.ACTION_SEND -> uriExtra(intent)?.let { uris.add(it) }
            Intent.ACTION_SEND_MULTIPLE -> uriListExtra(intent)?.let { uris.addAll(it) }
            Intent.ACTION_VIEW -> intent.data?.let { uris.add(it) }
            else -> return null
        }
        // Handled once: a config change re-delivering this intent must not reopen the sheet.
        intent.action = null
        return if (uris.isEmpty()) null else describe(uris)
    }

    @Suppress("DEPRECATION")
    private fun uriExtra(intent: Intent): Uri? =
        if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent.getParcelableExtra(Intent.EXTRA_STREAM)

    @Suppress("DEPRECATION")
    private fun uriListExtra(intent: Intent): List<Uri>? =
        if (Build.VERSION.SDK_INT >= 33) intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
        else intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM)

    /** Name, size and type for each URI, as the web view needs to list them. */
    private fun describe(uris: List<Uri>): JSArray {
        val out = JSArray()
        val cr = activity.contentResolver
        for (uri in uris) {
            var name = uri.lastPathSegment ?: "file"
            var size = -1L
            try {
                cr.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                    if (c.moveToFirst()) {
                        c.getString(0)?.let { name = it }
                        if (!c.isNull(1)) size = c.getLong(1)
                    }
                }
            } catch (_: Exception) {
                // Some providers refuse queries; the name from the path and an unknown size still work.
            }
            val f = JSObject()
            f.put("uri", uri.toString())
            f.put("name", name)
            f.put("size", size)
            f.put("mime", cr.getType(uri) ?: "application/octet-stream")
            out.put(f)
        }
        return out
    }
}
