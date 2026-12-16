package com.ultimatetoolkit.app

import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : TauriActivity() {
  // The page draws under the status and navigation bars (edge to edge), but Android's WebView doesn't fill
  // env(safe-area-inset-*), so the bars' heights (CSS px) are handed to it through ToolkitShell.
  @Volatile private var top = 0f
  @Volatile private var bottom = 0f
  private var web: WebView? = null

  // Banner ad (context/DECISIONS.md "banner ads"): a 320x50 banner in a strip below the WebView, over the gesture
  // bar. The WebView is shortened by the strip's height, so the page never lies under the ad. The strip shows only
  // once an ad has loaded, and hides while the keyboard is up or the page asks (full-screen modes).
  private var nav = 0 // gesture bar, px
  private var ime = 0 // keyboard, px
  private var strip: FrameLayout? = null
  private var line: View? = null
  private var ad: AdView? = null
  @Volatile private var adLoaded = false
  @Volatile private var adWanted = true
  private val adsStarted = AtomicBoolean(false)
  private lateinit var consent: ConsentInformation

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    ViewCompat.setOnApplyWindowInsetsListener(window.decorView) { v, insets ->
      val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      // Edge to edge, Android no longer shrinks the page for the keyboard: the content is padded by its height,
      // so the page (and any sheet on it) ends above the keyboard, and the gesture bar under it needs no room.
      ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      findViewById<View>(android.R.id.content)?.setPadding(0, 0, 0, ime)
      top = i.top / resources.displayMetrics.density
      nav = i.bottom
      layoutAd()
      ViewCompat.onApplyWindowInsets(v, insets)
    }
    // Consent first (EEA, UK, Switzerland): the form shows only where the law asks for it. Ads start once it
    // allows them; canRequestAds() also carries the answer from the last session, so returning users don't wait.
    // Every ads call is guarded: an ads failure must cost the banner, never the app.
    runCatching {
      consent = UserMessagingPlatform.getConsentInformation(this)
      consent.requestConsentInfoUpdate(
        this,
        ConsentRequestParameters.Builder().build(),
        { runCatching { UserMessagingPlatform.loadAndShowConsentFormIfRequired(this) { startAds() } } },
        { startAds() },
      )
    }
  }

  /** Starts the ads SDK once consent allows it and the app's own WebView is up (never racing its start). */
  private fun startAds() {
    if (strip == null || !::consent.isInitialized) return
    if (!runCatching { consent.canRequestAds() }.getOrDefault(false) || !adsStarted.compareAndSet(false, true)) return
    runCatching {
      // Family-friendly ads only: the app is rated for everyone.
      MobileAds.setRequestConfiguration(
        RequestConfiguration.Builder().setMaxAdContentRating(RequestConfiguration.MAX_AD_CONTENT_RATING_PG).build()
      )
      MobileAds.initialize(this) { runOnUiThread { runCatching { loadAd() } } }
    }
  }

  private fun loadAd() {
    val box = strip ?: return
    if (ad != null) return
    ad = AdView(this).apply {
      adUnitId = BuildConfig.AD_UNIT
      setAdSize(AdSize.BANNER)
      // A failed load keeps the strip hidden; the ad unit's own refresh tries again later (offline, no fill).
      adListener = object : AdListener() {
        override fun onAdLoaded() {
          adLoaded = true
          layoutAd()
        }
      }
      val at = FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER_HORIZONTAL)
      at.topMargin = gap()
      box.addView(this, at)
      loadAd(AdRequest.Builder().build())
    }
  }

  /** Shows or hides the strip, shortens the WebView to match and tells the page its insets. */
  private fun layoutAd() {
    val d = resources.displayMetrics.density
    val box = strip
    val show = box != null && adLoaded && adWanted && ime == 0
    if (box != null) {
      box.setPadding(0, 0, 0, nav)
      box.visibility = if (show) View.VISIBLE else View.GONE
      (web?.layoutParams as? FrameLayout.LayoutParams)?.let {
        val m = if (show) AdSize.BANNER.getHeightInPixels(this) + gap() + nav else 0
        if (it.bottomMargin != m) {
          it.bottomMargin = m
          web?.layoutParams = it
        }
      }
    }
    bottom = if (ime > 0 || show) 0f else nav / d
    web?.evaluateJavascript("window.dispatchEvent(new Event('toolkit-insets'))", null)
  }

  /** 4dp of paper with a hairline between the ad and the bars above it, against stray taps. */
  private fun gap() = (4 * resources.displayMetrics.density).toInt()

  override fun onWebViewCreate(webView: WebView) {
    web = webView
    // No pinch or double-tap zoom: the layout is made for the phone's width.
    webView.settings.setSupportZoom(false)
    webView.settings.builtInZoomControls = false
    webView.settings.displayZoomControls = false
    webView.addJavascriptInterface(Shell(), "ToolkitShell")
    // wry sets the WebView as the content view right after this call, which would drop a strip added now.
    webView.post { runCatching { addStrip() } }
  }

  private fun addStrip() {
    val box = FrameLayout(this).apply { visibility = View.GONE }
    line = View(this).also {
      box.addView(it, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, resources.displayMetrics.density.toInt().coerceAtLeast(1), Gravity.TOP))
    }
    addContentView(box, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM))
    strip = box
    paintStrip(light)
    layoutAd()
    startAds()
  }

  private var light = true

  /** The strip in the theme's paper and hairline colours (src/design/tokens.css). */
  private fun paintStrip(light: Boolean) {
    strip?.setBackgroundColor(Color.parseColor(if (light) "#F6F4EC" else "#1B1A1D"))
    line?.setBackgroundColor(Color.parseColor(if (light) "#E2DCCD" else "#3A383D"))
  }

  override fun onPause() {
    runCatching { ad?.pause() }
    super.onPause()
  }

  override fun onResume() {
    super.onResume()
    runCatching { ad?.resume() }
  }

  override fun onDestroy() {
    runCatching { ad?.destroy() }
    super.onDestroy()
  }

  inner class Shell {
    /** "top,bottom,ad" in CSS pixels; ad is the banner's height once one has loaded, else 0. */
    @JavascriptInterface fun insets(): String = "$top,$bottom,${if (adLoaded) AdSize.BANNER.height else 0}"

    /** Dark status and navigation bar icons on the light theme, light icons on the dark one. */
    @JavascriptInterface fun lightBars(light: Boolean) {
      runOnUiThread {
        this@MainActivity.light = light
        paintStrip(light)
        WindowCompat.getInsetsController(window, window.decorView).apply {
          isAppearanceLightStatusBars = light
          isAppearanceLightNavigationBars = light
        }
      }
    }

    /** The page hides the banner for full-screen modes (useNoAd in src/core/store.ts). */
    @JavascriptInterface fun adVisible(on: Boolean) {
      runOnUiThread {
        adWanted = on
        layoutAd()
      }
    }

    /** Whether the consent rules ask for a "Privacy choices" entry (Settings shows it then). */
    @JavascriptInterface fun privacyRequired(): Boolean = runCatching {
      this@MainActivity::consent.isInitialized &&
        consent.privacyOptionsRequirementStatus == ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
    }.getOrDefault(false)

    @JavascriptInterface fun privacyOptions() {
      runOnUiThread { runCatching { UserMessagingPlatform.showPrivacyOptionsForm(this@MainActivity) {} } }
    }
  }
}
