package com.mangapro.mobile

import com.mangapro.mobile.ReaderChrome.Glyph
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.SystemClock
import android.text.InputType
import android.util.Base64
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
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
    // Only the main thread creates or destroys Android WebViews. A second
    // activity or a pending popup can share Chromium's renderer.
    private companion object {
        var activityCount = 0
        var popupViews = 0
    }
    private var lastRenderer: androidx.webkit.WebViewRenderProcess? = null
    private val groups = mutableListOf<TabGroup>()
    private var activeGroup: TabGroup? = null
    private var activeTab: TabSession? = null

    private val browser: WebView? get() = activeTab?.webView
    private val webView: WebView get() = checkNotNull(browser)
    private val currentHost: String? get() = activeTab?.host
    private val lastPage: String? get() = activeTab?.url?.takeIf { it.isNotEmpty() }

    private lateinit var urlBar: EditText
    private lateinit var shieldBtn: Button
    private lateinit var shield: AdBlockEngine
    private lateinit var layout: LinearLayout
    private lateinit var addressFrame: LinearLayout
    private lateinit var translateBtn: Button
    private lateinit var settingsBtn: Button
    private lateinit var homeBtn: Button
    private lateinit var loading: ProgressBar
    private var showingProgress=false
    private lateinit var bar: LinearLayout
    private lateinit var contentFrame: FrameLayout
    private lateinit var emptyTabHint: TextView
    private lateinit var bottomStrip: BottomTabStrip
    private lateinit var engine: InkEngine
    private var inkRetired = false
    private val inkShown get() = ::engine.isInitialized && !inkRetired && engine.view.isShown
    private var pendingInk: (() -> Unit)? = null
    private var pressureUntil = 0L
    private fun ensureInk() {
        if (::engine.isInitialized && !inkRetired) return
        inkRetired = false
        engine = InkEngine(this, inkChrome(), ::onInkRequest)
        engine.view.visibility = View.GONE
        layout.addView(engine.view)
    }

    private fun deferInk(action: () -> Unit): Boolean {
        ensureInk()
        if (engine.ready) return false
        val id = epoch
        pendingInk = { if (id == epoch && !isDestroyed) action() }
        return true
    }


    private var darkReader = false
    private var loaded = false
    private var queued: String? = null
    private var keyCount = 0
    private val translator = GeminiTranslator()
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val prefs by lazy { getSharedPreferences("mp_prefs", Context.MODE_PRIVATE) }
    private val vault by lazy { KeyVault(prefs) }
    private val readerOverlayJs by lazy {
        assets.open("shield/reader-overlay.js").bufferedReader().use { it.readText() }
    }
    private val suffixes by lazy { FilterIndex(assets.open("shield/suffixes.txt").use { it.readBytes() }) }

    private var batch: Job? = null
    @Volatile private var epoch = 0
    private var filtering: Job? = null
    private val captureLock = Mutex()
    private var spareBitmap: Bitmap? = null
    private var captionJob: Job? = null
    private var redirectPrompt: AlertDialog? = null
    private var releaseJob: Job? = null
    private var centerOpen = false
    private var checkStarted = false
    private var packNonce: String? = null
    private var diagnostics = ""
    private var pendingExport: Pair<Int, Int>? = null
    private var chooser: ValueCallback<Array<Uri>>? = null

    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    private fun allTabs(): List<TabSession> = groups.flatMap { it.tabs }

    private fun maxLiveWebViews(): Int {
        val am = getSystemService(ActivityManager::class.java)
        val info = ActivityManager.MemoryInfo()
        am?.getMemoryInfo(info)
        return TabPoolPolicy.maxLiveWebViews(
            profile = shield.config.memory,
            isLowRamDevice = am?.isLowRamDevice == true,
            lowMemory = info.lowMemory,
            availMemBytes = if (am != null) info.availMem else Long.MAX_VALUE
        )
    }

    private fun isHostPaused(host: String?): Boolean {
        if (host.isNullOrBlank()) return false
        return prefs.all.any { (k, v) ->
            k.startsWith("paused:") && v == true && shield.hostMatches(host, k.removePrefix("paused:"))
        }
    }

    private fun isHostCompatible(host: String?): Boolean {
        if (host.isNullOrBlank()) return false
        return prefs.all.any { (k, v) ->
            k.startsWith("compatible:") && v == true && shield.hostMatches(host, k.removePrefix("compatible:"))
        }
    }

    private fun refreshTabShieldFlags(tab: TabSession) {
        tab.paused = isHostPaused(tab.host)
        tab.compatible = isHostCompatible(tab.host)
        if (tab === activeTab) {
            shield.pausedHost = tab.host?.takeIf { tab.paused }
            shield.compatible = tab.compatible
            shield.temporary = tab.tempAllowHost
        }
    }

    private fun ensureDefaultGroup(): TabGroup {
        activeGroup?.let { return it }
        groups.firstOrNull()?.let { activeGroup = it; return it }
        val created = TabGroup(name = "Reading", color = TabPoolPolicy.GROUP_COLORS[0])
        groups.add(created)
        activeGroup = created
        return created
    }

    private fun createTab(group: TabGroup = ensureDefaultGroup()): TabSession {
        if (allTabs().size >= TabPoolPolicy.MAX_TABS) {
            val victim = allTabs()
                .filter { it !== activeTab }
                .minByOrNull { it.lastUsedAt }
            if (victim != null) {
                closeTab(victim, autoNavigate = false)
                toast("Tab limit (${TabPoolPolicy.MAX_TABS}) reached; closed oldest tab")
            }
        }
        if (group !in groups) groups.add(group)
        val tab = TabSession(
            groupId = group.id,
            navigation = NavigationPolicy { it in suffixes }
        )
        group.tabs.add(tab)
        return tab
    }

    private fun saveTabSnapshot(tab: TabSession) {
        val wv = tab.webView ?: return
        tab.scrollY = wv.scrollY
        wv.url?.takeIf { it.startsWith("https://") }?.let { tab.url = it }
        wv.title?.takeIf { it.isNotBlank() }?.let { tab.title = it.take(48) }
        val bundle = Bundle()
        tab.savedState = runCatching {
            if (wv.saveState(bundle) == null) return@runCatching null
            val parcel = android.os.Parcel.obtain()
            try {
                parcel.writeBundle(bundle)
                bundle.takeIf { parcel.dataSize() <= 256 * 1024 }
            } finally { parcel.recycle() }
        }.getOrNull()
    }

    private fun removeTabScripts(tab: TabSession) {
        runCatching { tab.earlyHandler?.remove() }
        tab.earlyHost = null
        tab.earlyHandler = null
        tab.docStartHandlers.forEach { runCatching { it.remove() } }
        tab.docStartHandlers.clear()
    }

    private fun hibernateTab(tab: TabSession, dropSavedState: Boolean = false, dead: Boolean = false) {
        val wv = tab.webView
        if (wv != null) {
            if (!dead) {
                if(dropSavedState) tab.scrollY = wv.scrollY else saveTabSnapshot(tab)
                removeTabScripts(tab)
                wv.onPause()
                wv.stopLoading()
            } else {
                tab.docStartHandlers.clear()
                tab.earlyHandler = null
                tab.earlyHost = null
            }
            tab.webView = null
            contentFrame.removeView(wv)
            wv.destroy()
            tab.captureAllowed = false
        }
        if (dropSavedState) tab.savedState = null
    }

    private fun hibernateBackgroundTabs(dropSavedState: Boolean = false) {
        for (tab in allTabs()) {
            if (tab !== activeTab && tab.isLive) hibernateTab(tab, dropSavedState)
            else if (dropSavedState && tab !== activeTab) tab.savedState = null
        }
        renderTabStrip()
    }

    private fun hibernateAllTabs(dropSavedState: Boolean = false) {
        for (tab in allTabs()) hibernateTab(tab, dropSavedState)
        shield.dropPageData()
        spareBitmap?.recycle()
        spareBitmap = null
        renderTabStrip()
    }

    private fun enforceLiveCap(keepTab: TabSession) {
        val cap = maxLiveWebViews()
        val livePairs = allTabs().filter { it.isLive }.map { it.id to it.lastUsedAt }
        val toEvict = TabPoolPolicy.evictionOrder(livePairs, keepTab.id, cap).toSet()
        if (toEvict.isEmpty()) return
        for (tab in allTabs()) {
            if (tab.id in toEvict) hibernateTab(tab)
        }
    }

    private fun ensureTabWebView(tab: TabSession): WebView {
        tab.webView?.let { return it }
        enforceLiveCap(tab)
        val wv = createBrowserWebView(tab).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            visibility = if (tab === activeTab && !inkShown) View.VISIBLE else View.GONE
        }
        tab.webView = wv
        wv.setOnScrollChangeListener { _, _, y, _, _ -> if (tab.webView === wv) tab.scrollY = y }
        contentFrame.addView(wv)
        syncDocumentStartShieldForTab(tab)
        return wv
    }

    private fun selectTab(tab: TabSession, focusUrlIfBlank: Boolean = false) {
        val prev = activeTab
        if (prev !== tab) {
            epoch++
            batch?.cancel()
            captionJob?.cancel()
            filtering?.cancel()
            if (prev != null) {
                prev.webView?.onPause()
                prev.webView?.visibility = View.GONE
            }
        }

        val grp = groups.firstOrNull { it.id == tab.groupId } ?: ensureDefaultGroup()
        activeGroup = grp
        activeTab = tab
        tab.touch()
        refreshTabShieldFlags(tab)

        // Hide all other live WebViews
        for (other in allTabs()) {
            if (other !== tab) other.webView?.visibility = View.GONE
        }

        if (tab.url.isEmpty()) {
            emptyTabHint.visibility = View.VISIBLE
            showAddress(null)
            loading.progress=0
            if (focusUrlIfBlank) {
                urlBar.requestFocus()
                getSystemService(InputMethodManager::class.java)
                    ?.showSoftInput(urlBar, InputMethodManager.SHOW_IMPLICIT)
            }
        } else {
            emptyTabHint.visibility = View.GONE
            val wasHibernated = tab.webView == null
            val wv = ensureTabWebView(tab)
            wv.visibility = View.VISIBLE
            wv.onResume()
            if (wasHibernated) {
                tab.pendingRestoreScrollY = tab.scrollY
                val state = tab.savedState
                tab.savedState = null
                prepareScriptletsForTab(tab, Uri.parse(tab.url))
                val restored = state != null && runCatching { wv.restoreState(state) != null }.getOrDefault(false)
                if (!restored) {
                    wv.loadUrl(tab.url)
                }
            }
            showAddress(tab.url)
            loading.progress = wv.progress.takeIf { it < 100 } ?: 0
        }

        enforceLiveCap(tab)
        releaseLater()
        refreshShield()
        if (::engine.isInitialized && !inkRetired) engine.send(ink("mode").put("mode", modeName()))
        renderTabStrip()
    }

    private fun releasableRenderer(view:WebView?): androidx.webkit.WebViewRenderProcess? {
        if (view == null || shield.config.legacy || activityCount != 1 || popupViews != 0) return null
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_VIEW_RENDERER_TERMINATE) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.GET_WEB_VIEW_RENDERER)) return null
        return runCatching { WebViewCompat.getWebViewRenderProcess(view) }.getOrNull()
    }

    // A fresh home is safe only after the last tab has gone and both sides
    // of the private port agree that Ink is idle. Never terminate a shared renderer.
    private fun finishReaderSession() {
        if (activeTab != null || allTabs().isNotEmpty()) { lastRenderer=null; return }
        shield.temporary = null
        shield.compatible = false
        shield.pausedHost = null
        emptyTabHint.visibility = View.GONE
        renderTabStrip()
        val id = epoch
        fun current() = !isDestroyed && !isFinishing && activeTab == null && epoch == id
        fun canRelease() = current() && !inkShown && !centerOpen && pendingInk == null &&
            chooser == null && pendingExport == null && packNonce == null &&
            batch?.isCompleted != false && captionJob?.isCompleted != false
        val reader = lastRenderer
        lastRenderer = null
        if (!::engine.isInitialized || inkRetired) {
            // Direct shared URL launch, without a workspace. All site views are gone.
            if(reader != null && canRelease() && activityCount==1 && popupViews==0 &&
                runCatching { reader.terminate() }.getOrDefault(false)) {
                layout.postDelayed({ if(current()) showInk(true,true) },100)
            } else showInk(true,true)
            return
        }
        if (!canRelease() || !engine.ready || releasableRenderer(engine.view)==null) {
            showInk(true,true)
            return
        }
        val target = engine
        var settled = false
        val timeout = Runnable {
            if (!settled && current()) {
                settled = true
                showInk(true,true)
            }
        }
        layout.postDelayed(timeout,250)
        target.view.evaluateJavascript("window.inkIdleHome?.() ?? null") { raw ->
            if (settled || !current()) return@evaluateJavascript
            settled = true
            layout.removeCallbacks(timeout)
            val address = runCatching { JSONArray("[$raw]").get(0) as? String }.getOrNull()
            val renderer = if (target === engine && !inkRetired) releasableRenderer(target.view) else null
            if (address == null || renderer == null || !canRelease() || !target.ready) {
                showInk(true,true)
                return@evaluateJavascript
            }
            layout.removeView(target.view)
            target.destroy()
            inkRetired = true
            // The last app-owned WebView has now been destroyed. A provider
            // can keep the unused renderer warm even after every view closes.
            runCatching { renderer.terminate() }
            // Let WebView finish detaching the last document before creating the home.
            layout.postDelayed({
                if (current() && inkRetired) {
                    showInk(true,true)
                    if(address.isNotEmpty()) {
                        val resume = pendingInk
                        pendingInk = {
                            resume?.invoke()
                            if (current()) engine.send(ink("address").put("text",address))
                        }
                    }
                }
            },100)
        }
    }

    // Final close only. Keep the browser cache warm for future visits.
    private fun releaseReaderMemory() {
        lastRenderer = if (!::engine.isInitialized || inkRetired) releasableRenderer(browser) else null
        releaseJob?.cancel()
        releaseJob = null
        spareBitmap?.recycle()
        spareBitmap = null
        shield.dropPageData()
    }

    private fun closeTab(tab: TabSession, autoNavigate: Boolean = true) {
        if (autoNavigate && allTabs().size == 1) releaseReaderMemory()
        val wasActive = tab === activeTab
        if (wasActive) {
            epoch++
            batch?.cancel()
            captionJob?.cancel()
            filtering?.cancel()
        }
        hibernateTab(tab, dropSavedState = true)
        val grp = groups.firstOrNull { it.id == tab.groupId }
        val idx = grp?.tabs?.indexOf(tab) ?: -1
        grp?.tabs?.remove(tab)
        if (grp != null && grp.tabs.isEmpty()) {
            groups.remove(grp)
            if (activeGroup === grp) activeGroup = groups.firstOrNull()
        }
        if (!autoNavigate) {
            renderTabStrip()
            return
        }
        if (wasActive) {
            activeTab = null
            val nextInGroup = grp?.tabs?.getOrNull(idx.coerceAtMost((grp.tabs.size - 1).coerceAtLeast(0)))
            val fallback = nextInGroup ?: allTabs().maxByOrNull { it.lastUsedAt }
            if (fallback != null) {
                selectTab(fallback)
            } else {
                shield.pausedHost = null
                shield.compatible = false
                shield.temporary = null
                urlBar.setText("")
                finishReaderSession()
            }
        } else {
            renderTabStrip()
        }
    }

    private fun closeGroup(group: TabGroup) {
        if (groups.all { it === group || it.tabs.isEmpty() }) releaseReaderMemory()
        val affectedActive = activeTab?.groupId == group.id
        if (affectedActive) {
            epoch++
            batch?.cancel()
            captionJob?.cancel()
            filtering?.cancel()
            activeTab = null
        }
        for (tab in group.tabs.toList()) hibernateTab(tab, dropSavedState = true)
        group.tabs.clear()
        groups.remove(group)
        if (activeGroup === group) activeGroup = groups.firstOrNull()
        if (affectedActive) {
            val next = allTabs().maxByOrNull { it.lastUsedAt }
            if (next != null) selectTab(next) else finishReaderSession()
        } else {
            renderTabStrip()
        }
    }

    private fun confirmCloseAll() {
        if (allTabs().size <= 1) closeAllTabsAndFreeMemory() else {
            AlertDialog.Builder(this).setTitle("Close all ${allTabs().size} tabs?")
                .setMessage("This closes every group. Unsaved changes on websites will be lost.")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Close all") { _, _ -> closeAllTabsAndFreeMemory() }.show()
        }
    }

    private fun closeAllTabsAndFreeMemory() {
        releaseReaderMemory()
        epoch++
        batch?.cancel()
        captionJob?.cancel()
        filtering?.cancel()
        for (tab in allTabs()) hibernateTab(tab, dropSavedState = true)
        groups.clear()
        activeGroup = null
        activeTab = null
        shield.temporary = null
        shield.pausedHost = null
        shield.compatible = false
        urlBar.setText("")
        finishReaderSession()
    }

    private fun renderTabStrip() {
        if (!::bottomStrip.isInitialized) return
        bottomStrip.render(activeGroup, activeTab, allTabs().size)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activityCount++
        shield = AdBlockEngine(this)
        shield.config = ShieldConfig.read(prefs)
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
        val style = ReaderChrome(this, false)
        bar = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val row = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(style.dp(3),style.dp(4),style.dp(3),style.dp(4))
        }
        bar.addView(row)
        loading = ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            isIndeterminate = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        bar.addView(loading,LinearLayout.LayoutParams(-1,style.dp(2)))
        addressFrame = LinearLayout(this).apply {
            gravity=Gravity.CENTER_VERTICAL
            layoutParams=LinearLayout.LayoutParams(0,style.dp(44),1f)
        }
        urlBar = EditText(this).apply {
            hint = "Search or address"
            textSize = 14f
            setSelectAllOnFocus(true)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setSingleLine(true)
            background = null
            setPadding(style.dp(12),0,style.dp(4),0)
            imeOptions = EditorInfo.IME_ACTION_GO
            layoutParams = LinearLayout.LayoutParams(0,-1,1f)
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) { loadInput(text.toString()); true } else false
            }
        }
        shieldBtn = Button(this).apply {
            text = modeName()
            setSingleLine(true)
            isAllCaps = false
            typeface = android.graphics.Typeface.DEFAULT_BOLD
            textSize = 11f
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            stateListAnimator = null
            setPadding(style.dp(7),0,style.dp(12),0)
            compoundDrawablePadding=style.dp(3)
            layoutParams = LinearLayout.LayoutParams(-2,-1)
            setOnClickListener { chooseShield() }
        }
        addressFrame.addView(urlBar)
        addressFrame.addView(shieldBtn)
        translateBtn = Button(this).apply {
            contentDescription = "Translate full chapter, visible panels or stop"
            setOnClickListener {
                if (batch?.isActive == true) { batch?.cancel(); toast("Translation stopped") }
                else if (browser == null) toast("Open a webpage first")
                else ReaderChrome(this@MainActivity,darkReader).sheet("Translate","INK   /   V18",listOf(
                    "Translate full chapter" to Glyph.TRANSLATE,
                    "Translate visible panels" to Glyph.AREA,
                    "Import loaded pages into Ink" to Glyph.PAGES
                )) { choice ->
                    when(choice) {
                        0 -> confirmFull()
                        1 -> startBatch()
                        2 -> startBatch(true)
                    }
                }
            }
        }
        settingsBtn = Button(this).apply {
            contentDescription = "Reader menu"
            setOnClickListener { menu() }
        }
        homeBtn = Button(this).apply {
            contentDescription = "Ink home"
            setOnClickListener { batch?.cancel(); showInk(true, true) }
        }
        row.addView(homeBtn)
        row.addView(addressFrame)
        row.addView(translateBtn)
        row.addView(settingsBtn)
        urlBar.setOnFocusChangeListener { _, focused ->
            shieldBtn.visibility = if(focused) View.GONE else View.VISIBLE
            if (focused) {
                showingProgress=false
                urlBar.setText(lastPage.orEmpty())
                urlBar.selectAll()
            } else if(!focused && !showingProgress) showAddress(lastPage)
        }
        emptyTabHint = TextView(this).apply {
            text = "Search or enter a website above"
            textSize = 15f
            setPadding(style.dp(16),0,style.dp(16),0)
            setOnClickListener {
                urlBar.requestFocus()
                getSystemService(InputMethodManager::class.java)?.showSoftInput(urlBar,InputMethodManager.SHOW_IMPLICIT)
            }
            gravity = Gravity.CENTER
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        contentFrame = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
            visibility = View.GONE
            addView(emptyTabHint)
        }

        bottomStrip = BottomTabStrip(
            context = this,
            onGroupClick = ::openGroupManagerDialog,
            onSelectTab = { tab ->
                if (tab !== activeTab) selectTab(tab)
            },
            onCloseTab = { tab -> closeTab(tab) },
            onTabLongPress = ::openTabActionsDialog,
            onNewTab = {
                val tab = createTab(ensureDefaultGroup())
                selectTab(tab, focusUrlIfBlank = true)
            },
            onOverviewClick = ::openTabOverviewDialog
        )

        root.addView(bar)
        root.addView(contentFrame)
        root.addView(bottomStrip)
        layout = root
        setContentView(root)
        updateAppearance(prefs.getBoolean("readerDark",false))

        onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = back()
        })
        val direct = when (intent.action) {
            Intent.ACTION_VIEW -> intent.dataString
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            else -> null
        }
        if (direct == null || !(direct.startsWith("https://") || direct.startsWith("http://"))) showInk(true)
        urlBar.isEnabled = false
        scope.launch {
            val loaded = withContext(Dispatchers.IO) {
                runCatching {
                    shield.loadDomains()
                    shield.pageJs
                    shield.defuseJs
                    if (shield.config.memory == "performance") shield.modernJs
                    if (shield.fortress && shield.config.legacy) shield.fortressJs
                }.isSuccess
            }
            if (!loaded) toast("Filters unavailable. Browsing without protection.")
            else syncDocumentStartShieldAll()
            urlBar.isEnabled = true
            refreshShield()
            this@MainActivity.loaded = true
            if (::engine.isInitialized && !inkRetired) engine.send(ink("mode").put("mode", modeName()))
            queued?.let { loadInput(it); queued = null } ?: handleIntent(intent)
            if (activeTab == null && !inkShown) showInk(true)
        }
    }

    private fun openGroupManagerDialog() {
        val items = mutableListOf<String>()
        for (g in groups) {
            val mark = if (g === activeGroup) "● " else "○ "
            val liveCount = g.tabs.count { it.isLive }
            items.add("$mark${g.name} (${g.tabs.size} tabs · $liveCount live)")
        }
        items.add("+ New tab group")
        activeGroup?.let {
            items.add("Rename \"${it.name}\"")
            items.add("Change group color")
            items.add("Close group \"${it.name}\"")
        }
        AlertDialog.Builder(this)
            .setTitle("Tab Groups (${allTabs().size}/${TabPoolPolicy.MAX_TABS} · max ${maxLiveWebViews()} live)")
            .setItems(items.toTypedArray()) { _, which ->
                when {
                    which < groups.size -> {
                        val target = groups[which]
                        val tab = target.tabs.maxByOrNull { it.lastUsedAt } ?: createTab(target)
                        selectTab(tab, focusUrlIfBlank = tab.url.isEmpty())
                    }
                    which == groups.size -> promptCreateGroup()
                    which == groups.size + 1 -> activeGroup?.let(::promptRenameGroup)
                    which == groups.size + 2 -> activeGroup?.let(::promptGroupColor)
                    which == groups.size + 3 -> activeGroup?.let(::closeGroup)
                }
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun openTabOverviewDialog() {
        val entries = mutableListOf<Pair<String, () -> Unit>>()
        for (g in groups) {
            for (t in g.tabs) {
                val activeMark = if (t === activeTab) "▶ " else ""
                val ramMark = if (t.isLive) "●" else "○"
                entries.add("$activeMark[$ramMark] ${g.name} · ${t.shortLabel()}" to {
                    selectTab(t, focusUrlIfBlank = t.url.isEmpty())
                })
            }
        }
        entries.add("+ New tab in ${activeGroup?.name ?: "Reading"}" to {
            val t = createTab(ensureDefaultGroup())
            selectTab(t, focusUrlIfBlank = true)
        })
        entries.add("+ New tab group" to { promptCreateGroup() })
        entries.add("Hibernate background tabs (free RAM)" to {
            hibernateBackgroundTabs(dropSavedState = false)
            toast("Background tabs hibernated")
        })
        entries.add("Close all tabs & free memory" to { confirmCloseAll() })

        AlertDialog.Builder(this)
            .setTitle("All Tabs (${allTabs().size}) · ● Live  ○ Hibernated")
            .setItems(entries.map { it.first }.toTypedArray()) { _, i -> entries[i].second() }
            .setNegativeButton("Done", null)
            .show()
    }

    private fun openTabActionsDialog(tab: TabSession) {
        val actions = mutableListOf<Pair<String, () -> Unit>>()
        if (tab !== activeTab && tab.isLive) {
            actions.add("Hibernate tab (free RAM)" to {
                hibernateTab(tab)
                renderTabStrip()
                toast("Tab hibernated")
            })
        }
        if (groups.size > 1) {
            actions.add("Move to another group" to { promptMoveTabToGroup(tab) })
        }
        actions.add("Move to new group" to { promptCreateGroup(moveTab = tab) })
        if (tab.url.startsWith("https://")) {
            actions.add("Duplicate in this group" to {
                val grp = groups.firstOrNull { it.id == tab.groupId } ?: ensureDefaultGroup()
                val copy = createTab(grp)
                selectTab(copy)
                loadInTab(copy, tab.url)
            })
        }
        actions.add("Close tab" to { closeTab(tab) })

        AlertDialog.Builder(this)
            .setTitle(tab.shortLabel())
            .setItems(actions.map { it.first }.toTypedArray()) { _, i -> actions[i].second() }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun promptCreateGroup(moveTab: TabSession? = null) {
        if (groups.size >= TabPoolPolicy.MAX_GROUPS) {
            toast("Maximum ${TabPoolPolicy.MAX_GROUPS} groups allowed")
            return
        }
        val input = EditText(this).apply {
            hint = "Group name (e.g., Manhwa, Anime)"
            setSingleLine(true)
        }
        AlertDialog.Builder(this)
            .setTitle("New tab group")
            .setView(input)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Create") { _, _ ->
                val name = input.text.toString().trim().ifEmpty { "Group ${groups.size + 1}" }.take(20)
                val color = TabPoolPolicy.GROUP_COLORS[groups.size % TabPoolPolicy.GROUP_COLORS.size]
                val created = TabGroup(name = name, color = color)
                groups.add(created)
                if (moveTab != null) {
                    moveTabToGroup(moveTab, created)
                } else {
                    val tab = createTab(created)
                    selectTab(tab, focusUrlIfBlank = true)
                }
            }.show()
    }

    private fun promptRenameGroup(group: TabGroup) {
        val input = EditText(this).apply {
            setText(group.name)
            setSelectAllOnFocus(true)
            setSingleLine(true)
        }
        AlertDialog.Builder(this)
            .setTitle("Rename group")
            .setView(input)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                val name = input.text.toString().trim().take(20)
                if (name.isNotEmpty()) {
                    group.name = name
                    renderTabStrip()
                }
            }.show()
    }

    private fun promptGroupColor(group: TabGroup) {
        val names = arrayOf("Vermilion", "Cobalt", "Jade", "Violet", "Amber", "Rose")
        AlertDialog.Builder(this)
            .setTitle("Group color")
            .setItems(names) { _, idx ->
                group.color = TabPoolPolicy.GROUP_COLORS[idx]
                renderTabStrip()
            }.show()
    }

    private fun promptMoveTabToGroup(tab: TabSession) {
        val targets = groups.filter { it.id != tab.groupId }
        if (targets.isEmpty()) return
        AlertDialog.Builder(this)
            .setTitle("Move tab to group")
            .setItems(targets.map { "${it.name} (${it.tabs.size})" }.toTypedArray()) { _, i ->
                moveTabToGroup(tab, targets[i])
            }.show()
    }

    private fun moveTabToGroup(tab: TabSession, destination: TabGroup) {
        val old = groups.firstOrNull { it.id == tab.groupId }
        if (old === destination) return
        old?.tabs?.remove(tab)
        if (old != null && old.tabs.isEmpty()) groups.remove(old)
        tab.groupId = destination.id
        destination.tabs.add(tab)
        if (tab === activeTab) activeGroup = destination
        renderTabStrip()
    }

    private fun openBackgroundTab(group: TabGroup, rawUrl: String) {
        val url = normalizeInputUrl(rawUrl) ?: return
        val tab = createTab(group)
        tab.url = url
        tab.host = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
        tab.title = tab.host?.removePrefix("www.") ?: "Tab"
        refreshTabShieldFlags(tab)
        // Stays hibernated (0 MB WebView RAM) until you tap it in the bottom strip
        renderTabStrip()
        toast("Opened in background (${group.name})")
    }

    private fun showLinkContextMenu(tab: TabSession, rawUrl: String) {
        val url = normalizeInputUrl(rawUrl) ?: return
        val hostLabel = runCatching { Uri.parse(url).host?.removePrefix("www.") }.getOrNull() ?: url.take(40)
        val grp = groups.firstOrNull { it.id == tab.groupId } ?: ensureDefaultGroup()
        val options = arrayOf(
            "Open in new tab (${grp.name})",
            "Open in background tab (low RAM)",
            "Open in new tab group",
            "Copy link address"
        )
        AlertDialog.Builder(this)
            .setTitle(hostLabel)
            .setItems(options) { _, which ->
                when (which) {
                    0 -> loadInput(url, openInNewTab = true)
                    1 -> openBackgroundTab(grp, url)
                    2 -> {
                        if (groups.size >= TabPoolPolicy.MAX_GROUPS) {
                            toast("Maximum ${TabPoolPolicy.MAX_GROUPS} groups allowed")
                            return@setItems
                        }
                        val created = TabGroup(
                            name = hostLabel.take(16),
                            color = TabPoolPolicy.GROUP_COLORS[groups.size % TabPoolPolicy.GROUP_COLORS.size]
                        )
                        groups.add(created)
                        val next = createTab(created)
                        val wasInk = inkShown
                        selectTab(next)
                        if (wasInk) showInk(false)
                        loadInTab(next, url)
                    }
                    3 -> {
                        val cm = getSystemService(ClipboardManager::class.java)
                        cm?.setPrimaryClip(ClipData.newPlainText("Link", url))
                        toast("Link copied")
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun openLinkMenuAtPoint(tab: TabSession, wv: WebView, xPx: Float, yPx: Float) {
        if (wv.width <= 0 || wv.height <= 0) return
        val rx = (xPx / wv.width).coerceIn(0f, 1f)
        val ry = (yPx / wv.height).coerceIn(0f, 1f)
        wv.evaluateJavascript(
            "(()=>{const e=document.elementFromPoint($rx*window.innerWidth,$ry*window.innerHeight);const a=e?.closest?.('a[href]');return a?a.href:null})()"
        ) { raw ->
            val url = raw?.takeIf { it != "null" && it.length > 2 }
                ?.let { runCatching { JSONArray("[$it]").getString(0) }.getOrNull() }
            if (!url.isNullOrBlank()) showLinkContextMenu(tab, url)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createBrowserWebView(tab: TabSession): WebView = WebView(this).apply {
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(true)
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        // Touch long-press on links & linked manga cover images (bypasses site click-hijack ads completely)
        setOnLongClickListener { view ->
            val wv = view as? WebView ?: return@setOnLongClickListener false
            val hit = wv.hitTestResult
            when (hit.type) {
                WebView.HitTestResult.SRC_ANCHOR_TYPE -> {
                    val href = hit.extra
                    if (!href.isNullOrBlank()) {
                        showLinkContextMenu(tab, href)
                        true
                    } else false
                }
                WebView.HitTestResult.SRC_IMAGE_ANCHOR_TYPE -> {
                    val msg = Message.obtain(Handler(Looper.getMainLooper()) { m ->
                        val href = m.data.getString("url")
                        if (!href.isNullOrBlank()) showLinkContextMenu(tab, href)
                        true
                    })
                    wv.requestFocusNodeHref(msg)
                    true
                }
                else -> false
            }
        }

        // Mouse right-click support (emulator, DeX, or external mouse)
        setOnGenericMotionListener { view, event ->
            if (event.actionMasked == MotionEvent.ACTION_BUTTON_PRESS &&
                event.actionButton == MotionEvent.BUTTON_SECONDARY
            ) {
                (view as? WebView)?.let { openLinkMenuAtPoint(tab, it, event.x, event.y) }
                true
            } else {
                false
            }
        }
        setOnContextClickListener { view ->
            val wv = view as? WebView ?: return@setOnContextClickListener false
            val hit = wv.hitTestResult
            if (hit.type == WebView.HitTestResult.SRC_ANCHOR_TYPE && !hit.extra.isNullOrBlank()) {
                showLinkContextMenu(tab, hit.extra!!)
                true
            } else {
                false
            }
        }

        webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, value:Int) {
                if (view != null && view === browser) loading.progress = if(value < 100) value else 0
            }
            override fun onReceivedTitle(view: WebView?, title: String?) {
                if (view == null || view !== tab.webView) return
                if (!title.isNullOrBlank()) {
                    tab.title = title.take(48)
                    if (tab.groupId == activeGroup?.id) renderTabStrip()
                }
            }

            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                val now = SystemClock.elapsedRealtime()
                val shieldOn = shield.ready && shield.enabled && !tab.paused && tab.tempAllowHost != tab.host
                if (shieldOn) {
                    tab.navigation.child(now)
                    // Freeze cross-site redirects on the parent tab for 3s to stop reverse-popunder swaps
                    tab.popupGuardUntil = maxOf(tab.popupGuardUntil, now + 3000L)
                }
                if (view !== tab.webView || tab !== activeTab || inkShown || !isUserGesture || resultMsg == null) return false
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                val child = WebView(this@MainActivity)
                popupViews++
                child.settings.apply { allowContentAccess = false; allowFileAccess = false }
                var closed = false
                fun closeChild() {
                    if (closed) return
                    closed = true
                    popupViews--
                    child.stopLoading()
                    child.destroy()
                }
                child.webViewClient = object : WebViewClient() {
                    override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                        if (!closed) { closed = true; popupViews--; v.destroy() }
                        return true
                    }
                    override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                        val uri = req.url
                        val targetUrl = uri.toString()
                        val blockedAd = shieldOn && shield.isBlockedMainFrame(
                            url = targetUrl,
                            pageHost = tab.host,
                            isPaused = tab.paused,
                            isStrict = shield.fortress && !tab.compatible,
                            isTempAllow = tab.tempAllowHost == tab.host
                        )
                        if (tab === activeTab && tab.webView === view && !isDestroyed && !inkShown && !closed && !blockedAd && !tab.popupDialogOpen && req.isForMainFrame &&
                            uri.scheme in setOf("http", "https") && uri.host != null && uri.userInfo == null
                        ) {
                            tab.popupDialogOpen = true
                            AlertDialog.Builder(this@MainActivity)
                                .setTitle("Open link?")
                                .setMessage(uri.host)
                                .setNegativeButton("Cancel", null)
                                .setNeutralButton("This tab") { _, _ -> loadInput(targetUrl, openInNewTab = false) }
                                .setPositiveButton("New tab") { _, _ -> loadInput(targetUrl, openInNewTab = true) }
                                .setOnDismissListener { tab.popupDialogOpen = false }
                                .show()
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
                val isHttp = u.scheme == "http"
                if ((!isHttp && u.scheme != "https") || u.userInfo != null || u.host.isNullOrBlank() || u.host.equals(InkEngine.HOST, true)) {
                    return true
                }
                if (isHttp && (!request.isForMainFrame || !request.hasGesture() || request.method != "GET")) {
                    if (request.isForMainFrame) toast("Blocked an insecure HTTP redirect")
                    return true
                }

                if (request.isForMainFrame) {
                    val toHost = u.host.orEmpty().lowercase()
                    val external = tab.navigation.isExternal(tab.host, toHost)
                    val shieldActive = shield.ready && shield.enabled && !tab.paused && tab.tempAllowHost != tab.host
                    val now = SystemClock.elapsedRealtime()
                    val upgradedUrl = if (isHttp) "https://" + u.toString().substring(7) else u.toString()

                    // 1. Block background-tab external hijacks outright
                    if (tab !== activeTab && external) return true

                    // 2. Block main-frame ad/tracker redirects across Standard, Pro & Fortress
                    if (shieldActive && request.method == "GET" && shield.isBlockedMainFrame(
                            url = upgradedUrl,
                            pageHost = tab.host,
                            isPaused = tab.paused,
                            isStrict = shield.fortress && !tab.compatible,
                            isTempAllow = tab.tempAllowHost == tab.host
                        )
                    ) {
                        if (tab === activeTab) toast("Blocked ad redirect")
                        return true
                    }

                    // Preserve genuine external taps and never replay POST requests.
                    if (shieldActive && request.method == "GET" && !shield.config.off(tab.host,"navigation") && external && !request.hasGesture() && (tab.popupDialogOpen || now < tab.popupGuardUntil)) {
                        if (tab === activeTab && !tab.popupDialogOpen) confirmRedirect(tab, Uri.parse(upgradedUrl))
                        return true
                    }

                    // 4. Existing Fortress navigation policy (redirect chains, suspicious paths, ungestured external)
                    val strictNav = shieldActive && shield.fortress && !tab.compatible && !shield.config.off(tab.host, "navigation")
                    if (request.method == "GET" && strictNav &&
                        tab.navigation.hold(
                            tab.host,
                            toHost,
                            u.path.orEmpty(),
                            request.hasGesture(),
                            request.isRedirect,
                            now
                        )
                    ) {
                        if (tab === activeTab) confirmRedirect(tab, Uri.parse(upgradedUrl))
                        return true
                    }

                    if (isHttp) {
                        loadInTab(tab, upgradedUrl)
                        return true
                    }
                    prepareScriptletsForTab(tab, u)
                }
                return false
            }

            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val u = request?.url?.toString() ?: return null
                if (request.url.host.equals(InkEngine.HOST, true)) return WebResourceResponse("text/plain", "UTF-8", null)
                if (request.isForMainFrame || request.method != "GET") return null
                val dest = request.requestHeaders.entries.firstOrNull { it.key.equals("sec-fetch-dest", true) }?.value.orEmpty()
                val host = tab.host
                return shield.interceptForTab(
                    url = u,
                    pageHost = host,
                    destination = dest,
                    isPaused = tab.paused,
                    isStrict = shield.fortress && !tab.compatible,
                    isTempAllow = !host.isNullOrBlank() && tab.tempAllowHost == host
                )
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                if (view == null || view !== tab.webView) return
                val cleanUrl = url.orEmpty()
                if (cleanUrl != tab.url) tab.pendingRestoreScrollY = 0
                tab.url = cleanUrl
                tab.host = runCatching { Uri.parse(cleanUrl).host?.lowercase() }.getOrNull()
                tab.tempAllowHost = null
                tab.captureAllowed = false
                refreshTabShieldFlags(tab)
                if (tab === activeTab) {
                    epoch++
                    batch?.cancel()
                    captionJob?.cancel()
                    filtering?.cancel()
                    refreshShield()
                    showAddress(cleanUrl)
                }
                if (tab.groupId == activeGroup?.id) renderTabStrip()
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                if (view == null || view !== tab.webView) return
                if (url != view?.url || url?.startsWith("https://") != true) return
                injectShieldForTab(tab)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                if (view == null || view !== tab.webView) return
                if (url != view?.url || url?.startsWith("https://") != true) return
                injectShieldForTab(tab)
                view?.evaluateJavascript(readerOverlayJs + "\nwindow.__mpReader?.setDark($darkReader)", null)
                val restoreY = tab.pendingRestoreScrollY
                if (restoreY > 0) {
                    tab.pendingRestoreScrollY = 0
                    view.postDelayed({
                        if (tab.webView === view && view.scrollY == 0) view.scrollTo(0, restoreY)
                    }, 250)
                }
                if (tab.groupId == activeGroup?.id) renderTabStrip()
            }

            override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                if (view !== tab.webView || isDestroyed) return true
                val now = SystemClock.elapsedRealtime()
                val retryUrl = tab.url.takeIf { tab === activeTab && !inkShown && now - tab.lastRecoveryAt > 60000 && it.startsWith("https://") }
                tab.lastRecoveryAt = now
                hibernateTab(tab, dropSavedState = true, dead = true)
                if (tab === activeTab) {
                    epoch++
                    batch?.cancel()
                    captionJob?.cancel()
                    filtering?.cancel()
                    toast("Reader restarted. Unsaved site changes may be lost.")
                    if (retryUrl != null) {
                        val wv = ensureTabWebView(tab)
                        wv.visibility = View.VISIBLE
                        tab.pendingRestoreScrollY = tab.scrollY
                        prepareScriptletsForTab(tab, Uri.parse(retryUrl))
                        wv.loadUrl(retryUrl)
                    } else {
                        showInk(true, true)
                    }
                }
                renderTabStrip()
                return true
            }
        }
    }

    private fun prepareScriptletsForTab(tab: TabSession, uri: Uri) {
        val wv = tab.webView ?: return
        if (tab.docStartHandlers.isEmpty() || !shield.proMode || uri.scheme != "https") return
        val host = uri.host?.lowercase() ?: return
        val origin = "https://" + host + if (uri.port > 0) ":" + uri.port else ""
        if (origin == tab.earlyHost) return
        runCatching { tab.earlyHandler?.remove() }
        tab.earlyHandler = null
        tab.earlyHost = null
        if (!shield.hasScriptlets(host) || isHostPaused(host)) return
        val program = "if(window === window.top){\n" + shield.scriptletsFor(host) + "\n}"
        tab.earlyHandler = runCatching { WebViewCompat.addDocumentStartJavaScript(wv, program, setOf(origin)) }.getOrNull()
        if (tab.earlyHandler != null) tab.earlyHost = origin
    }

    private fun syncDocumentStartShieldAll() {
        for (tab in allTabs()) {
            refreshTabShieldFlags(tab)
            if (tab.isLive) syncDocumentStartShieldForTab(tab)
        }
    }

    private fun syncDocumentStartShieldForTab(tab: TabSession) {
        removeTabScripts(tab)
        val wv = tab.webView ?: return
        if (!shield.ready || !shield.enabled) return
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return

        val paused = JSONArray(
            prefs.all.keys.filter { it.startsWith("paused:") && prefs.getBoolean(it, false) }
                .map { it.removePrefix("paused:") }
        )
        val compat = JSONArray(
            prefs.all.keys.filter { it.startsWith("compatible:") && prefs.getBoolean(it, false) }
                .map { it.removePrefix("compatible:") }
        )

        val cfg = shield.config
        val popupOff = cfg.exceptions("popup")
        val navOff = cfg.exceptions("navigation")
        val visualOff = cfg.exceptions("cosmetic")
        val fortress = if (!shield.fortress) "" else if (cfg.legacy) shield.fortressJs else shield.modernJs
        val guard = if (shield.fortress && popupOff.length() > 0) shield.navJs else ""
        val profile = cfg.memory
        val baseScript = """
            (() => {
              if (window !== window.top || location.protocol !== 'https:') return;
              const h = location.hostname.toLowerCase();
              const matches=arr=>arr.some(site=>site===h||h.endsWith('.'+site));
              if (matches($paused)) return;
              const inkAndroidPolicy={permit:'${tab.permitEvent}',memory:'$profile',sites:matches($visualOff)?{[h]:{disabled:['cosmetic']}}:{}};
              const allowPopup=matches($popupOff);
              ${shield.pageJs}
              ;
              if (!matches($compat) && !matches($navOff)) {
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
        runCatching { WebViewCompat.addDocumentStartJavaScript(wv, baseScript, setOf("*")) }
            .getOrNull()?.let { tab.docStartHandlers.add(it) }

        tab.url.takeIf { it.startsWith("https://") }?.let { prepareScriptletsForTab(tab, Uri.parse(it)) }
    }

    private fun injectShieldForTab(tab: TabSession) {
        val host = tab.host ?: return
        val wv = tab.webView ?: return
        if (!shield.ready || !shield.enabled || tab.paused) return
        val isTabActive = tab === activeTab
        val id = epoch
        val targetUrl = tab.url
        val early = tab.docStartHandlers.isNotEmpty()
        val scriptsEarly = tab.earlyHost != null && Uri.parse(targetUrl).authority == tab.earlyHost?.removePrefix("https://")
        val job = scope.launch {
            val scripts = withContext(Dispatchers.Default) {
                buildList {
                    if (!early) {
                        val cfg = shield.config
                        val allowPopup = cfg.off(host, "popup")
                        add("(()=>{const inkAndroidPolicy={permit:'${tab.permitEvent}',muted:${cfg.off(host,"cosmetic")},memory:'${cfg.memory}',sites:{}};\n" + shield.pageJs + "\n})();")
                        if (shield.fortress && !tab.compatible && !cfg.off(host, "navigation")) {
                            add(if (cfg.legacy) shield.fortressJs else if (allowPopup) shield.navJs else shield.modernJs)
                        }
                        if (!allowPopup) add(shield.defuseJs)
                    }
                    if (!scriptsEarly) add(shield.scriptletsFor(host))
                    add(shield.buildCosmeticPayloadJs(host))
                }
            }
            if (tab.webView === wv && tab.url == targetUrl && (!isTabActive || id == epoch) && !tab.paused) {
                for (js in scripts) if (js.isNotEmpty()) wv.evaluateJavascript(js, null)
            }
        }
        if (isTabActive) {
            filtering?.cancel()
            filtering = job
        }
    }

    private suspend fun js(code: String): String = withTimeout(8000) {
        val wv = webView
        suspendCancellableCoroutine { cont ->
            wv.evaluateJavascript(code) { if (cont.isActive) cont.resume(it ?: "null") }
        }
    }

    private suspend fun capture(rect: JSONArray): String {
        val tab = activeTab ?: throw CancellationException()
        if (!tab.captureAllowed) {
            tab.captureAllowed = suspendCancellableCoroutine { cont ->
                val dialog = AlertDialog.Builder(this)
                    .setTitle("Translate visible panel?")
                    .setMessage("This reader restricts image access. Send a crop of the visible webpage to Gemini? The crop may include overlaid content. Applies until navigation.")
                    .setPositiveButton("Allow") { _, _ -> if (cont.isActive) cont.resume(true) }
                    .setNegativeButton("Cancel") { _, _ -> if (cont.isActive) cont.resume(false) }
                    .setOnCancelListener { if (cont.isActive) cont.resume(false) }.show()
                cont.invokeOnCancellation { dialog.dismiss() }
            }
            if (!tab.captureAllowed) throw CancellationException()
        }
        val id = epoch
        val target = browser ?: throw CancellationException()
        try {
            check(js("window.__mpReader?.hideOverlays()") == "true")
            withTimeout(3000) {
                suspendCancellableCoroutine<Unit> { cont ->
                    target.postVisualStateCallback(id.toLong(), object : WebView.VisualStateCallback() {
                        override fun onComplete(requestId: Long) { if (cont.isActive) cont.resume(Unit) }
                    })
                }
            }
            check(id == epoch && target === browser)
            return crop(target, rect)
        } finally {
            if (!isDestroyed && target === browser && id == epoch)
                target.evaluateJavascript("window.__mpReader?.restoreOverlays()", null)
        }
    }

    private suspend fun crop(target: WebView, rect: JSONArray): String {
        require(target.isShown && !isFinishing && !isDestroyed)
        require(rect.length() == 4)
        val (l, t, r, b) = (0..3).map { rect.getDouble(it).also { v -> require(v in 0.0..1.0) } }
        val width = (r - l) * target.width
        val height = (b - t) * target.height
        require(width > 1 && height > 1)
        val scale = minOf(1.0, 1100 / width, 2500 / height)
        val w = (width * scale).toInt()
        val h = (height * scale).toInt()
        val old = spareBitmap
        spareBitmap = null
        val bitmap = if (old != null && old.width == w && old.height == h) old else {
            old?.recycle()
            Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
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
            if (!isDestroyed && browser === target && SystemClock.elapsedRealtime() >= pressureUntil && !shield.config.legacy && shield.config.memory != "eco" && bitmap.byteCount <= 4194304 && spareBitmap == null) {
                bitmap.eraseColor(0)
                spareBitmap = bitmap
            } else bitmap.recycle()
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
        val wv = browser ?: return
        val id = epoch
        val page = wv.url
        AlertDialog.Builder(this).setTitle("Translate full chapter?")
            .setMessage("Scroll through this page and send detected panels to Gemini. API charges apply. Stay here until it finishes. Restricted images require separate crop permission. Tap the stop icon to cancel.")
            .setPositiveButton("Translate") { _, _ ->
                wv.postDelayed({ if (!isDestroyed && wv === browser && page == wv.url && epoch == id && wv.isShown) startBatch(full = true) }, 200)
            }.setNegativeButton("Cancel", null).show()
    }

    private fun startBatch(chapter: Boolean = false, full: Boolean = false) {
        if (deferInk { startBatch(chapter, full) }) return
        if (batch?.isActive == true) { batch?.cancel(); toast("Translation stopped"); return }
        val wv = browser ?: return
        val url = wv.url ?: return
        if (!url.startsWith("https://") || currentHost != Uri.parse(url).host?.lowercase()) return
        val id = epoch
        if (!wv.isShown) return
        batch = scope.launch {
            translationIcon(true)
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
                toast(if (full) "Translating chapter. Tap the stop icon to cancel." else if (chapter) "Importing up to $count sections. Tap the stop icon to cancel." else "Translating $count sections. Tap the stop icon to cancel.")
                val manager = getSystemService(ActivityManager::class.java)
                val memory = ActivityManager.MemoryInfo()
                manager?.getMemoryInfo(memory)
                val parallelism = if (shield.config.memory != "eco" && !chapter && keyCount > 1 && manager != null && !manager.isLowRamDevice &&
                    !memory.lowMemory && memory.availMem > 700L * 1024 * 1024 && manager.memoryClass >= 256
                ) 2 else 1
                var next = 0
                var halt = false
                var retryAt = 0L
                var total = 0
                var steps = 0
                do {
                    if (full) {
                        if (id != epoch || browser !== wv || wv.url != url || !wv.isShown) break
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
                        if(!urlBar.hasFocus()){showingProgress=true;urlBar.setText("$success sections done")}
                    }
                    total += count
                    coroutineScope {
                        repeat(parallelism) { lane ->
                            launch {
                                while (next < count && !halt) {
                                    if (lane > 0 && SystemClock.elapsedRealtime() < pressureUntil) break
                                    val index = next++
                                    ensureActive()
                                    if (id != epoch || browser !== wv || wv.url != url) break
                                    try {
                                        val raw = js("window.__mpReader?.tile($index)")
                                        if (raw.length > 4300000 || raw == "null" || chapter && raw.startsWith("[")) continue
                                        val jpeg = if (raw.startsWith("[")) captureLock.withLock {
                                            ensureActive()
                                            if (id != epoch || browser !== wv || wv.url != url) throw CancellationException()
                                            capture(JSONArray(raw))
                                        } else if (raw.length >= 2 && raw.startsWith("\"") && raw.endsWith("\"")) {
                                            raw.substring(1, raw.length - 1).replace("\\/", "/")
                                        } else {
                                            JSONArray("[$raw]").getString(0)
                                        }
                                        if (id != epoch || browser !== wv || wv.url != url) break
                                        if (!withContext(Dispatchers.Default) { validJpeg(jpeg) }) continue
                                        if (id != epoch || browser !== wv || wv.url != url) break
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
                                                val wait = retryAt - SystemClock.elapsedRealtime()
                                                if (wait <= 0) break
                                                delay(wait)
                                            }
                                            ensureActive()
                                            if (halt || id != epoch || browser !== wv || wv.url != url) throw CancellationException()
                                            return engine.call(request)
                                        }
                                        var obj = submit()
                                        if (obj.optBoolean("rateLimited") && !obj.optBoolean("daily") &&
                                            !obj.optBoolean("partial") && obj.optLong("waitMs") in 0..15000 &&
                                            (obj.optJSONArray("translations")?.length() ?: 0) == 0) {
                                            val wait = obj.optLong("waitMs").takeIf { it > 0 } ?: 2000L
                                            retryAt = maxOf(retryAt, SystemClock.elapsedRealtime() + wait)
                                            toast("Gemini rate limited. Retrying once.")
                                            obj = submit()
                                        }
                                        if (id != epoch || browser !== wv || wv.url != url) break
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
                if (epoch == id && browser === wv && wv.url == url) {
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
                if (!isDestroyed && (batch == coroutineContext[Job] || batch?.isActive != true)) translationIcon(false)
                if (epoch == id && browser === wv) {
                    if (full) showAddress(wv.url)
                    wv.evaluateJavascript("window.__mpReader?.finish()", null)
                }
            }
        }
    }

    private fun showAddress(raw: String?) {
        showingProgress = false
        val value=raw.orEmpty()
        val label = if (urlBar.hasFocus()) value else runCatching {
            val uri=Uri.parse(value)
            if(uri.scheme=="https") uri.encodedAuthority ?: value else value
        }.getOrDefault(value)
        urlBar.setText(label)
        urlBar.setSelection(0)
    }

    private fun refreshShield() {
        val style=ReaderChrome(this,darkReader)
        val label=if(shield.enabled && activeTab?.tempAllowHost!=null) "Allow" else modeName()
        val ink=if(label in listOf("Off","Paused","Allow")) style.muted else style.accent
        shieldBtn.text = label
        shieldBtn.setTextColor(ink)
        shieldBtn.setCompoundDrawables(style.icon(Glyph.SHIELD,ink,14),null,null,null)
        shieldBtn.contentDescription="Shield · $label"
    }

    private fun translationIcon(running:Boolean) {
        ReaderChrome(this,darkReader).command(translateBtn,if(running) Glyph.STOP else Glyph.TRANSLATE,true)
        translateBtn.contentDescription = if(running) "Stop translation" else "Translate full chapter, visible panels or stop"
    }

    private fun modeName() = when {
        !shield.ready -> "Off"
        !shield.enabled -> "Off"
        activeTab?.paused == true -> "Paused"
        shield.fortress && activeTab?.compatible != true -> "Fort"
        shield.proMode -> "Pro"
        else -> "Std"
    }

    private fun ink(action: String) = JSONObject().put("action", action)

    private fun bootInk() {
        if (!::engine.isInitialized || inkRetired) return
        scope.launch {
            val target = engine
            val stored = withContext(Dispatchers.IO) { runCatching { vault.read() } }
            if (engine !== target) return@launch
            val keys = stored.getOrElse {
                toast("Could not unlock saved keys. The encrypted vault was left intact.")
                ""
            }.lines().map { it.trim() }.filter(translator::validKey).distinct().take(32)
            keyCount = keys.size
            engine.send(ink("boot").put("legacy", shield.config.legacy).put("memory", shield.config.memory).put("keys", JSONArray(keys)).put("language", language()).put("mode", modeName()))
        }
    }

    private fun language() = prefs.getString("lang", "English").orEmpty().take(60)

    private fun showInk(show: Boolean, home: Boolean = false) {
        if (show) {
            ensureInk()
            if (home) batch?.cancel()
            captionJob?.cancel()
            activeTab?.let {
                it.webView?.onPause()
            }
            if (home) {
                val tabCount = allTabs().size
                val hostLabel = currentHost?.let { h -> if (tabCount > 1) "$h ($tabCount tabs)" else h } ?: if(tabCount>0) "$tabCount tabs" else ""
                val homeMessage = { engine.send(ink("home").put("mode", modeName()).put("host", hostLabel)) }
                if (!deferInk(homeMessage)) homeMessage()
            }
        } else {
            if (inkShown) engine.send(ink("home"))
            activeTab?.let { selectTab(it) }
        }
        if (::engine.isInitialized && !inkRetired) engine.view.visibility = if (show) View.VISIBLE else View.GONE
        contentFrame.visibility = if (show) View.GONE else View.VISIBLE
        bar.visibility = if (show) View.GONE else View.VISIBLE
        bottomStrip.visibility = if (show) View.GONE else View.VISIBLE
        releaseLater()
    }

    private fun updateAppearance(dark: Boolean) {
        darkReader = dark
        for (tab in allTabs()) {
            tab.webView?.evaluateJavascript("window.__mpReader?.setDark($dark)", null)
        }
        val controller = androidx.core.view.WindowCompat.getInsetsController(window, layout)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
        val chrome = ReaderChrome(this,dark)
        layout.setBackgroundColor(chrome.paper)
        bar.setBackgroundColor(chrome.paper)
        chrome.command(homeBtn,Glyph.BOOK)
        chrome.command(settingsBtn,Glyph.MENU)
        translationIcon(batch?.isActive==true)
        addressFrame.background = chrome.tile(chrome.card,16,chrome.border)
        urlBar.setTextColor(chrome.ink)
        urlBar.setHintTextColor(chrome.muted)
        emptyTabHint.setTextColor(chrome.muted)
        emptyTabHint.compoundDrawablePadding=chrome.dp(14)
        emptyTabHint.setCompoundDrawables(null,chrome.icon(Glyph.BOOK,chrome.accent,38),null,null)
        shieldBtn.background = android.graphics.drawable.InsetDrawable(chrome.touch(chrome.tint,11),0,chrome.dp(6),chrome.dp(6),chrome.dp(6))
        refreshShield()
        loading.progressTintList = android.content.res.ColorStateList.valueOf(chrome.accent)
        loading.progressBackgroundTintList = android.content.res.ColorStateList.valueOf(chrome.border)
        bottomStrip.applyTheme(dark)
        renderTabStrip()
    }

    private fun onInkRequest(data: JSONObject) {
        when (data.optString("action")) {
            "shieldCenter" -> shieldControl(data)
            "ready" -> {
                if (inkShown && activeTab != null && !centerOpen && pendingInk == null) engine.send(ink("mode").put("mode", modeName()))
                val pending = pendingInk
                pendingInk = null
                pending?.invoke()
                val cfg = shield.config
                if (!checkStarted && !cfg.legacy && cfg.prefs.optBoolean("auto") && shield.enabled &&
                    System.currentTimeMillis() - prefs.getLong("lastPackCheck", 0) > 86400000L) {
                    checkStarted = true
                    shieldControl(JSONObject().put("op", "automatic"))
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
            "resumeSite" -> if (activeTab != null) showInk(false)
            "rendererGone" -> {
                centerOpen = false
                batch?.cancel()
                captionJob?.cancel()
                chooser = null
                pendingExport = null
                val shown = inkShown
                layout.removeView(engine.view)
                engine.destroy()
                engine = InkEngine(this, inkChrome(), ::onInkRequest)
                engine.view.visibility = if (shown) View.VISIBLE else View.GONE
                layout.addView(engine.view)
                toast("Ink restarted. Reopen unsaved files and resume translation.")
            }
            "appearance" -> {
                updateAppearance(data.optBoolean("dark"))
                prefs.edit().putBoolean("readerDark",darkReader).apply()
            }
            "connected" -> bootInk()
            "browse" -> loadInput(data.optString("query"), openInNewTab = activeTab?.url?.isNotEmpty() == true)
            "settings" -> openSettingsDialog()
            "shield" -> chooseShield()
            "failed" -> toast("Could not start v18. Check Android System WebView.")
        }
    }

    private fun captions() {
        if (deferInk { captions() }) return
        if (captionJob?.isActive == true) {
            captionJob?.cancel()
            toast("Subtitles stopped")
            return
        }
        val wv = browser ?: return
        if (!engine.ready || keyCount == 0) { toast("Add a Gemini key in Settings first"); return }
        val page = wv.url ?: return
        val id = epoch
        val target = language()
        if (!target.matches(Regex("[A-Za-z ]{1,40}"))) { toast("Use a language name such as English"); return }
        AlertDialog.Builder(this).setTitle("Translate video captions?")
            .setMessage("Send this page’s readable caption text to Gemini for $target subtitles during playback? API charges may apply. Choose this option again to stop.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Translate") { _, _ ->
                if (browser !== wv || wv.url != page || epoch != id || !wv.isShown) return@setPositiveButton
                captionJob = scope.launch {
                    try {
                        if (js("window.__mpReader?.openTrack()") != "true") {
                            toast("Enable the video’s captions or open a video in Ink.")
                            return@launch
                        }
                        var idle = 0
                        var translated = 0
                        while (isActive && epoch == id && browser === wv && wv.url == page && wv.isShown) {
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
                            if (epoch != id || browser !== wv || wv.url != page) break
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
                        if (epoch == id && browser === wv) wv.evaluateJavascript("window.__mpReader?.closeTrack()", null)
                        engine.send(ink("stopTrack"))
                    }
                }
            }.show()
    }

    private fun visibleInInk() {
        if (deferInk { visibleInInk() }) return
        val wv = browser ?: return
        val id = epoch
        val page = wv.url ?: return
        if (!engine.ready || batch?.isActive == true) { toast("Wait for the current task to finish"); return }
        AlertDialog.Builder(this).setTitle("Open visible area in Ink?")
            .setMessage("Copy the visible webpage, including overlays, into the reader on this device. Translation is a separate step.")
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Open") { _, _ ->
                wv.postDelayed({
                    if (epoch == id && browser === wv && wv.isShown && !isDestroyed) batch = scope.launch {
                        try {
                            val image = crop(wv, JSONArray("[0,0,1,1]"))
                            if (epoch != id || browser !== wv || !wv.isShown) return@launch
                            engine.send(ink("newChapter").put("url", chapterId(page) + "#" + wv.scrollY))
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
        val hash = java.security.MessageDigest.getInstance("SHA-256").digest(url.toByteArray())
        return "https://" + InkEngine.HOST + "/chapters/" + Base64.encodeToString(hash, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun menu() {
        val items = arrayOf(
            "New tab in group",
            "Manage tab groups",
            "Read loaded chapter in Ink",
            "Save this site",
            "Reload page",
            "Settings",
            if (captionJob?.isActive == true) "Stop video captions" else "Translate video captions",
            "Open visible area in Ink",
            "Hibernate background tabs",
            "Close current tab",
            if(allTabs().size > 1) "Close all tabs and free memory" else "Close site and free memory"
        )
        val glyphs = listOf(Glyph.PLUS,Glyph.TABS,Glyph.PAGES,Glyph.MARK,Glyph.RELOAD,Glyph.SETTINGS,
            Glyph.CAPTIONS,Glyph.AREA,Glyph.SLEEP,Glyph.CLOSE,Glyph.CLEAR)
        ReaderChrome(this,darkReader).sheet("Reader",currentHost ?: "INK   /   V18",items.zip(glyphs)){ index ->
            when (index) {
                0 -> {
                    val t = createTab(ensureDefaultGroup())
                    selectTab(t, focusUrlIfBlank = true)
                }
                1 -> openGroupManagerDialog()
                2 -> startBatch(true)
                3 -> activeTab?.url?.takeIf { it.startsWith("https://") }?.let {
                    showInk(true, true)
                    val mark = { engine.send(ink("bookmark").put("url", it.substringBefore('#').substringBefore('?'))) }
                    if (!deferInk(mark)) mark()
                }
                4 -> browser?.reload()
                5 -> openSettingsDialog()
                6 -> captions()
                7 -> visibleInInk()
                8 -> { hibernateBackgroundTabs(); toast("Background tabs hibernated") }
                9 -> activeTab?.let { closeTab(it) }
                10 -> confirmCloseAll()
            }
        }
    }

    private fun handleIntent(incoming: Intent) {
        when (incoming.action) {
            Intent.ACTION_SEND -> {
                val text = incoming.getStringExtra(Intent.EXTRA_TEXT)?.take(4096)?.trim() ?: return
                val link = text.split(Regex("\\s+")).firstOrNull { it.startsWith("https://") || it.startsWith("http://") }
                if (link != null) loadInput(link, openInNewTab = activeTab?.url?.isNotEmpty() == true)
                else if (text.isNotEmpty()) {
                    showInk(true, true)
                    engine.send(ink("address").put("text", text))
                }
            }
            Intent.ACTION_VIEW -> incoming.dataString?.takeIf { it.startsWith("https://") || it.startsWith("http://") }?.let {
                loadInput(it, openInNewTab = activeTab?.url?.isNotEmpty() == true)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (loaded) handleIntent(intent)
    }

    private fun normalizeInputUrl(raw: String): String? {
        val value = raw.trim()
        if (value.isEmpty() || value.length > 4096) return null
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
            toast("Use a valid HTTPS address")
            return null
        }
        return url
    }

    private fun loadInTab(tab: TabSession, url: String) {
        if(tab.webView == null && shield.config.memory == "performance" && allTabs().none { it.isLive }) {
            scope.launch(Dispatchers.Default) { shield.warmProfile() }
        }
        tab.navigation.reset()
        tab.popupGuardUntil = 0L
        tab.popupDialogOpen = false
        tab.url = url
        tab.host = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
        tab.title = tab.host?.removePrefix("www.") ?: "Loading…"
        tab.savedState = null
        tab.pendingRestoreScrollY = 0
        refreshTabShieldFlags(tab)
        val wv = ensureTabWebView(tab)
        emptyTabHint.visibility = View.GONE
        wv.visibility = if (tab === activeTab && !inkShown) View.VISIBLE else View.GONE
        prepareScriptletsForTab(tab, Uri.parse(url))
        wv.loadUrl(url)
        renderTabStrip()
    }

    private fun loadInput(raw: String, openInNewTab: Boolean = false) {
        if (centerOpen) { centerOpen = false; engine.send(ink("shieldDismiss")) }
        if (!loaded) { queued = raw.trim(); return }
        val url = normalizeInputUrl(raw) ?: return

        val grp = ensureDefaultGroup()
        val tab = if (openInNewTab || activeTab == null) {
            createTab(grp)
        } else {
            activeTab!!
        }
        val wasInk = inkShown
        if (!tab.isLive) { tab.url = ""; tab.savedState = null }
        selectTab(tab)
        if (wasInk || contentFrame.visibility != View.VISIBLE) showInk(false)
        urlBar.clearFocus()
        getSystemService(InputMethodManager::class.java)
            ?.hideSoftInputFromWindow(urlBar.windowToken, 0)
        loadInTab(tab, url)
        enforceLiveCap(tab)
        tab.webView?.requestFocus()
    }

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
                mime.isNotEmpty() && pendingExport == null && inkShown &&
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

    private fun confirmRedirect(tab: TabSession, uri: Uri) {
        if (redirectPrompt?.isShowing == true || isFinishing || inkShown) return
        val id = epoch
        redirectPrompt = AlertDialog.Builder(this).setTitle("Fortress held a redirect")
            .setMessage("Stay on this page or continue to " + uri.host + "?")
            .setNegativeButton("Stay here", null)
            .setPositiveButton("Continue once") { _, _ ->
                if (epoch == id && tab === activeTab) loadInTab(tab, uri.toString())
            }
            .show()
    }

    private val reportWriter = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val text = diagnostics
        diagnostics = ""
        if (uri != null && text.isNotEmpty()) scope.launch {
            val saved = withContext(Dispatchers.IO) {
                runCatching { checkNotNull(contentResolver.openOutputStream(uri)).use { it.write(text.toByteArray()) } }.isSuccess
            }
            toast(if (saved) "Diagnostics saved" else "Could not save report")
        }
    }

    private fun releaseLater() {
        releaseJob?.cancel()
        if (allTabs().none { it.isLive } || centerOpen) return
        releaseJob = scope.launch {
            delay(when(shield.config.memory) { "eco" -> 60000L; "performance" -> 600000L; else -> 180000L })
            if (!inkShown) hibernateBackgroundTabs()
            if (inkShown && !centerOpen && batch?.isActive != true) {
                // Hibernate WebViews to free RAM while preserving open tabs, URLs, and scroll positions
                hibernateAllTabs(dropSavedState = false)
            }
        }
    }

    private suspend fun showDashboard(message: String = "") {
        centerOpen = true
        releaseJob?.cancel()
        val cfg = shield.config
        val data = cfg.data
        val counters = if (browser == null) null else runCatching {
            JSONArray(js("(()=>{const s=window.__inkFortress?.stats;return [window.__inkOverlayCount||0,(window.__inkBlockedPopups||0)+(s?.popups||0),s?.recovered||0]})()"))
        }.getOrNull()
        val totalHeld = allTabs().sumOf { it.navigation.held }
        val pageCount = shield.siteBlocks(currentHost)
        val total = shield.blocked.get()
        val trackers = shield.trackers.get().coerceAtMost(total)
        val stats = JSONObject().put("ads", total-trackers).put("trackers",trackers).put("matches", total).put("redirects", totalHeld)
            .put("overlays", counters?.optInt(0)).put("popups", counters?.optInt(1)).put("recovered", counters?.optInt(2))
            .put("reasons", JSONArray().put("This site $pageCount · first-party paths ${shield.paths.get()} · bait substitutions ${shield.substitutions.get()} · EasyPrivacy hosts $trackers · other blocks counted as ads"))
        val core = if (cfg.native && ShieldIndex.approved()) "Rust + Kotlin" else "Kotlin"
        val liveCount = allTabs().count { it.isLive }
        val info = JSONObject().put("prefs", cfg.prefs).put("pack", cfg.pack).put("previous", data.optJSONObject("previous"))
            .put("canRollback", data.has("previous")).put("history", data.optJSONArray("history"))
            .put("host", currentHost.orEmpty()).put("mode", modeName()).put("native", core)
            .put("temporary", activeTab?.tempAllowHost != null).put("version", cfg.pack.optLong("version"))
            .put("message", message).put("stats", stats).put("filters", shield.filterCount())
            .put("memory", "App PSS ${android.os.Debug.getPss() / 1024} MiB · $liveCount/${allTabs().size} live tabs · ${shield.hits.get()} cache hits · ${if(cfg.native) ShieldIndex.report else "Kotlin"}")
        engine.send(ink("shieldView").put("data", info))
    }

    private fun shieldControl(m: JSONObject) {
        if (m.optString("op") == "status" && deferInk { shieldControl(m) }) return
        scope.launch {
            val op = m.optString("op")
            val cfg = shield.config
            val data = JSONObject(cfg.data.toString())
            try {
                when (op) {
                    "close" -> { centerOpen = false; releaseLater(); return@launch }
                    "report" -> {
                        diagnostics = m.getString("text").take(8192)
                        reportWriter.launch("shield-diagnostics.json")
                        return@launch
                    }
                    "status" -> { showDashboard(); return@launch }
                    "temporary" -> {
                        check(m.optString("host") == currentHost && !cfg.legacy && shield.enabled)
                        val allow = if (m.optBoolean("clear")) null else currentHost
                        activeTab?.tempAllowHost = allow
                        shield.temporary = allow
                        refreshShield()
                        activeTab?.let { t -> t.webView?.evaluateJavascript("dispatchEvent(new CustomEvent('${t.permitEvent}',{detail:${allow!=null}}))", null) }
                        showDashboard("Network & navigation exception applied until navigation")
                        return@launch
                    }
                    "update", "automatic" -> {
                        val feed = cfg.prefs.getString("feed")
                        check(!cfg.legacy && feed.isNotEmpty())
                        val nonce = java.util.UUID.randomUUID().toString()
                        packNonce = nonce
                        val body = withContext(Dispatchers.IO) { ShieldConfig.download(feed) }
                        if (cfg !== shield.config || nonce != packNonce) return@launch
                        engine.send(ink("shieldVerified").put("nonce", nonce).put("raw", body)
                            .put("prefs", cfg.prefs).put("previous", cfg.pack))
                        return@launch
                    }
                    "invalid" -> { if (packNonce == m.optString("nonce")) packNonce = null; return@launch }
                    "save" -> {
                        val next = m.getJSONObject("prefs")
                        if (next.optString("pin") != cfg.prefs.optString("pin")) {
                            data.remove("previous")
                            data.put("pack", m.getJSONObject("pack"))
                        }
                        data.put("prefs", next)
                    }
                    "rollback", "verified" -> {
                        if (op == "verified") {
                            check(packNonce == m.optString("nonce"))
                        }
                        val next = if (op == "rollback") data.getJSONObject("previous") else m.getJSONObject("pack")
                        data.put("previous", cfg.pack).put("pack", next)
                        val history = data.optJSONArray("history") ?: JSONArray()
                        history.put(JSONObject().put("op", op).put("at", System.currentTimeMillis()).put("version", next.optLong("version")))
                        if (history.length() > 10) history.remove(0)
                        data.put("history", history)
                    }
                    else -> return@launch
                }
                packNonce = null
                data.put("hosts", m.getJSONArray("hosts")).put("allow", m.getJSONArray("allow"))
                val next = ShieldConfig(data)
                check(data.toString().length < 1500000)
                val editor = prefs.edit().putString("shield31Backup", cfg.data.toString()).putString("shield31", data.toString())
                if (next.prefs.optString("pin") != cfg.prefs.optString("pin")) editor.remove("lastPackCheck")
                if (op == "verified") editor.putLong("lastPackCheck", System.currentTimeMillis())
                editor.apply()
                shield.config = next
                shield.trim()
                if (next.memory == "eco") {
                    spareBitmap?.recycle()
                    spareBitmap = null
                }
                if (op == "save") {
                    hibernateBackgroundTabs()
                    scope.launch(Dispatchers.Default) { shield.warmProfile() }
                    for (t in allTabs()) t.tempAllowHost = null
                }
                shield.temporary = null
                activeTab?.let { enforceLiveCap(it) }
                syncDocumentStartShieldAll()
                if (op == "save") {
                    browser?.reload()
                    if (next.memory != cfg.memory || next.legacy != cfg.legacy) bootInk()
                }
                if (centerOpen) showDashboard("Settings applied")
            } catch (_: Exception) {
                if (centerOpen) engine.send(ink("shieldError").put("message", "Update or setting unavailable. Check your source and try again."))
            }
        }
    }

    private fun chooseShield() {
        val host = currentHost
        val id = epoch
        scope.launch {
            val numbers = if (browser == null) null else runCatching {
                JSONArray(js("(()=>{const s=window.__inkFortress?.stats;return [window.__inkOverlayCount||0,(window.__inkBlockedPopups||0)+(s?.popups||0),s?.redirects||0,s?.recovered||0]})()"))
            }.getOrNull()
            if (id != epoch || isFinishing) return@launch
            val text = fun(index: Int): Int = numbers?.optInt(index)?.coerceIn(0, 1000000) ?: 0
            val totalHeld = allTabs().sumOf { it.navigation.held }
            val totalPopups = allTabs().sumOf { it.navigation.popups }
            val box = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                val dp = resources.displayMetrics.density
                setPadding((24 * dp).toInt(), (12 * dp).toInt(), (24 * dp).toInt(), 0)
            }
            box.addView(TextView(this@MainActivity).apply {
                this.text = "This session · " + shield.blocked.get() + " requests blocked · " +
                    totalHeld + " redirects held · " + totalPopups + " windows intercepted\n" +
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
                isChecked = activeTab?.compatible == true
                visibility = if (host == null) View.GONE else View.VISIBLE
            }
            box.addView(compatible)
            AlertDialog.Builder(this@MainActivity).setTitle(if (shield.config.legacy) "Shield 3.0" else "Shield 3.1")
                .setNeutralButton("Dashboard") { _, _ -> showInk(true, true); shieldControl(JSONObject().put("op", "status")) }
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
                    hibernateBackgroundTabs()
                    scope.launch(Dispatchers.Default) { shield.warmProfile() }
                    syncDocumentStartShieldAll()
                    refreshShield()
                    if (::engine.isInitialized && !inkRetired) engine.send(ink("mode").put("mode", modeName()))
                    browser?.reload()
                }.show()
        }
    }

    private fun openSettingsDialog() {
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(40, 24, 40, 12) }
        val keyInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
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
            isChecked = host != null && activeTab?.paused == true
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
                        if (host != null && pause.isChecked != (activeTab?.paused == true)) {
                            prefs.edit().putBoolean("paused:$host", pause.isChecked).apply()
                            hibernateBackgroundTabs()
                            syncDocumentStartShieldAll()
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
        if (centerOpen && inkShown) {
            engine.view.evaluateJavascript("document.getElementById(\"close31\")?.click()", null)
            return
        }
        if (inkShown) {
            engine.view.evaluateJavascript("window.inkBack?.()") {
                if (it != "true" && !isDestroyed) finish()
            }
            return
        }
        val wv = browser
        if (wv != null && wv.canGoBack()) wv.goBack() else showInk(true, true)
    }

    override fun onPause() {
        if (!inkShown) activeTab?.webView?.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (!inkShown) activeTab?.webView?.onResume()
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (::shield.isInitialized) {
            shield.trim()
            if (level >= TRIM_MEMORY_RUNNING_LOW) {
                pressureUntil = SystemClock.elapsedRealtime() + when(shield.config.memory) {
                    "eco" -> 180000L
                    "performance" -> 30000L
                    else -> 90000L
                }
                hibernateBackgroundTabs(dropSavedState = true)
                spareBitmap?.recycle()
                spareBitmap = null
            }
        }
        if (level >= TRIM_MEMORY_UI_HIDDEN) {
            hibernateBackgroundTabs(dropSavedState = level >= TRIM_MEMORY_BACKGROUND)
            spareBitmap?.recycle()
            spareBitmap = null
        }
        if (level >= TRIM_MEMORY_BACKGROUND) {
            shield.dropPageData()
            if (inkShown) hibernateAllTabs(dropSavedState = true)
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
        for (tab in allTabs()) hibernateTab(tab, dropSavedState = true)
        groups.clear()
        if (::engine.isInitialized && !inkRetired) engine.destroy()
        spareBitmap?.recycle()
        activityCount--
        super.onDestroy()
    }
}