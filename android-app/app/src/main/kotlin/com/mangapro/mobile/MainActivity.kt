package com.mangapro.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.view.View
import androidx.activity.result.contract.ActivityResultContracts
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
    private lateinit var layout: LinearLayout
    private lateinit var bar: LinearLayout
    private lateinit var engine: InkEngine
    private var loaded = false
    private var queued: String? = null
    private var keyCount = 0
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
        shield.fortress = shield.proMode && prefs.getBoolean("fortress",false)


        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars() or
                androidx.core.view.WindowInsetsCompat.Type.displayCutout() or androidx.core.view.WindowInsetsCompat.Type.ime())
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
            setOnClickListener { batch?.cancel(); showInk(true,true) }
        }
        for (button in listOf(homeBtn, shieldBtn, translateBtn, settingsBtn)) {
            button.isAllCaps = false
            button.setTextColor(android.graphics.Color.rgb(199,77,47))
            button.setBackgroundResource(android.R.drawable.list_selector_background)
            button.minWidth = (48 * resources.displayMetrics.density).toInt()
            button.minimumWidth = button.minWidth
            button.setPadding(12, 0, 12, 0)
        }
        bar.addView(homeBtn); bar.addView(urlBar); bar.addView(shieldBtn); bar.addView(translateBtn); bar.addView(settingsBtn)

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
                    if (u.scheme!="https" || u.userInfo!=null || u.host.isNullOrBlank() || u.host.equals(InkEngine.HOST,true)) return true
                    if (request.isForMainFrame && request.method=="GET" && shield.strict(currentHost) &&
                        navigation.hold(currentHost,u.host.orEmpty().lowercase(),u.path.orEmpty(),request.hasGesture(),request.isRedirect,android.os.SystemClock.elapsedRealtime())) {
                        confirmRedirect(u)
                        return true
                    }
                    return false
                }
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    val u = request?.url?.toString() ?: return null
                    if (request.url.host.equals(InkEngine.HOST,true)) return WebResourceResponse("text/plain","UTF-8",null)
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
                    currentHost = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
                    shield.compatible = currentHost?.let { prefs.getBoolean("compatible:$it",false) } == true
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
        engine = InkEngine(this, inkChrome(), ::onInkRequest)
        root.addView(engine.view)
        layout = root
        setContentView(root)
        updateAppearance(false)
        onBackPressedDispatcher.addCallback(this,object: androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = back()
        })
        showInk(true)
        urlBar.isEnabled = false
        scope.launch {
            val loaded = withContext(Dispatchers.IO) { runCatching { shield.loadDomains() }.isSuccess }
            if (!loaded) toast("Filters unavailable. Browsing without protection.")
            urlBar.isEnabled = true
            shieldBtn.text = modeName()
            this@MainActivity.loaded = true
            engine.send(ink("mode").put("mode",modeName()))
            queued?.let { loadInput(it); queued = null } ?: handleIntent(intent)
        }
    }

    private fun injectShield() {
        val host = currentHost ?: return
        if (!shield.active(host)) return
        val id = epoch
        filtering = scope.launch {
            val scripts = withContext(Dispatchers.Default) {
                listOf(shield.defuseJs, shield.pageJs, if (shield.strict(host)) shield.fortressJs else "",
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
        return crop(webView,rect)
    }

    private suspend fun crop(target: WebView, rect: JSONArray): String {
        require(target.isShown && !isFinishing && !isDestroyed)
        require(rect.length() == 4)
        val (l,t,r,b) = (0..3).map { rect.getDouble(it).also { v -> require(v in 0.0..1.0) } }
        val width = (r-l)*target.width
        val height = (b-t)*target.height
        require(width > 1 && height > 1)
        val scale = minOf(1.0, 1100/width, 2500/height)
        val bitmap = Bitmap.createBitmap((width*scale).toInt(), (height*scale).toInt(), Bitmap.Config.ARGB_8888)
        try {
            val canvas = Canvas(bitmap)
            canvas.scale(scale.toFloat(),scale.toFloat())
            canvas.translate(-target.scrollX-(l*target.width).toFloat(),-target.scrollY-(t*target.height).toFloat())
            target.draw(canvas)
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

    private fun confirmFull() {
        val id = epoch
        val page = webView.url
        AlertDialog.Builder(this).setTitle("Translate full chapter?")
            .setMessage("Scroll through this page and send detected panels to Gemini. API charges apply. Stay here until it finishes. Restricted images require separate crop permission. Tap Tr to stop.")
            .setPositiveButton("Translate") { _, _ ->
                webView.postDelayed({ if (!isDestroyed && page == webView.url && epoch == id && webView.isShown) startBatch(full=true) },200)
            }.setNegativeButton("Cancel",null).show()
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
                var count = if (full) 0 else js("window.__mpReader?.begin($chapter)").toIntOrNull()?.coerceIn(0,if (chapter) 100 else 12) ?: 0
                if (full && js("window.__mpReader?.fullBegin()") != "true") { toast("Reader still loading"); return@launch }
                if (!full && count == 0) { toast(if (chapter) "Scroll to load the chapter first" else "No untranslated panels in view"); return@launch }
                val source = chapterId(url)
                var imageBytes = 0
                if (chapter) engine.send(ink("newChapter").put("url",source))
                var success = 0
                var failure = ""
                toast(if (full) "Translating chapter. Tap Tr to stop." else if (chapter) "Importing up to $count sections. Tap Tr to stop." else "Translating $count sections. Tap Tr to stop.")
                val manager = getSystemService(android.app.ActivityManager::class.java)
                val memory = android.app.ActivityManager.MemoryInfo()
                manager?.getMemoryInfo(memory)
                val parallelism = if (!chapter && keyCount > 1 && manager != null && !manager.isLowRamDevice &&
                    !memory.lowMemory && memory.availMem > 700L * 1024 * 1024 && manager.memoryClass >= 256) 2 else 1
                var next = 0
                var halt = false
                var total = 0
                var steps = 0
                do {
                    if (full) {
                        if (id != epoch || webView.url != url || !webView.isShown) break
                        if (++steps>2500 || total>=500) { failure="Reader safety limit reached"; break }
                        delay(185)
                        count = js("window.__mpReader?.fullNext()").toIntOrNull() ?: -2
                        if (count !in 0..12) {
                            if (count != -1) failure="Some images did not load"
                            break
                        }
                        if (count==0) continue
                        count=minOf(count,500-total)
                        next=0
                        urlBar.setText("Chapter · $success done · Tr to stop")
                    }
                    total+=count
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
                                    } else JSONArray("[$raw]").getString(0)
                                    if (id != epoch || webView.url != url) break
                                    if (!withContext(Dispatchers.Default) { validJpeg(jpeg) }) continue
                                    if (id != epoch || webView.url != url) break
                                    if (chapter) {
                                        imageBytes += jpeg.length
                                        if (imageBytes > 64 * 1024 * 1024) { failure = "48 MiB limit reached"; break }
                                        val added = engine.call(ink("addPage").put("image",jpeg))
                                        if (added.optString("action") == "added") success++
                                        continue
                                    }
                                    val obj = engine.call(ink("panel").put("image",jpeg).put("url",source)
                                        .put("language",lang).put("series",currentHost))
                                    if (id != epoch || webView.url != url) break
                                    if (obj.optString("error").isNotBlank()) {
                                        failure = obj.optString("error").take(160)
                                        if (failure.contains("429") || failure.contains("403")) { halt = true; break }
                                        continue
                                    }
                                    if (translator.validated(obj.toString()) == null) { failure = "Invalid panel response"; continue }
                                    if (obj.optBoolean("partial")) failure = "Some slices need another pass"
                                    val rows = obj.getJSONArray("translations")
                                    if (js("window.__mpReader?.render($index,$rows)") == "true") success++
                                } catch (e: CancellationException) { throw e }
                                catch (_: Exception) { failure = "Panel unavailable" }
                            }
                        }
                    }
                }
                } while (full && !halt)
                if (epoch == id && webView.url == url) {
                    if (chapter && success > 0) {
                        showInk(true)
                        engine.send(ink("showTools").put("message","$success/$count sections imported. $failure"))
                    } else if (chapter) toast("Restricted images. Use Open visible area in Ink.")
                    else toast(if (total == 0) "No new readable panels. $failure" else "Translated $success/$total sections. $failure")
                }
            } catch (e: CancellationException) {
                if (!chapter) engine.send(ink("cancel"))
                throw e
            }
            catch (_: Exception) { toast("Translation unavailable. Check the reader and key settings.") }
            finally { if (epoch == id) { if (full) urlBar.setText(webView.url); webView.evaluateJavascript("window.__mpReader?.finish()", null) } }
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


    private fun ink(action: String) = JSONObject().put("action",action)

    private fun bootInk() {
        scope.launch {
            val keys = withContext(Dispatchers.IO) {
                runCatching { vault.read() }.getOrDefault("").lines().map { it.trim() }
                    .filter { it.matches(Regex("[A-Za-z0-9_.-]{12,200}")) }.distinct().take(32)
            }
            keyCount = keys.size
            engine.send(ink("boot").put("keys",JSONArray(keys)).put("language",language()).put("mode",modeName()))
        }
    }

    private fun language() = prefs.getString("lang","English").orEmpty().take(60)

    private fun showInk(show: Boolean, home: Boolean = false) {
        if (show) {
            if (home) batch?.cancel()
            captionJob?.cancel()
            webView.onPause()
            if (home) engine.send(ink("home").put("mode",modeName()).put("host",currentHost.orEmpty()))
        } else {
            if (engine.view.isShown) engine.send(ink("home"))
            webView.onResume()
        }
        engine.view.visibility = if (show) View.VISIBLE else View.GONE
        webView.visibility = if (show) View.GONE else View.VISIBLE
        bar.visibility = webView.visibility
    }

    private fun updateAppearance(dark: Boolean) {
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
            "region" -> scope.launch {
                val answer = ink("regionResult").put("id",data.optInt("id"))
                try {
                    val jpeg = crop(engine.view,data.getJSONArray("rect"))
                    answer.put("image",jpeg)
                } catch (_: Exception) { answer.put("error","Select a visible area in Ink") }
                engine.send(answer)
            }
            "export" -> export(data)
            "resumeSite" -> if (currentHost != null) showInk(false)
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
            .setNegativeButton("Cancel",null)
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
                            val request = ink("track").put("language",target).put("lines",rows)
                            val reply = engine.call(request)
                            if (epoch != id || webView.url != page) break
                            val cues = reply.optJSONArray("cues")
                            if (cues == null || cues.length() == 0) { toast("Subtitle translation unavailable. Check the language and keys."); break }
                            if (js("window.__mpReader?.putLines($cues)") != "true") break
                            translated += cues.length()
                        }
                    } catch (e: CancellationException) { throw e }
                    catch (_: Exception) { toast("Could not read this caption track") }
                    finally {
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
            .setNegativeButton("Cancel",null)
            .setPositiveButton("Open") { _, _ ->
                webView.postDelayed({
                    if (epoch == id && webView.isShown && !isDestroyed) batch = scope.launch {
                        try {
                            val image = crop(webView,JSONArray("[0,0,1,1]"))
                            if (epoch != id || !webView.isShown) return@launch
                            engine.send(ink("newChapter").put("url",chapterId(page)+"#"+webView.scrollY))
                            val added = engine.call(ink("addPage").put("image",image))
                            if (added.optString("action") != "added") error("No image")
                            showInk(true)
                            engine.send(ink("showTools").put("message","Visible area · Open v18 Tools to translate."))
                        } catch (_: Exception) { if (id == epoch) toast("Visible area unavailable") }
                    }
                },200)
            }.show()
    }

    private fun chapterId(url: String): String {
        // Keep chapter query IDs distinct without saving signed URLs in checkpoints.
        val hash = java.security.MessageDigest.getInstance("SHA-256").digest(url.toByteArray())
        return "https://" + InkEngine.HOST + "/chapters/" + Base64.encodeToString(hash,Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun menu() {
        val items = arrayOf("Read loaded chapter in Ink", "Save this site", "Reload page", "Settings",
            if (captionJob?.isActive == true) "Stop video captions" else "Translate video captions",
            "Open visible area in Ink")
        AlertDialog.Builder(this).setTitle("Manga Pro · Ink").setItems(items) { _, index ->
            when (index) {
                0 -> startBatch(true)
                1 -> webView.url?.let {
                    engine.send(ink("bookmark").put("url", it.substringBefore('#').substringBefore('?')))
                    showInk(true,true)
                }
                2 -> webView.reload()
                3 -> openSettingsDialog()
                4 -> captions()
                5 -> visibleInInk()
            }
        }.show()
    }

    private fun handleIntent(incoming: Intent) {
        when (incoming.action) {
            Intent.ACTION_SEND -> {
                val text = incoming.getStringExtra(Intent.EXTRA_TEXT)?.take(4096)?.trim() ?: return
                val link = text.split(Regex("\\s+")).firstOrNull { it.startsWith("https://") }
                if (link != null) loadInput(link)
                else if (text.isNotEmpty()) {
                    showInk(true,true)
                    engine.send(ink("address").put("text",text))
                }
            }
            Intent.ACTION_VIEW -> incoming.dataString?.takeIf { it.startsWith("https://") }?.let { loadInput(it) }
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
        if (!loaded) { queued = value; return }
        val url = when {
            value.startsWith("https://",true) -> "https://" + value.substring(8)
            value.contains("://") || value.startsWith("javascript:",true) || value.startsWith("data:",true) -> ""
            !value.any { it.isWhitespace() } && value.substringBefore('/').contains('.') -> "https://$value"
            else -> "https://www.google.com/search?q=" + Uri.encode(value)
        }
        val uri = runCatching { java.net.URI(url) }.getOrNull()
        if (uri?.scheme!="https" || uri.host.isNullOrBlank() || uri.rawUserInfo!=null || uri.host.equals(InkEngine.HOST,true)) {
            toast("Use a valid HTTPS address"); return
        }
        showInk(false)
        urlBar.clearFocus()
        webView.requestFocus()
        getSystemService(android.view.inputmethod.InputMethodManager::class.java)
            ?.hideSoftInputFromWindow(urlBar.windowToken, 0)
        webView.loadUrl(url)
    }


    private var pendingExport: Pair<Int,Int>? = null
    private val saveDocument = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val (token,size) = pendingExport ?: return@registerForActivityResult
        val uri = result.data?.data
        scope.launch {
            try {
                if (result.resultCode != RESULT_OK || uri?.scheme != "content") return@launch
                val output = withContext(Dispatchers.IO) { contentResolver.openOutputStream(uri,"wt") }
                    ?: error("No output")
                try {
                    var offset = 0
                    while (offset < size) {
                        val count = minOf(192 * 1024, size - offset)
                        val part = engine.call(ink("exportRead").put("token",token).put("offset",offset).put("size",count))
                        withContext(Dispatchers.IO) {
                            val bytes = Base64.decode(part.getString("data"),Base64.NO_WRAP)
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
                if (!isDestroyed) engine.send(ink("exportDone").put("token",token))
            }
        }
    }

    private fun export(data: JSONObject) {
        val name = data.optString("name")
        val token = data.optInt("token")
        val size = data.optInt("size")
        val mime = when (name.substringAfterLast('.')) {
            "cbz","zip" -> "application/zip"
            "pdf" -> "application/pdf"
            "vtt","srt" -> "text/plain"
            else -> ""
        }
        try {
            require(mime.isNotEmpty() && pendingExport == null && engine.view.isShown &&
                name.matches(Regex("[A-Za-z0-9_ .-]{1,96}")) && size in 1..134217728)
            pendingExport = token to size
            saveDocument.launch(Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                type = mime
                addCategory(Intent.CATEGORY_OPENABLE)
                putExtra(Intent.EXTRA_TITLE,name)
            })
        } catch (_: Exception) {
            if (pendingExport?.first == token) pendingExport = null
            engine.send(ink("exportDone").put("token",token))
            toast("Could not start export")
        }
    }

    private var chooser: ValueCallback<Array<Uri>>? = null
    private val picker = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val value = if (result.resultCode == RESULT_OK) result.data else null
        val selected = mutableListOf<Uri>()
        value?.data?.let { selected.add(it) }
        value?.clipData?.let { clip ->
            for (i in 0 until minOf(clip.itemCount,101)) clip.getItemAt(i).uri?.let { selected.add(it) }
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


    private val navigation = NavigationPolicy()
    private var redirectPrompt: AlertDialog? = null
    private fun confirmRedirect(uri: Uri) {
        if (redirectPrompt?.isShowing == true || isFinishing || !webView.isShown) return
        val id = epoch
        redirectPrompt = AlertDialog.Builder(this).setTitle("Fortress held a redirect")
            .setMessage("Stay on this page or continue to " + uri.host + "?")
            .setNegativeButton("Stay here",null)
            .setPositiveButton("Continue once") { _,_ -> if(epoch == id) loadInput(uri.toString()) }
            .show()
    }

    private fun chooseShield() {
        val host = currentHost
        val id = epoch
        scope.launch {
            val numbers = runCatching {
                JSONArray(js("(()=>{const s=window.__inkFortress?.stats;return [window.__inkOverlayCount||0,(window.__inkBlockedPopups||0)+(s?.popups||0),s?.redirects||0,s?.recovered||0]})()"))
            }.getOrNull()
            if (id != epoch || isFinishing) return@launch
            val text = fun(index:Int):Int = numbers?.optInt(index)?.coerceIn(0,1000000) ?: 0
            val box = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                val dp = resources.displayMetrics.density
                setPadding((24*dp).toInt(),(12*dp).toInt(),(24*dp).toInt(),0)
            }
            box.addView(TextView(this@MainActivity).apply {
                this.text = "This session · " + shield.blocked.get() + " requests blocked · " +
                    navigation.held + " redirects held · " + navigation.popups + " windows intercepted\n" +
                    "Current page · " + text(0) + " overlays · " + text(1) + " popups · " + text(2) +
                    " redirects · " + text(3) + " recoveries"
            })
            val choices = RadioGroup(this@MainActivity)
            listOf("Off","Standard","Pro","Fortress · strict links + Brave filters").forEachIndexed { i,title ->
                choices.addView(RadioButton(this@MainActivity).apply { this.id=100+i; this.text=title })
            }
            choices.check(when { !shield.enabled->100;shield.fortress->103;shield.proMode->102;else->101 })
            box.addView(choices)
            val compatible = CheckBox(this@MainActivity).apply {
                this.text = "Use Pro instead of Fortress on " + host.orEmpty()
                isChecked = shield.compatible
                visibility = if (host==null) View.GONE else View.VISIBLE
            }
            box.addView(compatible)
            AlertDialog.Builder(this@MainActivity).setTitle("Shield 3.0")
                .setView(ScrollView(this@MainActivity).apply { addView(box) })
                .setNegativeButton("Cancel",null)
                .setPositiveButton("Apply") { _,_ ->
                    val mode = choices.checkedRadioButtonId-100
                    shield.enabled = mode>0
                    shield.proMode = mode>=2
                    shield.fortress = mode==3
                    val editor = prefs.edit().putBoolean("enabled",shield.enabled).putBoolean("pro",shield.proMode)
                        .putBoolean("fortress",shield.fortress)
                    if (host!=null) editor.putBoolean("compatible:$host",compatible.isChecked)
                    editor.apply()
                    shield.compatible = currentHost?.let { prefs.getBoolean("compatible:$it",false) } == true
                    shieldBtn.text=modeName()
                    engine.send(ink("mode").put("mode",modeName()))
                    if (currentHost!=null) webView.reload()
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
        box.addView(TextView(this).apply { text = if (shield.ready) "Shield 3.0 · Filters " +
            assets.open("shield/version.txt").bufferedReader().use { it.readText() } else "Filters unavailable" })
        AlertDialog.Builder(this)
            .setTitle("Manga Pro Settings")
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton("Save") { _, _ ->
                val newKeys = keyInput.text.toString().trim()
                val erase = clear.isChecked
                if (!erase && newKeys.isNotBlank() && (newKeys.lines().size > 32 ||
                    newKeys.lines().any { !it.trim().matches(Regex("[A-Za-z0-9_.-]{12,200}")) })) {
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
                            if (currentHost == host) webView.reload()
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
        if (engine.view.isShown) {
            engine.view.evaluateJavascript("window.inkBack?.()") {
                if (it != "true" && !isDestroyed) {
                    finish()
                }
            }
        } else if (webView.canGoBack()) webView.goBack() else showInk(true,true)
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
        engine.destroy()
        webView.destroy()
        super.onDestroy()
    }
}
