package com.ultimatetoolkit.app

import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  // The page draws under the status and navigation bars (edge to edge), but Android's WebView doesn't fill
  // env(safe-area-inset-*), so the bars' heights (CSS px) are handed to it through ToolkitShell.
  @Volatile private var top = 0f
  @Volatile private var bottom = 0f
  private var web: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { v, insets ->
      val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      // Edge to edge, Android no longer shrinks the page for the keyboard: the content is padded by its height,
      // so the page (and any sheet on it) ends above the keyboard, and the gesture bar under it needs no room.
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      findViewById<View>(android.R.id.content)?.setPadding(0, 0, 0, ime)
      val d = resources.displayMetrics.density
      top = i.top / d
      bottom = if (ime > 0) 0f else i.bottom / d
      web?.evaluateJavascript("window.dispatchEvent(new Event('toolkit-insets'))", null)
      ViewCompat.onApplyWindowInsets(v, insets)
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    web = webView
    // No pinch or double-tap zoom: the layout is made for the phone's width.
    webView.settings.setSupportZoom(false)
    webView.settings.builtInZoomControls = false
    webView.settings.displayZoomControls = false
    webView.addJavascriptInterface(Shell(), "ToolkitShell")
  }

  inner class Shell {
    /** "top,bottom" in CSS pixels. */
    @JavascriptInterface fun insets(): String = "$top,$bottom"

    /** Dark status and navigation bar icons on the light theme, light icons on the dark one. */
    @JavascriptInterface fun lightBars(light: Boolean) {
      runOnUiThread {
        WindowCompat.getInsetsController(window, window.decorView).apply {
          isAppearanceLightStatusBars = light
          isAppearanceLightNavigationBars = light
        }
      }
    }
  }
}
