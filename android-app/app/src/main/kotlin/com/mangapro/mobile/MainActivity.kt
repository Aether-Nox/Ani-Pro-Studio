package com.mangapro.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.view.inputmethod.EditorInfo
import android.webkit.*
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import kotlinx.coroutines.*
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var urlBar: EditText
    private lateinit var shieldBtn: Button
    private lateinit var shield: AdBlockEngine
    private val translator = GeminiTranslator()
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    @Volatile private var currentHost: String? = null
    @Volatile private var translateArmed: Boolean = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shield = AdBlockEngine(this)
        scope.launch(Dispatchers.IO) { shield.loadDomains() }

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(12, 12, 12, 12)
        }

        urlBar = EditText(this).apply {
            hint = "Enter manga URL..."
            setSingleLine(true)
            imeOptions = EditorInfo.IME_ACTION_GO
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) { loadInput(text.toString()); true } else false
            }
        }
        shieldBtn = Button(this).apply {
            text = "Pro"
            setOnClickListener { cycleShieldMode() }
        }
        val translateBtn = Button(this).apply {
            text = "Tr"
            setOnClickListener {
                translateArmed = true
                webView.evaluateJavascript("window.__mpTranslateVisible && window.__mpTranslateVisible();", null)
            }
        }
        val settingsBtn = Button(this).apply {
            text = "⚙"
            setOnClickListener { openSettingsDialog() }
        }
        bar.addView(urlBar); bar.addView(shieldBtn); bar.addView(translateBtn); bar.addView(settingsBtn)

        val readerOverlayJs = assets.open("shield/reader-overlay.js").bufferedReader().use { it.readText() }

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                setSupportMultipleWindows(true)
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }
            addJavascriptInterface(object {
                @JavascriptInterface
                fun translatePanelAsync(reqId: Int, b64: String, src: String, pageUrl: String) {
                    if (!translateArmed) {
                        val denied = JSONObject().put("error", "Tap Tr to translate.").toString()
                        runOnUiThread { webView.evaluateJavascript("window.__mpOnTranslate?.(${reqId}, ${JSONObject.quote(denied)});", null) }
                        return
                    }
                    scope.launch(Dispatchers.IO) {
                        val prefs = getSharedPreferences("mp_prefs", Context.MODE_PRIVATE)
                        val keys = (prefs.getString("keys", "") ?: "").lines().map { it.trim() }.filter { it.isNotEmpty() }
                        val lang = prefs.getString("lang", "English") ?: "English"
                        val result = translator.translate(keys, lang, b64, src, pageUrl)
                        withContext(Dispatchers.Main) {
                            webView.evaluateJavascript("window.__mpOnTranslate?.(${reqId}, ${JSONObject.quote(result)});", null)
                        }
                    }
                }
                @JavascriptInterface
                fun finishBatch() { translateArmed = false }
                @JavascriptInterface
                fun toast(msg: String) = runOnUiThread { Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show() }
            }, "MangaProNative")

            webChromeClient = object : WebChromeClient() {
                override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                    if (shield.enabled) return false
                    return super.onCreateWindow(view, isDialog, isUserGesture, resultMsg)
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val u = request?.url ?: return false
                    if (shield.enabled && shield.isBlockedHost(u.host)) return true
                    return false
                }
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    val u = request?.url?.toString() ?: return null
                    val refHost = request.requestHeaders["Referer"]?.let { runCatching { Uri.parse(it).host?.lowercase() }.getOrNull() }
                    return shield.intercept(u, currentHost ?: refHost)
                }
                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    translateArmed = false
                    currentHost = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
                    urlBar.setText(url ?: "")
                    injectShield(view)
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    injectShield(view)
                    view?.evaluateJavascript(readerOverlayJs, null)
                }
            }
        }

        root.addView(bar); root.addView(webView)
        setContentView(root)
        webView.loadUrl("https://d3ward.github.io/toolz/adblock")
    }

    private fun injectShield(view: WebView?) {
        if (!shield.enabled || view == null) return
        view.evaluateJavascript(shield.defuseJs, null)
        if (shield.proMode) view.evaluateJavascript(shield.scriptletsJs, null)
        view.evaluateJavascript(shield.pageJs, null)
        val cos = shield.buildCosmeticPayloadJs(currentHost)
        if (cos.isNotEmpty()) view.evaluateJavascript(cos, null)
    }

    private fun loadInput(raw: String) {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return
        val url = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else "https://$trimmed"
        webView.loadUrl(url)
    }

    private fun cycleShieldMode() {
        when {
            shield.enabled && shield.proMode -> { shield.proMode = false; shieldBtn.text = "Std" }
            shield.enabled && !shield.proMode -> { shield.enabled = false; shieldBtn.text = "Off" }
            else -> { shield.enabled = true; shield.proMode = true; shieldBtn.text = "Pro" }
        }
        webView.reload()
    }

    private fun openSettingsDialog() {
        val prefs = getSharedPreferences("mp_prefs", Context.MODE_PRIVATE)
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(40, 24, 40, 12) }
        val keyInput = EditText(this).apply {
            hint = "Gemini API key(s), one per line"
            setText(prefs.getString("keys", ""))
            minLines = 3
        }
        val langInput = EditText(this).apply {
            hint = "Target language (e.g. English)"
            setText(prefs.getString("lang", "English"))
        }
        box.addView(keyInput); box.addView(langInput)
        AlertDialog.Builder(this)
            .setTitle("Manga Pro Settings")
            .setView(box)
            .setPositiveButton("Save") { _, _ ->
                prefs.edit().putString("keys", keyInput.text.toString()).putString("lang", langInput.text.toString().ifBlank { "English" }).apply()
                Toast.makeText(this, "Saved.", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    @Deprecated("Back navigation")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        scope.cancel()
        webView.destroy()
        super.onDestroy()
    }
}
