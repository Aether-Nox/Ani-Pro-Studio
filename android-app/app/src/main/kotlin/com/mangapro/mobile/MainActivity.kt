package com.mangapro.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.text.InputType
import android.util.Base64
import android.view.View
import android.view.inputmethod.EditorInfo
import android.webkit.*
import android.widget.*
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume

class MainActivity : AppCompatActivity() {
    private var browser: WebView? = null
    private val webView: WebView get() = checkNotNull(browser)
    private fun ensureBrowser(){
        if(browser!=null)return
        browser=createBrowserWebView().apply { visibility=View.GONE }
        layout.addView(webView,1)
        syncDocumentStartShield()
    }
    private lateinit var urlBar: EditText
    private lateinit var shieldBtn: Button
    private lateinit var shield: AdBlockEngine
    private lateinit var layout: LinearLayout
    private lateinit var bar: LinearLayout
    private lateinit var engine: InkEngine
    private var lastPage: String? = null
    private var lastRecovery = -60000L
    private var darkReader = false
    private var earlyHost: String? = null
    private var earlyHandler: ScriptHandler? = null
    private var loaded = false
    private var queued: String? = null
    private var keyCount = 0
    private val translator = GeminiTranslator()
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    @Volatile private var currentHost: String? = null
    private val prefs by lazy { getSharedPreferences("mp_prefs", Context.MODE_PRIVATE) }
    private val vault by lazy { KeyVault(prefs) }
    private val readerOverlayJs by lazy {
        assets.open("shield/reader-overlay.js").bufferedReader().use { it.readText() }
    }
    private val docStartHandlers = mutableListOf<ScriptHandler>()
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
        shield.config=ShieldConfig.read(prefs)
        shield.enabled = prefs.getBoolean("enabled", true)
        shield.proMode = prefs.getBoolean("pro", true)
        shield.fortress = shield.proMode && prefs.getBoolean("fortress", false)

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                androidx.core.view.WindowInsetsCompat.Type.systemBars() or
                    androidx.core.view.WindowInsetsCompat.Type.displayCutout() or
                    androidx.core.view.WindowInsetsCompat.Type.ime()
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(12, 12, 12, 12)
        }

        urlBar = EditText(this).apply {
            hint = "Search or address"
            textSize = 14f
            setSelectAllOnFocus(true)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setSingleLine(true)
            imeOptions = EditorInfo.IME_ACTION_GO
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) { loadInput(text.toString()); true } else false
            }
        }
        shieldBtn = Button(this).apply {
            text = modeName()
            setOnClickListener { chooseShield() }
        }
        val translateBtn = Button(this).apply {
            text = "Tr"
            contentDescription = "Translate full chapter, visible panels or stop"
            setOnClickListener {
                if (batch?.isActive == true) { batch?.cancel(); toast("Translation stopped") }
                else AlertDialog.Builder(this@MainActivity).setTitle("Translate with v18")
                    .setItems(arrayOf("Translate full chapter", "Translate visible panels", "Import loaded pages into Ink")) { _, choice ->
                        when (choice) {
                            0 -> confirmFull()
                            1 -> startBatch()
                            2 -> startBatch(true)
                        }
                    }.show()
            }
        }
        val settingsBtn = Button(this).apply {
            text = "•••"
            contentDescription = "Reader menu"
            setOnClickListener { menu() }
        }
        val homeBtn = Button(this).apply {
            text = "⌂"
            textSize = 22f
            contentDescription = "Ink home"
            setOnClickListener { batch?.cancel(); showInk(true, true) }
        }
        for (button in listOf(homeBtn, shieldBtn, translateBtn, settingsBtn)) {
            button.isAllCaps = false
            button.setTextColor(android.graphics.Color.rgb(199, 77, 47))
            button.setBackgroundResource(android.R.drawable.list_selector_background)
            button.minWidth = (48 * resources.displayMetrics.density).toInt()
            button.minimumWidth = button.minWidth
            button.setPadding(12, 0, 12, 0)
        }
        bar.addView(homeBtn); bar.addView(urlBar); bar.addView(shieldBtn); bar.addView(translateBtn); bar.addView(settingsBtn)

        root.addView(bar)
        engine = InkEngine(this, inkChrome(), ::onInkRequest)
        root.addView(engine.view)
        layout = root
        setContentView(root)
        updateAppearance(false)
        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = back()
        })
        showInk(true)
        urlBar.isEnabled = false
        scope.launch {
            val loaded = withContext(Dispatchers.IO) {
                runCatching {
                    shield.loadDomains()
                    shield.pageJs
                    shield.defuseJs
                    if (shield.config.native) ShieldIndex.available()
                    if (shield.fortress && shield.config.legacy) shield.fortressJs
                }.isSuccess
            }
            if (!loaded) toast("Filters unavailable. Browsing without protection.")
            else syncDocumentStartShield()
            urlBar.isEnabled = true
            shieldBtn.text = modeName()
            this@MainActivity.loaded = true
            engine.send(ink("mode").put("mode", modeName()))
            queued?.let { loadInput(it); queued = null } ?: handleIntent(intent)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createBrowserWebView(): WebView = WebView(this).apply {
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(true)
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                if (shield.active(currentHost)) navigation.child(android.os.SystemClock.elapsedRealtime())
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
                    override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                        if (!closed) { closed = true; v.destroy() }
                        return true
                    }
                    override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                        val uri = req.url
                        if (!closed && req.isForMainFrame && uri.scheme in setOf("http", "https") && uri.host != null && uri.userInfo == null) {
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
                if (u.scheme == "http" && request.isForMainFrame) {
                    if (request.hasGesture() && request.method == "GET") loadInput(u.toString())
                    else toast("Blocked an insecure HTTP redirect")
                    return true
                }
                if (u.scheme != "https" || u.userInfo != null || u.host.isNullOrBlank() || u.host.equals(InkEngine.HOST, true)) return true
                if (request.isForMainFrame && request.method == "GET" && shield.strict(currentHost) && !shield.config.off(currentHost,"navigation") &&
                    navigation.hold(
                        currentHost,
                        u.host.orEmpty().lowercase(),
                        u.path.orEmpty(),
                        request.hasGesture(),
                        request.isRedirect,
                        android.os.SystemClock.elapsedRealtime()
                    )
                ) {
                    confirmRedirect(u)
                    return true
                }
                if (request.isForMainFrame) prepareScriptlets(u)
                return false
            }

            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val u = request?.url?.toString() ?: return null
                if (request.url.host.equals(InkEngine.HOST, true)) return WebResourceResponse("text/plain", "UTF-8", null)
                if (request.isForMainFrame || request.method != "GET") return null
                val dest = request.requestHeaders.entries.firstOrNull { it.key.equals("sec-fetch-dest", true) }?.value.orEmpty()
                return shield.intercept(u, currentHost, dest)
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                epoch++
                batch?.cancel()
                captionJob?.cancel()
                filtering?.cancel()
                captureAllowed = false
                shield.temporary=null
                lastPage = url
                currentHost = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
                shield.compatible = currentHost?.let { prefs.getBoolean("compatible:$it", false) } == true
                shield.pausedHost = currentHost?.takeIf { prefs.getBoolean("paused:$it", false) }
                shieldBtn.text = modeName()
                urlBar.setText(url ?: "")
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                if (url != view?.url || url?.startsWith("https://") != true) return
                injectShield()
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                if (url != view?.url || url?.startsWith("https://") != true) return
                injectShield()
                view?.evaluateJavascript(readerOverlayJs + "\nwindow.__mpReader?.setDark($darkReader)", null)
            }

            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                if (view !== browser || browser==null || isDestroyed) return true
                val now = android.os.SystemClock.elapsedRealtime()
                val retry = lastPage?.takeIf { webView.isShown && now - lastRecovery > 60000 && it.startsWith("https://") }
                lastRecovery = now
                replaceBrowser()
                toast("Reader restarted. Unsaved site changes may be lost.")
                if (retry != null) loadInput(retry) else showInk(true,true)
                return true
            }
        }
    }

    private fun replaceBrowser() {
        epoch++
        batch?.cancel()
        captionJob?.cancel()
        filtering?.cancel()
        captureAllowed = false
        lastPage = null
        currentHost = null
        shield.temporary=null
        shield.pausedHost = null
        shield.compatible = false
        navigation.reset()
        urlBar.setText("")
        removeEarlyScripts()
        layout.removeView(webView)
        webView.destroy()
        shield.trim()
        spareBitmap?.recycle()
        spareBitmap=null
        browser=null
    }

    private fun removeEarlyScripts() {
        runCatching { earlyHandler?.remove() }
        earlyHost = null
        earlyHandler = null
        docStartHandlers.forEach { runCatching { it.remove() } }
        docStartHandlers.clear()
    }

    private fun prepareScriptlets(uri: Uri) {
        if (docStartHandlers.isEmpty() || !shield.proMode || uri.scheme != "https") return
        val host = uri.host?.lowercase() ?: return
        val origin = "https://" + host + if (uri.port > 0) ":" + uri.port else ""
        if (origin == earlyHost) return
        runCatching { earlyHandler?.remove() }
        earlyHandler = null
        earlyHost = null
        if (!shield.hasScriptlets(host) || prefs.getBoolean("paused:$host", false)) return
        val program = "if(window === window.top){\n" + shield.scriptletsFor(host) + "\n}"
        earlyHandler = runCatching { WebViewCompat.addDocumentStartJavaScript(webView, program, setOf(origin)) }.getOrNull()
        if (earlyHandler != null) earlyHost = origin
    }

    private fun syncDocumentStartShield() {
        removeEarlyScripts()
        if (browser==null || !shield.ready || !shield.enabled) return
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return

        val paused = JSONArray(
            prefs.all.keys.filter { it.startsWith("paused:") && prefs.getBoolean(it, false) }
                .map { it.removePrefix("paused:") }
        )
        val compat = JSONArray(
            prefs.all.keys.filter { it.startsWith("compatible:") && prefs.getBoolean(it, false) }
                .map { it.removePrefix("compatible:") }
        )

        val cfg=shield.config
        val popupOff=cfg.exceptions("popup")
        val navOff=cfg.exceptions("navigation")
        val visualOff=cfg.exceptions("cosmetic")
        val fortress=if (!shield.fortress) "" else if(cfg.legacy)shield.fortressJs else shield.modernJs
        val guard=if(shield.fortress && popupOff.length()>0)shield.navJs else ""
        val profile=cfg.memory
        val baseScript = """
            (() => {
              if (window !== window.top || location.protocol !== 'https:') return;
              const h = location.hostname.toLowerCase();
              if (new Set($paused).has(h)) return;
              const excluded=arr=>arr.some(site=>site===h||h.endsWith('.'+site));
              const inkAndroidPolicy={memory:'$profile',sites:excluded($visualOff)?{[h]:{disabled:['cosmetic']}}:{}};
              const allowPopup=excluded($popupOff);
              ${shield.pageJs}
              ;
              if (!new Set($compat).has(h) && !excluded($navOff)) {
                  if(allowPopup){
                      $guard
                  }else{
                      $fortress
                  }
              }
              if(!allowPopup){
                  ${shield.defuseJs}
              }
            })();
        """.trimIndent()
        runCatching { WebViewCompat.addDocumentStartJavaScript(webView, baseScript, setOf("*")) }
            .getOrNull()?.let { docStartHandlers.add(it) }

        lastPage?.let { prepareScriptlets(Uri.parse(it)) }
    }

    private fun injectShield() {
        val host = currentHost ?: return
        if (!shield.active(host)) return
        val id = epoch
        filtering?.cancel()
        val early = docStartHandlers.isNotEmpty()
        val scriptsEarly = earlyHost != null && Uri.parse(lastPage.orEmpty()).authority == earlyHost?.removePrefix("https://")
        filtering = scope.launch {
            val scripts = withContext(Dispatchers.Default) {
                buildList {
                    if (!early) {
                        val cfg=shield.config
                        val allowPopup=cfg.off(host,"popup")
                        if(!cfg.off(host,"cosmetic"))add(shield.pageJs)
                        if (shield.strict(host) && !cfg.off(host,"navigation"))
                            add(if(cfg.legacy)shield.fortressJs else if(allowPopup)shield.navJs else shield.modernJs)
                        if(!allowPopup)add(shield.defuseJs)
                    }
                    if (!scriptsEarly) add(shield.scriptletsFor(host))
                    add(shield.buildCosmeticPayloadJs(host))
                }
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
        val id = epoch
        val target = webView
        try {
            check(js("window.__mpReader?.hideOverlays()") == "true")
            withTimeout(3000) {
                suspendCancellableCoroutine<Unit> { cont ->
                    target.postVisualStateCallback(id.toLong(), object : WebView.VisualStateCallback() {
                        override fun onComplete(requestId: Long) { if (cont.isActive) cont.resume(Unit) }
                    })
                }
            }
            check(id == epoch && target === webView)
            return crop(target, rect)
        } finally {
            if (!isDestroyed && target === webView && id == epoch)
                target.evaluateJavascript("window.__mpReader?.restoreOverlays()", null)
        }
    }

    private var spareBitmap: Bitmap? = null
    private suspend fun crop(target: WebView, rect: JSONArray): String {
        require(target.isShown && !isFinishing && !isDestroyed)
        require(rect.length() == 4)
        val (l, t, r, b) = (0..3).map { rect.getDouble(it).also { v -> require(v in 0.0..1.0) } }
        val width = (r - l) * target.width
        val height = (b - t) * target.height
        require(width > 1 && height > 1)
        val scale = minOf(1.0, 1100 / width, 2500 / height)
        val w=(width*scale).toInt()
        val h=(height*scale).toInt()
        val old=spareBitmap
        spareBitmap=null
        val bitmap=if(old!=null && old.width==w && old.height==h)old else {
            old?.recycle()
            Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888)
        }
        try {
            val canvas = Canvas(bitmap)
            canvas.scale(scale.toFloat(), scale.toFloat())
            canvas.translate(-target.scrollX - (l * target.width).toFloat(), -target.scrollY - (t * target.height).toFloat())
            target.draw(canvas)
            return withContext(Dispatchers.Default) {
                val out = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 88, out)
                Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            }
        } finally {
            if(!isDestroyed && !shield.config.legacy && shield.config.memory!="eco" && bitmap.byteCount<=4194304 && spareBitmap==null){
                bitmap.eraseColor(0)
                spareBitmap=bitmap
            }else bitmap.recycle()
        }
    }

    private fun validJpeg(data: String): Boolean {
        if (!translator.validImage(data)) return false
        val bytes = Base64.decode(data, Base64.NO_WRAP)
        val opts = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
        android.graphics.BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
        return opts.outMimeType == "image/jpeg" && opts.outWidth in 1..1100 && opts.outHeight in 1..2550
    }

    private fun confirmFull() {
        val id = epoch
        val page = webView.url
        AlertDialog.Builder(this).setTitle("Translate full chapter?")
            .setMessage("Scroll through this page and send detected panels to Gemini. API charges apply. Stay here until it finishes. Restricted images require separate crop permission. Tap Tr to stop.")
            .setPositiveButton("Translate") { _, _ ->
                webView.postDelayed({ if (!isDestroyed && page == webView.url && epoch == id && webView.isShown) startBatch(full = true) }, 200)
            }.setNegativeButton("Cancel", null).show()
    }

    private fun startBatch(chapter: Boolean = false, full: Boolean = false) {
        if (batch?.isActive == true) { batch?.cancel(); toast("Translation stopped"); return }
        val url = webView.url ?: return
        if (!url.startsWith("https://") || currentHost != Uri.parse(url).host?.lowercase()) return
        val id = epoch
        if (!webView.isShown) return
        batch = scope.launch {
            try {
                if (!engine.ready) { toast("v18 is starting. Try again shortly."); return@launch }
                if (!chapter && keyCount == 0) { toast("Add a Gemini key in Settings"); return@launch }
                val lang = language()
                var count = if (full) 0 else js("window.__mpReader?.begin($chapter)").toIntOrNull()?.coerceIn(0, if (chapter) 100 else 12) ?: 0
                if (full && js("window.__mpReader?.fullBegin()") != "true") { toast("Reader still loading"); return@launch }
                if (!full && count == 0) { toast(if (chapter) "Scroll to load the chapter first" else "No untranslated panels in view"); return@launch }
                val source = chapterId(url)
                var imageBytes = 0
                if (chapter) engine.send(ink("newChapter").put("url", source))
                var success = 0
                var failure = ""
                toast(if (full) "Translating chapter. Tap Tr to stop." else if (chapter) "Importing up to $count sections. Tap Tr to stop." else "Translating $count sections. Tap Tr to stop.")
                val manager = getSystemService(android.app.ActivityManager::class.java)
                val memory = android.app.ActivityManager.MemoryInfo()
                manager?.getMemoryInfo(memory)
                val parallelism = if (shield.config.memory!="eco" && !chapter && keyCount > 1 && manager != null && !manager.isLowRamDevice &&
                    !memory.lowMemory && memory.availMem > 700L * 1024 * 1024 && manager.memoryClass >= 256
                ) 2 else 1
                var next = 0
                var halt = false
                var retryAt = 0L
                var total = 0
                var steps = 0
                do {
                    if (full) {
                        if (id != epoch || webView.url != url || !webView.isShown) break
                        if (++steps > 2500 || total >= 500) { failure = "Reader safety limit reached"; break }
                        delay(185)
                        count = js("window.__mpReader?.fullNext()").toIntOrNull() ?: -2
                        if (count !in 0..12) {
                            if (count != -1) failure = "Some images did not load"
                            break
                        }
                        if (count == 0) continue
                        count = minOf(count, 500 - total)
                        next = 0
                        urlBar.setText("Chapter · $success done · Tr to stop")
                    }
                    total += count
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
                                        if (raw.length > 4300000 || raw == "null" || chapter && raw.startsWith("[")) continue
                                        val jpeg = if (raw.startsWith("[")) captureLock.withLock {
                                            ensureActive()
                                            if (id != epoch || webView.url != url) throw CancellationException()
                                            capture(JSONArray(raw))
                                        } else if (raw.length >= 2 && raw.startsWith("\"") && raw.endsWith("\"")) {
                                            raw.substring(1, raw.length - 1).replace("\\/", "/")
                                        } else {
                                            JSONArray("[$raw]").getString(0)
                                        }
                                        if (id != epoch || webView.url != url) break
                                        if (!withContext(Dispatchers.Default) { validJpeg(jpeg) }) continue
                                        if (id != epoch || webView.url != url) break
                                        if (chapter) {
                                            imageBytes += jpeg.length
                                            if (imageBytes > 64 * 1024 * 1024) { failure = "48 MiB limit reached"; break }
                                            val added = engine.call(ink("addPage").put("image", jpeg))
                                            if (added.optString("action") == "added") success++
                                            continue
                                        }
                                        val request = ink("panel").put("image", jpeg).put("url", source)
                                            .put("language", lang).put("series", currentHost)
                                        suspend fun submit(): JSONObject {
                                            while (true) {
                                                val wait = retryAt - android.os.SystemClock.elapsedRealtime()
                                                if (wait <= 0) break
                                                delay(wait)
                                            }
                                            ensureActive()
                                            if (halt || id != epoch || webView.url != url) throw CancellationException()
                                            return engine.call(request)
                                        }
                                        var obj = submit()
                                        // A single bounded retry on a server throttle. Never retry a daily
                                        // refusal or discard a partial response already containing translations.
                                        if (obj.optBoolean("rateLimited") && !obj.optBoolean("daily") &&
                                            !obj.optBoolean("partial") && obj.optLong("waitMs") in 0..15000 &&
                                            (obj.optJSONArray("translations")?.length() ?: 0) == 0) {
                                            val wait = obj.optLong("waitMs").takeIf { it > 0 } ?: 2000L
                                            retryAt = maxOf(retryAt, android.os.SystemClock.elapsedRealtime() + wait)
                                            toast("Gemini rate limited. Retrying once.")
                                            obj = submit()
                                        }
                                        if (id != epoch || webView.url != url) break
                                        if (obj.optBoolean("rateLimited") || obj.optBoolean("keysFailed")) {
                                            halt = true
                                            failure = if (obj.optBoolean("rateLimited")) "Gemini rate limited. Resume later." else "Check Gemini access."
                                        }
                                        if (obj.optString("error").isNotBlank() && !obj.optBoolean("partial")) {
                                            failure = obj.optString("error").take(160)
                                            if (halt || failure.contains("429") || failure.contains("403")) { halt = true; break }
                                            continue
                                        }
                                        if (translator.validated(obj.toString()) == null) { failure = "Invalid panel response"; continue }
                                        if (obj.optBoolean("partial")) failure = "Some slices need another pass"
                                        val rows = obj.getJSONArray("translations")
                                        val complete = !obj.optBoolean("partial") && !obj.optBoolean("rateLimited") && !obj.optBoolean("keysFailed")
                                        if (js("window.__mpReader?.render($index,$rows,$complete)") == "true" && complete) success++
                                    } catch (e: CancellationException) {
                                        throw e
                                    } catch (_: Exception) {
                                        failure = "Panel unavailable"
                                    }
                                }
                            }
                        }
                    }
                } while (full && !halt)
                if (epoch == id && webView.url == url) {
                    if (chapter && success > 0) {
                        showInk(true)
                        engine.send(ink("showTools").put("message", "$success/$count sections imported. $failure"))
                    } else if (chapter) toast("Restricted images. Use Open visible area in Ink.")
                    else toast(if (total == 0) "No new readable panels. $failure" else "Translated $success/$total sections. $failure")
                }
            } catch (e: CancellationException) {
                if (!chapter) engine.send(ink("cancel"))
                throw e
            } catch (_: Exception) {
                toast("Translation unavailable. Check the reader and key settings.")
            } finally {
                if (epoch == id) {
                    if (full) urlBar.setText(webView.url)
                    webView.evaluateJavascript("window.__mpReader?.finish()", null)
                }
            }
        }
    }

    private fun modeName() = when {
        !shield.ready -> "Off"
        !shield.enabled -> "Off"
        shield.pausedHost != null -> "Paused"
        shield.fortress && !shield.compatible -> "Fort"
        shield.proMode -> "Pro"
        else -> "Std"
    }

    private fun ink(action: String) = JSONObject().put("action", action)

    private fun bootInk() {
        scope.launch {
            val target = engine
            val stored = withContext(Dispatchers.IO) { runCatching { vault.read() } }
            if (engine !== target) return@launch
            val keys = stored.getOrElse {
                toast("Could not unlock saved keys. The encrypted vault was left intact.")
                ""
            }.lines().map { it.trim() }.filter(translator::validKey).distinct().take(32)
            keyCount = keys.size
            engine.send(ink("boot").put("legacy",shield.config.legacy).put("memory",shield.config.memory).put("keys", JSONArray(keys)).put("language", language()).put("mode", modeName()))
        }
    }

    private fun language() = prefs.getString("lang", "English").orEmpty().take(60)

    private fun showInk(show: Boolean, home: Boolean = false) {
        if (show) {
            if (home) batch?.cancel()
            captionJob?.cancel()
            browser?.onPause()
            if (home) engine.send(ink("home").put("mode", modeName()).put("host", currentHost.orEmpty()))
        } else {
            if (engine.view.isShown) engine.send(ink("home"))
            webView.onResume()
        }
        engine.view.visibility = if (show) View.VISIBLE else View.GONE
        browser?.visibility = if (show) View.GONE else View.VISIBLE
        bar.visibility = if(show) View.GONE else View.VISIBLE
        releaseLater()
    }

    private fun updateAppearance(dark: Boolean) {
        darkReader = dark
        if (currentHost != null) webView.evaluateJavascript("window.__mpReader?.setDark($dark)", null)
        val controller = androidx.core.view.WindowCompat.getInsetsController(window, layout)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
        layout.setBackgroundColor(android.graphics.Color.parseColor(if (dark) "#0f141f" else "#f5f5f7"))
        urlBar.setTextColor(android.graphics.Color.parseColor(if (dark) "#f5f5f7" else "#172033"))
        urlBar.setHintTextColor(android.graphics.Color.parseColor(if (dark) "#b1bdd2" else "#60697c"))
        for (i in 0 until bar.childCount) {
            (bar.getChildAt(i) as? Button)?.setTextColor(android.graphics.Color.parseColor(if (dark) "#ff8968" else "#b53720"))
        }
    }

    private fun onInkRequest(data: JSONObject) {
        when (data.optString("action")) {
            "shieldCenter" -> shieldControl(data)
            "ready" -> {
                val cfg=shield.config
                if(!checkStarted && !cfg.legacy && cfg.prefs.optBoolean("auto") && shield.enabled &&
                    System.currentTimeMillis()-prefs.getLong("lastPackCheck",0)>86400000L){
                    checkStarted=true
                    shieldControl(JSONObject().put("op","automatic"))
                }
            }
            "region" -> scope.launch {
                val answer = ink("regionResult").put("id", data.optInt("id"))
                try {
                    val jpeg = crop(engine.view, data.getJSONArray("rect"))
                    answer.put("image", jpeg)
                } catch (_: Exception) { answer.put("error", "Select a visible area in Ink") }
                engine.send(answer)
            }
            "export" -> export(data)
            "resumeSite" -> if (currentHost != null) showInk(false)
            "rendererGone" -> {
                centerOpen=false
                batch?.cancel()
                captionJob?.cancel()
                chooser = null
                pendingExport = null
                val shown = engine.view.isShown
                layout.removeView(engine.view)
                engine.destroy()
                engine = InkEngine(this, inkChrome(), ::onInkRequest)
                engine.view.visibility = if (shown) View.VISIBLE else View.GONE
                layout.addView(engine.view)
                toast("Ink restarted. Reopen unsaved files and resume translation.")
            }
            "appearance" -> updateAppearance(data.optBoolean("dark"))
            "connected" -> bootInk()
            "browse" -> loadInput(data.optString("query"))
            "settings" -> openSettingsDialog()
            "shield" -> chooseShield()
            "failed" -> toast("Could not start v18. Check Android System WebView.")
        }
    }

    private var captionJob: Job? = null

    private fun captions() {
        if (captionJob?.isActive == true) {
            captionJob?.cancel()
            toast("Subtitles stopped")
            return
        }
        if (!engine.ready || keyCount == 0) { toast("Add a Gemini key in Settings first"); return }
        val page = webView.url ?: return
        val id = epoch
        val target = language()
        if (!target.matches(Regex("[A-Za-z ]{1,40}"))) { toast("Use a language name such as English"); return }
        AlertDialog.Builder(this).setTitle("Translate video captions?")
            .setMessage("Send this page’s readable caption text to Gemini for $target subtitles during playback? API charges may apply. Choose this option again to stop.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Translate") { _, _ ->
                if (webView.url != page || epoch != id || !webView.isShown) return@setPositiveButton
                captionJob = scope.launch {
                    try {
                        if (js("window.__mpReader?.openTrack()") != "true") {
                            toast("Enable the video’s captions or open a video in Ink.")
                            return@launch
                        }
                        var idle = 0
                        var translated = 0
                        while (isActive && epoch == id && webView.url == page && webView.isShown) {
                            val raw = js("window.__mpReader?.nextLines()")
                            if (raw == "null" || raw.length > 48000) break
                            val rows = JSONArray(raw)
                            if (rows.length() == 0) {
                                if (++idle >= 40 && translated == 0) { toast("No readable captions"); break }
                                delay(700)
                                continue
                            }
                            require(rows.length() <= 16)
                            val request = ink("track").put("language", target).put("lines", rows)
                            val reply = engine.call(request)
                            if (epoch != id || webView.url != page) break
                            val cues = reply.optJSONArray("cues")
                            if (cues == null || cues.length() == 0) { toast("Subtitle translation unavailable. Check the language and keys."); break }
                            if (js("window.__mpReader?.putLines($cues)") != "true") break
                            translated += cues.length()
                        }
                    } catch (e: CancellationException) {
                        throw e
                    } catch (_: Exception) {
                        toast("Could not read this caption track")
                    } finally {
                        if (epoch == id) webView.evaluateJavascript("window.__mpReader?.closeTrack()", null)
                        engine.send(ink("stopTrack"))
                    }
                }
            }.show()
    }

    private fun visibleInInk() {
        val id = epoch
        val page = webView.url ?: return
        if (!engine.ready || batch?.isActive == true) { toast("Wait for the current task to finish"); return }
        AlertDialog.Builder(this).setTitle("Open visible area in Ink?")
            .setMessage("Copy the visible webpage, including overlays, into the reader on this device. Translation is a separate step.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Open") { _, _ ->
                webView.postDelayed({
                    if (epoch == id && webView.isShown && !isDestroyed) batch = scope.launch {
                        try {
                            val image = crop(webView, JSONArray("[0,0,1,1]"))
                            if (epoch != id || !webView.isShown) return@launch
                            engine.send(ink("newChapter").put("url", chapterId(page) + "#" + webView.scrollY))
                            val added = engine.call(ink("addPage").put("image", image))
                            if (added.optString("action") != "added") error("No image")
                            showInk(true)
                            engine.send(ink("showTools").put("message", "Visible area · Open v18 Tools to translate."))
                        } catch (_: Exception) { if (id == epoch) toast("Visible area unavailable") }
                    }
                }, 200)
            }.show()
    }

    private fun chapterId(url: String): String {
        // Keep chapter query IDs distinct without saving signed URLs in checkpoints.
        val hash = java.security.MessageDigest.getInstance("SHA-256").digest(url.toByteArray())
        return "https://" + InkEngine.HOST + "/chapters/" + Base64.encodeToString(hash, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun menu() {
        val items = arrayOf(
            "Read loaded chapter in Ink",
            "Save this site",
            "Reload page",
            "Settings",
            if (captionJob?.isActive == true) "Stop video captions" else "Translate video captions",
            "Open visible area in Ink",
            "Close site and free memory"
        )
        AlertDialog.Builder(this).setTitle("Manga Pro · Ink").setItems(items) { _, index ->
            when (index) {
                0 -> startBatch(true)
                1 -> webView.url?.let {
                    engine.send(ink("bookmark").put("url", it.substringBefore('#').substringBefore('?')))
                    showInk(true, true)
                }
                2 -> webView.reload()
                3 -> openSettingsDialog()
                4 -> captions()
                5 -> visibleInInk()
                6 -> { replaceBrowser(); showInk(true, true) }
            }
        }.show()
    }

    private fun handleIntent(incoming: Intent) {
        when (incoming.action) {
            Intent.ACTION_SEND -> {
                val text = incoming.getStringExtra(Intent.EXTRA_TEXT)?.take(4096)?.trim() ?: return
                val link = text.split(Regex("\\s+")).firstOrNull { it.startsWith("https://") || it.startsWith("http://") }
                if (link != null) loadInput(link)
                else if (text.isNotEmpty()) {
                    showInk(true, true)
                    engine.send(ink("address").put("text", text))
                }
            }
            Intent.ACTION_VIEW -> incoming.dataString?.takeIf { it.startsWith("https://") || it.startsWith("http://") }?.let { loadInput(it) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (loaded) handleIntent(intent)
    }

    private fun loadInput(raw: String) {
        val value = raw.trim()
        if (value.isEmpty() || value.length > 4096) return
        if(centerOpen){centerOpen=false;engine.send(ink("shieldDismiss"))}
        if (!loaded) { queued = value; return }
        val url = when {
            value.startsWith("https://", true) -> "https://" + value.substring(8)
            value.startsWith("http://", true) -> {
                toast("Opening this link securely over HTTPS")
                "https://" + value.substring(7)
            }
            value.contains("://") || value.startsWith("javascript:", true) || value.startsWith("data:", true) -> ""
            !value.any { it.isWhitespace() } && value.substringBefore('/').contains('.') -> "https://$value"
            else -> "https://www.google.com/search?q=" + Uri.encode(value)
        }
        val uri = runCatching { java.net.URI(url) }.getOrNull()
        if (uri?.scheme != "https" || uri.host.isNullOrBlank() || uri.rawUserInfo != null || uri.host.equals(InkEngine.HOST, true)) {
            toast("Use a valid HTTPS address"); return
        }
        navigation.reset()
        ensureBrowser()
        showInk(false)
        urlBar.clearFocus()
        webView.requestFocus()
        getSystemService(android.view.inputmethod.InputMethodManager::class.java)
            ?.hideSoftInputFromWindow(urlBar.windowToken, 0)
        prepareScriptlets(Uri.parse(url))
        webView.loadUrl(url)
    }

    private var pendingExport: Pair<Int, Int>? = null
    private val saveDocument = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val (token, size) = pendingExport ?: return@registerForActivityResult
        val uri = result.data?.data
        scope.launch {
            try {
                if (result.resultCode != RESULT_OK || uri?.scheme != "content") return@launch
                val output = withContext(Dispatchers.IO) { contentResolver.openOutputStream(uri, "wt") }
                    ?: error("No output")
                try {
                    var offset = 0
                    while (offset < size) {
                        val count = minOf(192 * 1024, size - offset)
                        val part = engine.call(ink("exportRead").put("token", token).put("offset", offset).put("size", count))
                        withContext(Dispatchers.IO) {
                            val bytes = Base64.decode(part.getString("data"), Base64.NO_WRAP)
                            check(bytes.size == count)
                            output.write(bytes)
                        }
                        offset += count
                    }
                } finally { withContext(NonCancellable + Dispatchers.IO) { output.close() } }
                toast("Export saved")
            } catch (_: Exception) {
                toast("Export interrupted. The saved file may be incomplete.")
            } finally {
                pendingExport = null
                if (!isDestroyed) engine.send(ink("exportDone").put("token", token))
            }
        }
    }

    private fun export(data: JSONObject) {
        val name = data.optString("name")
        val token = data.optInt("token")
        val size = data.optInt("size")
        val mime = when (name.substringAfterLast('.')) {
            "cbz", "zip" -> "application/zip"
            "pdf" -> "application/pdf"
            "vtt", "srt" -> "text/plain"
            else -> ""
        }
        try {
            require(
                mime.isNotEmpty() && pendingExport == null && engine.view.isShown &&
                    name.matches(Regex("[A-Za-z0-9_ .-]{1,96}")) && size in 1..134217728
            )
            pendingExport = token to size
            saveDocument.launch(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                type = mime
                addCategory(Intent.CATEGORY_OPENABLE)
                putExtra(Intent.EXTRA_TITLE, name)
            })
        } catch (_: Exception) {
            if (pendingExport?.first == token) pendingExport = null
            engine.send(ink("exportDone").put("token", token))
            toast("Could not start export")
        }
    }

    private var chooser: ValueCallback<Array<Uri>>? = null
    private val picker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val value = if (result.resultCode == RESULT_OK) result.data else null
        val selected = mutableListOf<Uri>()
        value?.data?.let { selected.add(it) }
        value?.clipData?.let { clip ->
            for (i in 0 until minOf(clip.itemCount, 101)) clip.getItemAt(i).uri?.let { selected.add(it) }
        }
        val files = selected.distinct().filter { it.scheme == "content" && !it.authority.isNullOrBlank() }
        chooser?.onReceiveValue(if (files.size in 1..100) files.toTypedArray() else null)
        chooser = null
    }

    private fun inkChrome() = object : WebChromeClient() {
        override fun onShowFileChooser(v: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
            if (v !== engine.view || !v.isShown || chooser != null) return false
            chooser = callback
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = if (params.acceptTypes.any { it.startsWith("video/") }) "video/*" else "*/*"
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
            }
            try { picker.launch(pick) } catch (_: Exception) {
                chooser = null
                callback.onReceiveValue(null)
                toast("No file picker available")
            }
            return true
        }
    }

    private val suffixes by lazy { FilterIndex(assets.open("shield/suffixes.txt").use { it.readBytes() }) }
    private val navigation = NavigationPolicy { it in suffixes }
    private var redirectPrompt: AlertDialog? = null
    private fun confirmRedirect(uri: Uri) {
        if (redirectPrompt?.isShowing == true || isFinishing || !webView.isShown) return
        val id = epoch
        redirectPrompt = AlertDialog.Builder(this).setTitle("Fortress held a redirect")
            .setMessage("Stay on this page or continue to " + uri.host + "?")
            .setNegativeButton("Stay here", null)
            .setPositiveButton("Continue once") { _, _ -> if (epoch == id) loadInput(uri.toString()) }
            .show()
    }

    private var releaseJob: Job? = null
    private var centerOpen = false
    private var checkStarted = false
    private var packNonce: String? = null
    private var diagnostics = ""
    private val reportWriter = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val text=diagnostics
        diagnostics=""
        if(uri!=null && text.isNotEmpty()) scope.launch {
            val saved=withContext(Dispatchers.IO){
                runCatching { checkNotNull(contentResolver.openOutputStream(uri)).use { it.write(text.toByteArray()) } }.isSuccess
            }
            toast(if(saved) "Diagnostics saved" else "Could not save report")
        }
    }

    private fun releaseLater(){
        releaseJob?.cancel()
        if(currentHost==null || !engine.view.isShown || shield.config.memory!="eco" || centerOpen)return
        releaseJob=scope.launch {
            delay(60000)
            if(engine.view.isShown && !centerOpen && batch?.isActive!=true){
                replaceBrowser()
                engine.send(ink("home"))
            }
        }
    }

    private suspend fun showDashboard(message:String=""){
        centerOpen=true
        releaseJob?.cancel()
        val cfg=shield.config
        val data=cfg.data
        val counters=if(currentHost==null) null else runCatching {
            JSONArray(js("(()=>{const s=window.__inkFortress?.stats;return [window.__inkOverlayCount||0,(window.__inkBlockedPopups||0)+(s?.popups||0),s?.recovered||0]})()"))
        }.getOrNull()
        val stats=JSONObject().put("matches",shield.blocked.get()).put("redirects",navigation.held)
            .put("overlays",counters?.optInt(0)).put("popups",counters?.optInt(1)).put("recovered",counters?.optInt(2))
            .put("reasons",JSONArray().put("Session network blocks include host and path rules"))
        val core=if(cfg.native && ShieldIndex.available()) "Rust + Kotlin" else "Kotlin"
        val info=JSONObject().put("prefs",cfg.prefs).put("pack",cfg.pack).put("previous",data.optJSONObject("previous"))
            .put("canRollback",data.has("previous")).put("history",data.optJSONArray("history"))
            .put("host",currentHost.orEmpty()).put("mode",modeName()).put("native",core)
            .put("temporary",shield.temporary!=null).put("version",cfg.pack.optLong("version"))
            .put("message",message).put("stats",stats).put("filters",shield.filterCount())
            .put("memory","App PSS " + android.os.Debug.getPss()/1024 + " MiB, excluding renderer · " + shield.hits.get() + " cache hits")
        engine.send(ink("shieldView").put("data",info))
    }

    private fun shieldControl(m:JSONObject){
        scope.launch {
            val op=m.optString("op")
            val cfg=shield.config
            val data=JSONObject(cfg.data.toString())
            try {
                when(op){
                    "close" -> {centerOpen=false;releaseLater();return@launch}
                    "report" -> {
                        diagnostics=m.getString("text").take(8192)
                        reportWriter.launch("shield-diagnostics.json")
                        return@launch
                    }
                    "status" -> {showDashboard();return@launch}
                    "temporary" -> {
                        check(m.optString("host")==currentHost && !cfg.legacy && shield.enabled)
                        shield.temporary=if(m.optBoolean("clear")) null else currentHost
                        showDashboard("Network setting applied until navigation")
                        return@launch
                    }
                    "update","automatic" -> {
                        val feed=cfg.prefs.getString("feed")
                        check(!cfg.legacy && feed.isNotEmpty())
                        val nonce=java.util.UUID.randomUUID().toString()
                        packNonce=nonce
                        prefs.edit().putLong("lastPackCheck",System.currentTimeMillis()).apply()
                        val body=withContext(Dispatchers.IO){ShieldConfig.download(feed)}
                        if(cfg!==shield.config || nonce!=packNonce)return@launch
                        engine.send(ink("shieldVerified").put("nonce",nonce).put("raw",body)
                            .put("prefs",cfg.prefs).put("previous",cfg.pack))
                        return@launch
                    }
                    "invalid" -> {if(packNonce==m.optString("nonce")) packNonce=null;return@launch}
                    "save" -> {
                        val next=m.getJSONObject("prefs")
                        if(next.optString("pin")!=cfg.prefs.optString("pin")){
                            data.remove("previous")
                            data.put("pack",m.getJSONObject("pack"))
                        }
                        data.put("prefs",next)
                    }
                    "rollback","verified" -> {
                        if(op=="verified")check(packNonce==m.optString("nonce"))
                        val next=if(op=="rollback")data.getJSONObject("previous") else m.getJSONObject("pack")
                        data.put("previous",cfg.pack).put("pack",next)
                        val history=data.optJSONArray("history") ?: JSONArray()
                        history.put(JSONObject().put("op",op).put("at",System.currentTimeMillis()).put("version",next.optLong("version")))
                        if(history.length()>10)history.remove(0)
                        data.put("history",history)
                    }
                    else -> return@launch
                }
                packNonce=null
                data.put("hosts",m.getJSONArray("hosts")).put("allow",m.getJSONArray("allow"))
                val next=ShieldConfig(data)
                check(data.toString().length<1500000)
                prefs.edit().putString("shield31Backup",cfg.data.toString()).putString("shield31",data.toString()).apply()
                shield.config=next
                shield.trim()
                shield.temporary=null
                syncDocumentStartShield()
                if(op=="save"){
                    if(currentHost!=null)webView.reload()
                    if(next.memory!=cfg.memory || next.legacy!=cfg.legacy)bootInk()
                }
                if(centerOpen)showDashboard("Settings applied")
            } catch(_: Exception){
                if(centerOpen)engine.send(ink("shieldError").put("message","Update or setting unavailable. Check your source and try again."))
            }
        }
    }

    private fun chooseShield() {
        val host = currentHost
        val id = epoch
        scope.launch {
            val numbers = if(browser==null)null else runCatching {
                JSONArray(js("(()=>{const s=window.__inkFortress?.stats;return [window.__inkOverlayCount||0,(window.__inkBlockedPopups||0)+(s?.popups||0),s?.redirects||0,s?.recovered||0]})()"))
            }.getOrNull()
            if (id != epoch || isFinishing) return@launch
            val text = fun(index: Int): Int = numbers?.optInt(index)?.coerceIn(0, 1000000) ?: 0
            val box = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                val dp = resources.displayMetrics.density
                setPadding((24 * dp).toInt(), (12 * dp).toInt(), (24 * dp).toInt(), 0)
            }
            box.addView(TextView(this@MainActivity).apply {
                this.text = "This session · " + shield.blocked.get() + " requests blocked · " +
                    navigation.held + " redirects held · " + navigation.popups + " windows intercepted\n" +
                    "Current page · " + text(0) + " overlays · " + text(1) + " popups · " + text(2) +
                    " redirects · " + text(3) + " recoveries"
            })
            val choices = RadioGroup(this@MainActivity)
            listOf("Off", "Standard", "Pro", "Fortress · strict links + Brave filters").forEachIndexed { i, title ->
                choices.addView(RadioButton(this@MainActivity).apply { this.id = 100 + i; this.text = title })
            }
            choices.check(when { !shield.enabled -> 100; shield.fortress -> 103; shield.proMode -> 102; else -> 101 })
            box.addView(choices)
            val compatible = CheckBox(this@MainActivity).apply {
                this.text = "Use Pro instead of Fortress on " + host.orEmpty()
                isChecked = shield.compatible
                visibility = if (host == null) View.GONE else View.VISIBLE
            }
            box.addView(compatible)
            AlertDialog.Builder(this@MainActivity).setTitle(if(shield.config.legacy)"Shield 3.0" else "Shield 3.1")
                .setNeutralButton("Dashboard") { _, _ -> showInk(true,true);shieldControl(JSONObject().put("op","status")) }
                .setView(ScrollView(this@MainActivity).apply { addView(box) })
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Apply") { _, _ ->
                    val mode = choices.checkedRadioButtonId - 100
                    shield.enabled = mode > 0
                    shield.proMode = mode >= 2
                    shield.fortress = mode == 3
                    val editor = prefs.edit().putBoolean("enabled", shield.enabled).putBoolean("pro", shield.proMode)
                        .putBoolean("fortress", shield.fortress)
                    if (host != null) editor.putBoolean("compatible:$host", compatible.isChecked)
                    editor.apply()
                    shield.compatible = currentHost?.let { prefs.getBoolean("compatible:$it", false) } == true
                    syncDocumentStartShield()
                    shieldBtn.text = modeName()
                    engine.send(ink("mode").put("mode", modeName()))
                    if (currentHost != null) webView.reload()
                }.show()
        }
    }

    private fun openSettingsDialog() {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(40, 24, 40, 12) }
        val keyInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            importantForAutofill = android.view.View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            isSaveEnabled = false
            hint = "New keys, one per line. Blank keeps existing keys."
            minLines = 3
            maxLines = 6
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
        box.addView(TextView(this).apply {
            text = if (shield.ready) "Shield · Filters " +
                assets.open("shield/version.txt").bufferedReader().use { it.readText() } else "Filters unavailable"
        })
        AlertDialog.Builder(this)
            .setTitle("Manga Pro Settings")
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton("Save") { _, _ ->
                val newKeys = keyInput.text.toString().trim()
                val erase = clear.isChecked
                if (!erase && newKeys.isNotBlank() && (newKeys.lines().size > 32 ||
                    newKeys.lines().any { !translator.validKey(it.trim()) })
                ) {
                    toast("Enter up to 32 keys, one per line. Settings unchanged.")
                    return@setPositiveButton
                }
                scope.launch {
                    try {
                        withContext(Dispatchers.IO) {
                            if (erase || newKeys.isNotBlank()) vault.save(if (erase) "" else newKeys)
                        }
                        prefs.edit().putString("lang", langInput.text.toString().ifBlank { "English" }).apply()
                        if (host != null && pause.isChecked != (shield.pausedHost == host)) {
                            prefs.edit().putBoolean("paused:$host", pause.isChecked).apply()
                            shield.pausedHost = if (pause.isChecked) host else null
                            syncDocumentStartShield()
                            if (currentHost == host) browser?.reload()
                        }
                        batch?.cancel()
                        captionJob?.cancel()
                        bootInk()
                        toast("Saved")
                    } catch (_: Exception) { toast("Could not store keys securely") }
                }
            }
            .setNegativeButton("Cancel", null)
            .show().window?.addFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE)
    }

    private fun back() {
        if (centerOpen && engine.view.isShown) { engine.view.evaluateJavascript("document.getElementById(\"close31\")?.click()",null);return }
        if (engine.view.isShown) {
            engine.view.evaluateJavascript("window.inkBack?.()") {
                if (it != "true" && !isDestroyed) {
                    finish()
                }
            }
        } else if (webView.canGoBack()) webView.goBack() else showInk(true, true)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if(::shield.isInitialized)shield.trim()
        if (level >= TRIM_MEMORY_BACKGROUND) {
            browser?.clearCache(false)
            spareBitmap?.recycle();spareBitmap=null
        }
    }

    override fun onStop() {
        batch?.cancel()
        captionJob?.cancel()
        super.onStop()
    }

    override fun onDestroy() {
        epoch++
        scope.cancel()
        chooser?.onReceiveValue(null)
        chooser = null
        removeEarlyScripts()
        engine.destroy()
        spareBitmap?.recycle()
        browser?.destroy()
        super.onDestroy()
    }
}