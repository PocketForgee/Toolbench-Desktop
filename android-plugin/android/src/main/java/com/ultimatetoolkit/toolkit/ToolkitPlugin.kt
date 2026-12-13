package com.ultimatetoolkit.toolkit

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import android.webkit.WebView
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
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
class ScreenArgs {
    var mic: Boolean = false
    var size: Int = 1280
}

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
class HttpArgs {
    lateinit var method: String
    lateinit var url: String
    var headers: Map<String, String> = mapOf()
    /** Base64, so any bytes survive the bridge. */
    var body: String? = null
    var timeoutMs: Int = 30000
    var followRedirects: Boolean = true
}

@InvokeArg
class TtsArgs {
    var text: String = ""
    var voice: String? = null
    var rate: Float = 1f
    var pitch: Float = 1f
}

@InvokeArg
class ConvertArgs {
    lateinit var uri: String
    var name: String = "photo"
    var format: String = "jpg"
    var quality: Int = 90
    var maxSide: Int = 0
}

@InvokeArg
class SaveArgs {
    lateinit var name: String
    lateinit var mime: String
    /** A folder under Downloads, like "photos/2024" (extracted archives keep their folders). */
    var folder: String? = null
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

    private var screenArgs = ScreenArgs()

    /** Asks for screen capture (the system dialog), then starts ScreenRecordService. */
    @Command
    fun screenStart(invoke: Invoke) {
        screenArgs = invoke.parseArgs(ScreenArgs::class.java)
        if (ScreenRecordService.state == "recording") return invoke.reject("Already recording.")
        val mpm = activity.getSystemService(android.content.Context.MEDIA_PROJECTION_SERVICE) as android.media.projection.MediaProjectionManager
        startActivityForResult(invoke, mpm.createScreenCaptureIntent(), "screenGranted")
    }

