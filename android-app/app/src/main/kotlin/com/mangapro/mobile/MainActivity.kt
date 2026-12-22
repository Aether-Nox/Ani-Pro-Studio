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
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONObject
import org.json.JSONArray
import android.graphics.Canvas
import android.util.Base64
import android.text.InputType
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var urlBar: EditText
    private lateinit var shieldBtn: Button
    private lateinit var shield: AdBlockEngine
    private val translator = GeminiTranslator()
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    @Volatile private var currentHost: String? = null
    private val prefs by lazy { getSharedPreferences("mp_prefs", Context.MODE_PRIVATE) }
    private val vault by lazy { KeyVault(prefs) }
    private var batch: Job? = null
    @Volatile private var epoch = 0
    private var filtering: Job? = null
    private var captureAllowed = false
    private val captureLock = Mutex()
    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shield = AdBlockEngine(this)
        shield.enabled = prefs.getBoolean("enabled", true)
        shield.proMode = prefs.getBoolean("pro", true)
        scope.launch(Dispatchers.IO) { runCatching { vault.read() } }

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or
                androidx.core.view.WindowInsetsCompat.Type.displayCutout() or androidx.core.view.WindowInsetsCompat.Type.ime())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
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
            text = modeName()
            setOnClickListener { cycleShieldMode() }
        }
        val translateBtn = Button(this).apply {
            text = "Tr"
            setOnClickListener { startBatch() }
        }
        val settingsBtn = Button(this).apply {
            text = "⚙"
            setOnClickListener { openSettingsDialog() }
        }
        for (button in listOf(shieldBtn, translateBtn, settingsBtn)) {
            button.minWidth = (48 * resources.displayMetrics.density).toInt()
            button.minimumWidth = button.minWidth
            button.setPadding(12, 0, 12, 0)
        }
        bar.addView(urlBar); bar.addView(shieldBtn); bar.addView(translateBtn); bar.addView(settingsBtn)

        val readerOverlayJs = assets.open("shield/reader-overlay.js").bufferedReader().use { it.readText() }

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = true
                setSupportMultipleWindows(true)
            }
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW

            webChromeClient = object : WebChromeClient() {
                override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                    if (!isUserGesture || resultMsg == null) return false
                    val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                    val child = WebView(this@MainActivity)
                    child.settings.apply { allowContentAccess = false; allowFileAccess = false }
                    var closed = false
                    fun closeChild() {
                        if (closed) return
                        closed = true
                        child.stopLoading()
                        child.destroy()
                    }
                    child.webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                            val uri = req.url
                            if (!closed && req.isForMainFrame && uri.scheme == "https" && uri.host != null && uri.userInfo == null) {
                                AlertDialog.Builder(this@MainActivity).setTitle("Open in this tab?")
                                    .setMessage(uri.host).setNegativeButton("Cancel", null)
                                    .setPositiveButton("Open") { _, _ -> loadInput(uri.toString()) }.show()
                            }
                            child.post { closeChild() }
                            return true
                        }
                    }
                    transport.webView = child
                    resultMsg.sendToTarget()
                    view?.postDelayed({ closeChild() }, 5000)
                    return true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val u = request?.url ?: return false
                    return u.scheme != "https"
                }
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    val u = request?.url?.toString() ?: return null
                    if (request.isForMainFrame || request.method != "GET") return null
                    val dest = request.requestHeaders.entries.firstOrNull { it.key.equals("sec-fetch-dest", true) }?.value.orEmpty()
                    return shield.intercept(u, currentHost, dest)
                }
                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    epoch++
                    batch?.cancel()
                    filtering?.cancel()
                    captureAllowed = false
                    currentHost = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
                    shield.pausedHost = currentHost?.takeIf { prefs.getBoolean("paused:$it", false) }
                    shieldBtn.text = modeName()
                    urlBar.setText(url ?: "")
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    if (url != view?.url || url?.startsWith("https://") != true) return
                    injectShield()
                    view?.evaluateJavascript(readerOverlayJs, null)
                }
            }
        }

        root.addView(bar); root.addView(webView)
        setContentView(root)
        urlBar.isEnabled = false
        scope.launch {
            val loaded = withContext(Dispatchers.IO) { runCatching { shield.loadDomains() }.isSuccess }
            if (!loaded) toast("Filters unavailable. Browsing without protection.")
            urlBar.isEnabled = true
            shieldBtn.text = modeName()
            urlBar.requestFocus()
        }
    }

    private fun injectShield() {
        val host = currentHost ?: return
        if (!shield.active(host)) return
        val id = epoch
        filtering = scope.launch {
            val scripts = withContext(Dispatchers.Default) {
                listOf(shield.defuseJs, shield.pageJs,
                    if (shield.proMode && shield.hasScriptlets(host)) shield.scriptletsJs else "",
                    shield.buildCosmeticPayloadJs(host))
            }
            if (id == epoch && shield.active(host)) {
                for (js in scripts) if (js.isNotEmpty()) webView.evaluateJavascript(js, null)
            }
        }
    }

    private suspend fun js(code: String): String = withTimeout(8000) {
        suspendCancellableCoroutine { cont ->
            webView.evaluateJavascript(code) { if (cont.isActive) cont.resume(it ?: "null") }
        }
    }

    private suspend fun capture(rect: JSONArray): String {
        if (!captureAllowed) {
            captureAllowed = suspendCancellableCoroutine { cont ->
                val dialog = AlertDialog.Builder(this)
                    .setTitle("Translate visible panel?")
                    .setMessage("This reader restricts image access. Send a crop of the visible webpage to Gemini? The crop may include overlaid content. Applies until navigation.")
                    .setPositiveButton("Allow") { _, _ -> if (cont.isActive) cont.resume(true) }
                    .setNegativeButton("Cancel") { _, _ -> if (cont.isActive) cont.resume(false) }
                    .setOnCancelListener { if (cont.isActive) cont.resume(false) }.show()
                cont.invokeOnCancellation { dialog.dismiss() }
            }
            if (!captureAllowed) throw CancellationException()
        }
        require(rect.length() == 4)
        val (l,t,r,b) = (0..3).map { rect.getDouble(it).also { v -> require(v in 0.0..1.0) } }
        val width = (r-l)*webView.width
        val height = (b-t)*webView.height
        require(width > 1 && height > 1)
        val scale = minOf(1.0, 1100/width, 2500/height)
        val bitmap = Bitmap.createBitmap((width*scale).toInt(), (height*scale).toInt(), Bitmap.Config.ARGB_8888)
        try {
            val canvas = Canvas(bitmap)
            canvas.scale(scale.toFloat(),scale.toFloat())
            canvas.translate(-webView.scrollX-(l*webView.width).toFloat(),-webView.scrollY-(t*webView.height).toFloat())
            webView.draw(canvas)
            return withContext(Dispatchers.Default) {
                val out = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 88, out)
                Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            }
        } finally { bitmap.recycle() }
    }

    private fun validJpeg(data: String): Boolean {
        if (!translator.validImage(data)) return false
        val bytes = Base64.decode(data, Base64.NO_WRAP)
        val opts = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        return opts.outMimeType == "image/jpeg" && opts.outWidth in 1..1100 && opts.outHeight in 1..2550
    }

    private fun startBatch() {
        if (batch?.isActive == true) { batch?.cancel(); toast("Translation stopped"); return }
        val url = webView.url ?: return
        if (!url.startsWith("https://") || currentHost != Uri.parse(url).host?.lowercase()) return
        val id = epoch
        if (!webView.hasWindowFocus()) return
        batch = scope.launch {
            try {
                val keys = withContext(Dispatchers.IO) { vault.read() }.lines().map { it.trim() }
                    .filter { it.matches(Regex("[A-Za-z0-9_.-]{12,200}")) }.distinct().take(32)
                if (keys.isEmpty()) { toast("Add a Gemini key in settings"); return@launch }
                val lang = prefs.getString("lang","English").orEmpty().take(60)
                val count = js("window.__mpReader?.begin()").toIntOrNull()?.coerceIn(0,12) ?: 0
                if (count == 0) { toast("No untranslated panels in view"); return@launch }
                var success = 0
                var failure = ""
                toast("Translating $count sections. Tap Tr to stop.")
                val manager = getSystemService(android.app.ActivityManager::class.java)
                val memory = android.app.ActivityManager.MemoryInfo()
                manager?.getMemoryInfo(memory)
                val parallelism = if (keys.size > 1 && manager != null && !manager.isLowRamDevice &&
                    !memory.lowMemory && memory.availMem > 700L * 1024 * 1024 && manager.memoryClass >= 256) 2 else 1
                var next = 0
                var halt = false
                // State mutations stay on Main. The job pool owns at most two JPEGs.
                coroutineScope {
                    repeat(parallelism) {
                        launch {
                            while (next < count && !halt) {
                                val index = next++

                                ensureActive()
                                if (id != epoch || webView.url != url) break
                                try {
                                    val raw = js("window.__mpReader?.tile($index)")
                                    if (raw.length > 4300000) continue
                                    val jpeg = if (raw.startsWith("[")) captureLock.withLock {
                                        ensureActive()
                                        if (id != epoch || webView.url != url) throw CancellationException()
                                        capture(JSONArray(raw))
                                    } else JSONArray("[$raw]").getString(0)
                                    if (id != epoch || webView.url != url) break
                                    val result = withContext(Dispatchers.IO) {
                                        val job = coroutineContext.job
                                        if (!validJpeg(jpeg)) JSONObject().put("error","Invalid panel image").toString()
                                        else {
                                            val start = index % keys.size
                                            translator.translate(keys.drop(start) + keys.take(start), lang, jpeg) { job.isActive && epoch == id }
                                        }
                                    }
                                    if (id != epoch || webView.url != url) break
                                    val obj = JSONObject(result)
                                    if (obj.has("error")) {
                                        failure = obj.optString("error")
                                        if (failure.startsWith("HTTP 429") || failure.startsWith("HTTP 403")) { halt = true; break }
                                        continue
                                    }
                                    val rows = obj.getJSONArray("translations")
                                    if (js("window.__mpReader?.render($index,$rows)") == "true") success++
                                } catch (e: CancellationException) { throw e }
                                catch (_: Exception) { failure = "Panel unavailable" }
                            }
                        }
                    }
                }
                if (epoch == id) toast("Translated $success/$count sections. $failure")
            } catch (e: CancellationException) { throw e }
            catch (_: Exception) { toast("Translation unavailable. Check the reader and key settings.") }
            finally { if (epoch == id) webView.evaluateJavascript("window.__mpReader?.finish()", null) }
        }
    }

    private fun modeName() = when {
        !shield.ready -> "Off"
        !shield.enabled -> "Off"
        shield.pausedHost != null -> "Paused"
        shield.proMode -> "Pro"
        else -> "Std"
    }

    private fun loadInput(raw: String) {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return
        val url = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else "https://$trimmed"
        if (Uri.parse(url).let { it.scheme != "https" || it.host.isNullOrBlank() || it.userInfo != null }) {
            toast("Use a valid HTTPS address"); return
        }
        urlBar.clearFocus()
        webView.requestFocus()
        getSystemService(android.view.inputmethod.InputMethodManager::class.java)
            ?.hideSoftInputFromWindow(urlBar.windowToken, 0)
        webView.loadUrl(url)
    }

    private fun cycleShieldMode() {
        when {
            shield.enabled && shield.proMode -> { shield.proMode = false; shieldBtn.text = "Std" }
            shield.enabled && !shield.proMode -> { shield.enabled = false; shieldBtn.text = "Off" }
            else -> { shield.enabled = true; shield.proMode = true; shieldBtn.text = "Pro" }
        }
        prefs.edit().putBoolean("enabled", shield.enabled).putBoolean("pro", shield.proMode).apply()
        shieldBtn.text = modeName()
        webView.reload()
    }

    private fun openSettingsDialog() {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(40, 24, 40, 12) }
        val keyInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            isSaveEnabled = false
            hint = "New keys, one per line. Blank keeps existing keys."
            minLines = 3
        }
        val langInput = EditText(this).apply {
            hint = "Target language (e.g. English)"
            setText(prefs.getString("lang", "English"))
        }
        val clear = CheckBox(this).apply { text = "Remove saved keys" }
        val host = currentHost
        val pause = CheckBox(this).apply {
            text = "Pause Shield on " + host.orEmpty()
            isEnabled = host != null
            isChecked = host != null && shield.pausedHost == host
        }
        box.addView(keyInput); box.addView(langInput); box.addView(clear); box.addView(pause)
        box.addView(TextView(this).apply { text = if (shield.ready) "Shield 2.0 · Filters " +
            assets.open("shield/version.txt").bufferedReader().use { it.readText() } else "Filters unavailable" })
        AlertDialog.Builder(this)
            .setTitle("Manga Pro Settings")
            .setView(box)
            .setPositiveButton("Save") { _, _ ->
                val newKeys = keyInput.text.toString().trim()
                val erase = clear.isChecked
                scope.launch {
                    try {
                        withContext(Dispatchers.IO) {
                            if (erase || newKeys.isNotBlank()) vault.save(if (erase) "" else newKeys)
                        }
                        prefs.edit().putString("lang", langInput.text.toString().ifBlank { "English" }).apply()
                        if (host != null && pause.isChecked != (shield.pausedHost == host)) {
                            prefs.edit().putBoolean("paused:$host", pause.isChecked).apply()
                            if (currentHost == host) webView.reload()
                        }
                        toast("Saved")
                    } catch (_: Exception) { toast("Could not store keys securely") }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    @Deprecated("Back navigation")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        epoch++
        scope.cancel()
        webView.destroy()
        super.onDestroy()
    }
}
