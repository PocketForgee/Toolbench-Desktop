package com.ultimatetoolkit.toolkit

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.MediaRecorder
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.DisplayMetrics
import android.view.WindowManager
import java.io.File

/**
 * Records the screen (and the mic, if allowed) to an MP4 in the app cache with the phone's own H.264 encoder.
 * A foreground service, as Android 10+ requires for MediaProjection; the notification's Stop ends it.
 */
class ScreenRecordService : Service() {
    companion object {
        const val STOP = "com.ultimatetoolkit.toolkit.STOP_SCREEN"
        private const val CHANNEL = "screen"

        /** idle | recording | done | error; read by ToolkitPlugin.screenStatus. */
        @Volatile var state = "idle"
        @Volatile var path: String? = null
        @Volatile var error: String? = null
        @Volatile var startedAt = 0L
        @Volatile var withMic = false
    }

    private var projection: MediaProjection? = null
    private var recorder: MediaRecorder? = null
    private var display: VirtualDisplay? = null
    private var file: File? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) {
            finish(null)
            return START_NOT_STICKY
        }
        if (intent == null || state == "recording") return START_NOT_STICKY
        val mic = intent.getBooleanExtra("mic", false) &&
            checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        withMic = mic
        try {
            // Android 14 wants the foreground service running before the projection is fetched.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                var type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                if (mic && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) type = type or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
                startForeground(1, notification(), type)
            } else {
                startForeground(1, notification())
            }
            val data: Intent? = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra("data", Intent::class.java)
            else @Suppress("DEPRECATION") intent.getParcelableExtra("data")
            val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val p = mpm.getMediaProjection(intent.getIntExtra("code", Activity.RESULT_CANCELED), data!!)
                ?: throw IllegalStateException("The screen capture permission was not given.")
            projection = p
            p.registerCallback(object : MediaProjection.Callback() {
                // The user stopped it from the status bar or the system's cast menu.
                override fun onStop() = finish(null)
            }, Handler(Looper.getMainLooper()))
            start(p, mic, intent.getIntExtra("size", 1280))
            state = "recording"
            error = null
            path = null
            startedAt = System.currentTimeMillis()
        } catch (e: Exception) {
            finish(e.message ?: e.toString())
        }
        return START_NOT_STICKY
    }

    private fun start(p: MediaProjection, mic: Boolean, longSide: Int) {
        val m = DisplayMetrics()
        @Suppress("DEPRECATION")
        (getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(m)
        // The screen's shape at no more than `longSide` pixels on its long side; encoders want even sizes.
        val k = minOf(1.0, longSide.toDouble() / maxOf(m.widthPixels, m.heightPixels))
        val w = (m.widthPixels * k).toInt() and 1.inv()
        val h = (m.heightPixels * k).toInt() and 1.inv()
        val dir = File(cacheDir, "made").apply { mkdirs() }
        val f = File(dir, "screen-${System.currentTimeMillis()}.mp4")
        file = f
        val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(this) else @Suppress("DEPRECATION") MediaRecorder()
        if (mic) r.setAudioSource(MediaRecorder.AudioSource.MIC)
        r.setVideoSource(MediaRecorder.VideoSource.SURFACE)
        r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        r.setOutputFile(f.absolutePath)
        r.setVideoEncoder(MediaRecorder.VideoEncoder.H264)
        r.setVideoSize(w, h)
        r.setVideoFrameRate(30)
        r.setVideoEncodingBitRate(maxOf(2_000_000, w * h * 5))
        if (mic) {
            r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            r.setAudioEncodingBitRate(128_000)
            r.setAudioSamplingRate(44_100)
        }
        r.prepare()
        recorder = r
        display = p.createVirtualDisplay("ToolKitScreen", w, h, m.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, r.surface, null, null)
        r.start()
    }

    /** Stops everything once; a recording that never got a frame is deleted, not left half-written. */
    @Synchronized
    private fun finish(err: String?) {
        if (state != "recording" && err == null && recorder == null) {
            stopSelf()
            return
        }
        var problem = err
        recorder?.let {
            try {
                it.stop()
            } catch (e: RuntimeException) {
                problem = problem ?: "Nothing was recorded."
            }
            it.release()
        }
        recorder = null
        display?.release()
        display = null
        projection?.stop()
        projection = null
        if (problem != null) {
            file?.delete()
            error = problem
            state = "error"
        } else {
            path = file?.absolutePath
            state = "done"
        }
        file = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE)
        else @Suppress("DEPRECATION") stopForeground(true)
        stopSelf()
    }

    override fun onDestroy() {
        if (state == "recording") finish(null)
        super.onDestroy()
    }

    private fun notification(): Notification {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Screen recording", NotificationManager.IMPORTANCE_LOW))
        }
        val stop = PendingIntent.getService(
            this, 0, Intent(this, ScreenRecordService::class.java).setAction(STOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(this, 1, it, PendingIntent.FLAG_IMMUTABLE)
        }
        val b = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) Notification.Builder(this, CHANNEL)
        else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setContentTitle("Recording the screen")
            .setContentText("Tap Stop, or open Toolbench, to finish.")
            .setSmallIcon(applicationInfo.icon)
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(Notification.Action.Builder(null, "Stop", stop).build())
            .build()
    }
}