    @ActivityCallback
    fun screenGranted(invoke: Invoke, result: ActivityResult) {
        val ret = JSObject()
        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            ret.put("started", false)
            return invoke.resolve(ret)
        }
        ScreenRecordService.state = "starting"
        val i = Intent(activity, ScreenRecordService::class.java)
            .putExtra("code", result.resultCode)
            .putExtra("data", result.data)
            .putExtra("mic", screenArgs.mic)
            .putExtra("size", screenArgs.size)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) activity.startForegroundService(i) else activity.startService(i)
        ret.put("started", true)
        invoke.resolve(ret)
    }

    @Command
    fun screenStop(invoke: Invoke) {
        if (ScreenRecordService.state == "recording") {
            activity.startService(Intent(activity, ScreenRecordService::class.java).setAction(ScreenRecordService.STOP))
        }
        invoke.resolve(JSObject())
    }

    @Command
    fun screenStatus(invoke: Invoke) {
        val ret = JSObject()
        ret.put("state", ScreenRecordService.state)
        ret.put("path", ScreenRecordService.path)
        ret.put("error", ScreenRecordService.error)
        ret.put("startedAt", ScreenRecordService.startedAt)
        ret.put("mic", ScreenRecordService.withMic)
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

    /**
     * Opens a photo Android can decode but the engine can't (HEIC/HEIF, from Android 9) and saves it as JPG or PNG
     * in the cache. The system decoder turns it upright from its EXIF, and adds nothing to the app's size.
     */
    @Command
    fun convertImage(invoke: Invoke) {
        val args = invoke.parseArgs(ConvertArgs::class.java)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            return invoke.reject("Opening HEIC photos needs Android 9 or later.", "OLD_ANDROID")
        }
        Thread {
            try {
                val dir = File(activity.cacheDir, "converted").apply { mkdirs() }
                // Results not saved within a day are cleared.
                val stale = System.currentTimeMillis() - 86_400_000L
                dir.listFiles()?.filter { it.lastModified() < stale }?.forEach { it.delete() }
                val source = ImageDecoder.createSource(activity.contentResolver, Uri.parse(args.uri))
                val bmp = ImageDecoder.decodeBitmap(source) { d, info, _ ->
                    d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    val (w, h) = info.size.width to info.size.height
                    val long = maxOf(w, h)
                    if (args.maxSide in 1 until long) {
                        val s = args.maxSide.toDouble() / long
                        d.setTargetSize(maxOf(1, Math.round(w * s).toInt()), maxOf(1, Math.round(h * s).toInt()))
                    }
                }
                val png = args.format == "png"
                val safe = args.name.replace(Regex("[^\\w. -]"), "_").take(80)
                val out = File(dir, "${System.nanoTime()}-$safe.${if (png) "png" else "jpg"}")
                out.outputStream().use {
                    bmp.compress(if (png) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, args.quality.coerceIn(1, 100), it)
                }
                val ret = JSObject()
                ret.put("path", out.absolutePath)
                ret.put("size", out.length())
                ret.put("width", bmp.width)
                ret.put("height", bmp.height)
                bmp.recycle()
                invoke.resolve(ret)
            } catch (e: OutOfMemoryError) {
                invoke.reject("This photo is too large to open on this phone. Pick a smaller size.")
            } catch (e: Exception) {
                invoke.reject("This photo can't be opened. It may be damaged, or this phone can't read its format.", e)
            }
        }.start()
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
                put(MediaStore.MediaColumns.RELATIVE_PATH, downloadsPath(args.folder))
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

    /** Downloads, or a folder inside it; ".." and empty parts are dropped so nothing lands outside. */
    private fun downloadsPath(folder: String?): String {
        val parts = folder.orEmpty().split('/', '\\')
            .map { it.trim().replace(Regex("[\\x00-\\x1f<>:\"|?*]"), "_") }
            .filter { it.isNotEmpty() && it != "." && it != ".." }
        return (listOf(Environment.DIRECTORY_DOWNLOADS) + parts).joinToString("/")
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

    /**
     * One HTTP request for the HTTP Client tool, made natively so it isn't limited by the web view's CORS.
     * Runs only when the user taps Send. Bodies are base64 both ways; responses are cut at 10 MB.
     */
    @Command
    fun http(invoke: Invoke) {
        val args = invoke.parseArgs(HttpArgs::class.java)
        Thread {
            val started = System.nanoTime()
            var conn: HttpURLConnection? = null
            try {
                val url = URL(args.url)
                if (url.protocol != "http" && url.protocol != "https") return@Thread invoke.reject("Only http and https addresses work.")
                conn = url.openConnection() as HttpURLConnection
                conn.requestMethod = args.method
                conn.connectTimeout = args.timeoutMs
                conn.readTimeout = args.timeoutMs
                conn.instanceFollowRedirects = args.followRedirects
                args.headers.forEach { (k, v) -> conn.setRequestProperty(k, v) }
                args.body?.let {
                    conn.doOutput = true
                    conn.outputStream.use { o -> o.write(Base64.decode(it, Base64.DEFAULT)) }
                }
                val status = conn.responseCode
                val stream = if (status >= 400) conn.errorStream else conn.inputStream
                val max = 10 * 1024 * 1024
                val bytes = stream?.use { s ->
                    val out = java.io.ByteArrayOutputStream()
                    val buf = ByteArray(65536)
                    var total = 0
                    while (true) {
                        val n = s.read(buf)
                        if (n < 0 || total >= max) break
                        out.write(buf, 0, minOf(n, max - total))
                        total += n
                    }
                    out.toByteArray()
                } ?: ByteArray(0)
                val headers = JSObject()
                conn.headerFields.forEach { (k, v) -> if (k != null) headers.put(k, v.joinToString(", ")) }
                val ret = JSObject()
                ret.put("status", status)
                ret.put("statusText", conn.responseMessage ?: "")
                ret.put("url", conn.url.toString())
                ret.put("headers", headers)
                ret.put("body", Base64.encodeToString(bytes, Base64.NO_WRAP))
                ret.put("ms", (System.nanoTime() - started) / 1_000_000)
                invoke.resolve(ret)
            } catch (e: java.net.UnknownHostException) {
                invoke.reject("Couldn't find that server. Check the address and your connection.")
            } catch (e: java.net.SocketTimeoutException) {
                invoke.reject("The server took too long to answer.")
            } catch (e: Exception) {
                invoke.reject("The request failed: ${e.message ?: e.javaClass.simpleName}")
            } finally {
                conn?.disconnect()
            }
        }.start()
    }

    // ---------- text to speech (the Android web view has no speechSynthesis) ----------
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private val ttsWaiting = mutableListOf<() -> Unit>()
    private val ttsDone = mutableMapOf<String, Invoke>()

    private fun withTts(invoke: Invoke, then: (TextToSpeech) -> Unit) {
        val t = tts
        if (t != null && ttsReady) return then(t)
        ttsWaiting.add { tts?.let(then) ?: invoke.reject("This phone has no text-to-speech engine. Install Speech Services by Google.") }
        if (t != null) return
        tts = TextToSpeech(activity) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            if (!ttsReady) tts = null
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String) {}
                override fun onDone(id: String) { ttsDone.remove(id)?.let { finish(id, it) } }
                @Deprecated("Deprecated in Java")
                override fun onError(id: String) { ttsDone.remove(id)?.reject("Speech couldn't be made.") }
            })
            ttsWaiting.toList().forEach { it() }
            ttsWaiting.clear()
        }
    }

    private fun finish(id: String, invoke: Invoke) {
        val ret = JSObject()
        if (id.startsWith("save-")) ret.put("path", File(activity.cacheDir, "out/$id.wav").absolutePath)
        invoke.resolve(ret)
    }

    private fun prepare(t: TextToSpeech, a: TtsArgs) {
        a.voice?.let { name -> t.voices?.firstOrNull { it.name == name }?.let { t.voice = it } }
        t.setSpeechRate(a.rate.coerceIn(0.25f, 4f))
        t.setPitch(a.pitch.coerceIn(0.25f, 4f))
    }

    @Command
    fun ttsVoices(invoke: Invoke) = withTts(invoke) { t ->
        val list = JSArray()
        t.voices?.sortedWith(compareBy({ it.locale.toLanguageTag() }, { it.name }))?.forEach { v ->
            val o = JSObject()
            o.put("name", v.name)
            o.put("lang", v.locale.toLanguageTag())
            o.put("label", v.locale.displayName)
            o.put("online", v.isNetworkConnectionRequired)
            o.put("default", v.name == t.defaultVoice?.name)
            list.put(o)
        }
        val ret = JSObject()
        ret.put("voices", list)
        invoke.resolve(ret)
    }

    @Command
    fun ttsSpeak(invoke: Invoke) {
        val a = invoke.parseArgs(TtsArgs::class.java)
        withTts(invoke) { t ->
            prepare(t, a)
            val id = "say-${System.nanoTime()}"
            ttsDone[id] = invoke
            t.speak(a.text, TextToSpeech.QUEUE_FLUSH, null, id)
        }
    }

    @Command
    fun ttsStop(invoke: Invoke) {
        tts?.stop()
        ttsDone.values.forEach { it.resolve() }
        ttsDone.clear()
        invoke.resolve()
    }

    /** Speech written to a WAV file in the app cache, for Save. */
    @Command
    fun ttsSave(invoke: Invoke) {
        val a = invoke.parseArgs(TtsArgs::class.java)
        withTts(invoke) { t ->
            prepare(t, a)
            val id = "save-${System.nanoTime()}"
            val dir = File(activity.cacheDir, "out").apply { mkdirs() }
            ttsDone[id] = invoke
            if (t.synthesizeToFile(a.text, null, File(dir, "$id.wav"), id) != TextToSpeech.SUCCESS) {
                ttsDone.remove(id)
                invoke.reject("Speech couldn't be saved.")
            }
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
