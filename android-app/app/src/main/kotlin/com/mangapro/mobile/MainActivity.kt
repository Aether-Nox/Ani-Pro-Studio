package com.mangapro.mobile

import com.mangapro.mobile.ReaderChrome.Glyph
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.Dialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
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
import androidx.activity.ComponentDialog
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.widget.doAfterTextChanged
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.*
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume


class PrivateReader : MainActivity()

open class MainActivity : AppCompatActivity() {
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
    private var showingProgress = false
    private lateinit var bar: LinearLayout
    private lateinit var readerStage: ReaderStageLayout
    private lateinit var contentFrame: FrameLayout
    private lateinit var emptyTabHint: TextView
    private lateinit var bottomStrip: BottomTabStrip
    private lateinit var engine: InkEngine
    private var inkRetired = false
    private val inkShown get() = ::engine.isInitialized && !inkRetired && engine.view.isShown
    private val pendingInkActions = ArrayDeque<() -> Unit>()
    private var pressureUntil = 0L

    private var inkShowHomeOnEnter = true
    private var skipNextSelectOnEnterReader = false

    internal fun trackDialog(dialog: Dialog) = nav.trackTransientDialog(dialog)

    private fun ensureInk() {
        cancelIdleInkRelease()
        if (::engine.isInitialized && !inkRetired) return
        inkRetired = false
        engine = InkEngine(this, inkChrome(), ::onInkRequest, profile)
        engine.view.setBackgroundColor(palette.paper)
        engine.view.visibility = View.GONE
        layout.addView(engine.view)
    }

    private fun deferInk(action: () -> Unit): Boolean {
        ensureInk()
        if (engine.ready) return false
        val id = epoch
        if (pendingInkActions.size >= 16) pendingInkActions.removeFirst()
        pendingInkActions.addLast { if (id == epoch && !isDestroyed) action() }
        return true
    }

    private var darkReader = false
    private var loaded = false
    private var hideOnScroll = false
    private var workersAttached = false
    private var videoView: View? = null
    private var videoExit: WebChromeClient.CustomViewCallback? = null
    private val pendingPopups = mutableSetOf<WebView>()
    private var homeArtJob: Job? = null
    private var homeArtView: ImageView? = null
    private var homeArtBitmap: Bitmap? = null
    private var idleInkJob: Job? = null

    private fun detachNativeHome() {
        homeArtJob?.cancel()
        homeArtJob = null
        homeArtView?.setImageDrawable(null)
        homeArtView = null
        homeArtBitmap?.let { if (!it.isRecycled) it.recycle() }
        homeArtBitmap = null
        startPage?.let { layout.removeView(it) }
        startPage = null
    }

    private fun cancelIdleInkRelease() {
        idleInkJob?.cancel()
        idleInkJob = null
    }

    private fun scheduleIdleInkRelease(immediate: Boolean = false) {
        cancelIdleInkRelease()
        if (!::engine.isInitialized || inkRetired) return
        val delayMs = if (immediate) 0L else when (if (::shield.isInitialized) shield.config.memory else "balanced") {
            "eco" -> 4000L
            "performance" -> 30000L
            else -> 12000L
        }
        idleInkJob = scope.launch {
            if (delayMs > 0L) delay(delayMs)
            if (isDestroyed || isFinishing || inkShown || centerOpen ||
                nav.currentSurface != SurfaceRoute.NativeHome ||
                pendingInkActions.isNotEmpty() || chooser != null || pendingExport != null ||
                packNonce != null || batch?.isCompleted == false || captionJob?.isCompleted == false
            ) return@launch
            if (!::engine.isInitialized || inkRetired || !engine.ready) return@launch
            val target = engine
            target.view.evaluateJavascript("window.inkIdleHome?.() ?? null") { raw ->
                if (isDestroyed || isFinishing || inkShown || centerOpen ||
                    nav.currentSurface != SurfaceRoute.NativeHome || target !== engine || inkRetired
                ) return@evaluateJavascript
                val address = runCatching { JSONArray("[$raw]").get(0) as? String }.getOrNull() ?: return@evaluateJavascript
                if (address.isNotEmpty()) return@evaluateJavascript
                val renderer = if (allTabs().none { it.isLive }) releasableRenderer(target.view) else null
                layout.removeView(target.view)
                target.destroy()
                inkRetired = true
                if (renderer != null) runCatching { renderer.terminate() }
            }
        }
    }

    private val nav: InkNavigationManager by lazy {
        InkNavigationManager(this, object : InkNavigationManager.Host {
            override val isPrivateMode get() = privateMode
            override val isEcoMode get() = ::shield.isInitialized && shield.config.memory == "eco"
            override val isDestroyedOrFinishing get() = isDestroyed || isFinishing
            override val hasVideoView get() = videoView != null
            override val isImmersiveReading get() = immersiveReading
            override val isUrlBarFocused get() = ::urlBar.isInitialized && urlBar.hasFocus()
            override val isInkShown get() = inkShown
            override val isInkReady get() = ::engine.isInitialized && !inkRetired && engine.ready
            override val isShieldCenterOpen get() = centerOpen
            override val canBrowserGoBack get() = browser?.canGoBack() == true
            override val activeTabOrigin get() = activeTab?.origin
            override val isActiveTabBlank get() = activeTab?.url.isNullOrEmpty()
            override val activeSurfaceView: View?
                get() = when (nav.currentSurface) {
                    SurfaceRoute.NativeHome -> startPage
                    SurfaceRoute.InkStudio, SurfaceRoute.ShieldDashboard ->
                        if (::engine.isInitialized && !inkRetired) engine.view else null
                    SurfaceRoute.Reader -> readerStage
                }

            override fun palette() = palette
            override fun exitVideo() = this@MainActivity.exitVideo()
            override fun clearUrlBarFocus() {
                urlBar.clearFocus()
                layout.requestFocus()
                getSystemService(InputMethodManager::class.java)
                    ?.hideSoftInputFromWindow(urlBar.windowToken, 0)
                showAddress(lastPage)
            }
            override fun exitImmersiveReading() = applyImmersiveReading(false)
            override fun browserGoBack() { browser?.goBack() }
            override fun dismissShieldCenterInWeb() {
                engine.view.evaluateJavascript("document.getElementById(\"close31\")?.click()", null)
            }
            override fun evaluateInkBack(onResult: (Boolean) -> Unit) {
                engine.view.evaluateJavascript("window.inkBack?.()") { raw ->
                    onResult(raw == "true")
                }
            }
            override fun tryReturnToParentTab(parentId: String): Boolean {
                val parent = allTabs().firstOrNull { it.id == parentId } ?: return false
                selectTab(parent)
                return true
            }
            override fun closeBlankActiveTab() {
                val tab = activeTab ?: return
                closeTab(tab, autoNavigate = false)
                activeTab = allTabs().maxByOrNull { it.lastUsedAt }
                if (activeTab == null) nav.onAllTabsClosed()
            }
            override fun hibernateActiveTabForBack() {
                val tab = activeTab ?: return
                remember(tab)
                scrollJob?.cancel()
                epoch++
                batch?.cancel()
                captionJob?.cancel()
                filtering?.cancel()
                hibernateTab(tab, dropSavedState = false)
                renderTabStrip()
            }
            override fun releaseIdleInkNow() = scheduleIdleInkRelease(immediate = true)

            override fun enterNativeHome(animate: Boolean) {
                if (immersiveReading) applyImmersiveReading(false)
                readerStage.visibility = View.GONE
                contentFrame.visibility = View.GONE
                bar.visibility = View.GONE
                bottomStrip.visibility = View.GONE
                if (::engine.isInitialized && !inkRetired) engine.view.visibility = View.GONE
                if (startPage == null) nativeHome()
                else startPage?.visibility = View.VISIBLE
                nav.animateSurfaceIn(startPage, animate)
            }
            override fun leaveNativeHome() = detachNativeHome()
            override fun enterInkStudio(animate: Boolean, fromShield: Boolean) {
                cancelIdleInkRelease()
                if (fromShield && ::engine.isInitialized && !inkRetired) {
                    engine.view.visibility = View.VISIBLE
                    engine.view.onResume()
                    syncBack()
                    return
                }
                val goHome = inkShowHomeOnEnter
                inkShowHomeOnEnter = true
                showInkRaw(show = true, home = goHome)
                nav.animateSurfaceIn(engine.view, animate)
            }
            override fun leaveInkStudio(scheduleIdleRelease: Boolean) {
                if (::engine.isInitialized && !inkRetired) {
                    engine.view.evaluateJavascript("document.querySelector('#pages video')?.pause()", null)
                    engine.view.onPause()
                    engine.view.visibility = View.GONE
                }
                if (scheduleIdleRelease) scheduleIdleInkRelease()
            }
            override fun enterShieldDashboard(animate: Boolean) {
                cancelIdleInkRelease()
                showInkRaw(show = true, home = true)
                nav.animateSurfaceIn(engine.view, animate)
                shieldControl(JSONObject().put("op", "status"))
            }
            override fun enterReader(animate: Boolean) {
                val already = skipNextSelectOnEnterReader
                skipNextSelectOnEnterReader = false
                showInkRaw(show = false, home = false, alreadySelected = already)
                nav.animateSurfaceIn(readerStage, animate)
            }
            override fun leaveReader() {
                activeTab?.webView?.onPause()
                readerStage.visibility = View.GONE
                contentFrame.visibility = View.GONE
            }

            override fun panelTitle(route: PanelRoute) = when (route) {
                PanelRoute.Settings -> "Settings"
                PanelRoute.Privacy -> "Privacy & data"
                PanelRoute.History -> "Reading history"
                PanelRoute.ClearData -> "Clear browsing data"
                PanelRoute.ClearOnExit -> "Clear on exit"
                PanelRoute.Downloads -> "Downloads"
                is PanelRoute.Overview -> if (route.recent) "Recent tabs" else if (privateMode) "Private tabs" else "Tabs"
                PanelRoute.RecentlyClosed -> "Recently closed"
                PanelRoute.ReadingTools -> "Reading"
            }

            override fun renderPanel(
                route: PanelRoute,
                body: LinearLayout,
                dialog: ComponentDialog
            ): (() -> Unit)? = when (route) {
                PanelRoute.Settings -> { buildSettingsPanel(body); null }
                PanelRoute.Privacy -> { buildPrivacyPanel(body); null }
                PanelRoute.History -> buildHistoryPanel(body)
                PanelRoute.ClearData -> { buildClearDataPanel(body); null }
                PanelRoute.ClearOnExit -> { buildClearOnExitPanel(body); null }
                PanelRoute.Downloads -> { buildDownloadsPanel(body); null }
                is PanelRoute.Overview -> { buildOverviewPanel(body, dialog, route.recent); null }
                PanelRoute.RecentlyClosed -> { buildRecentlyClosedPanel(body); null }
                PanelRoute.ReadingTools -> { buildReadingToolsPanel(body); null }
            }
        })
    }

    private fun syncBack() = nav.syncBack()
    private fun back() = nav.handleBack()

    private fun exitVideo() {
        val v = videoView ?: return
        videoView = null
        (v.parent as? android.view.ViewGroup)?.removeView(v)
        val callback = videoExit
        videoExit = null
        if (!immersiveReading) androidx.core.view.WindowCompat.getInsetsController(window, layout)
            .show(androidx.core.view.WindowInsetsCompat.Type.systemBars())
        callback?.onCustomViewHidden()
        syncBack()
    }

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

    private fun createTab(
        group: TabGroup = ensureDefaultGroup(),
        origin: TabOrigin = TabOrigin.NativeHome
    ): TabSession {
        if (allTabs().size >= TabPoolPolicy.MAX_TABS) {
            val victim = allTabs()
                .filter { it !== activeTab }
                .minWithOrNull(compareBy<TabSession> { it.pinned }.thenBy { it.lastUsedAt })
            if (victim != null) {
                closeTab(victim, autoNavigate = false)
                toast("Tab limit (${TabPoolPolicy.MAX_TABS}) reached; closed oldest tab")
            }
        }
        if (group !in groups) groups.add(group)
        val tab = TabSession(
            groupId = group.id,
            navigation = NavigationPolicy { it in suffixes }
        ).apply {
            this.origin = origin
        }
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
        tab.subframeHandlers.values.forEach { runCatching { it.remove() } }
        tab.resetSubframes()
        tab.docStartHandlers.forEach { runCatching { it.remove() } }
        tab.docStartHandlers.clear()
    }

    private fun hibernateTab(tab: TabSession, dropSavedState: Boolean = false, dead: Boolean = false) {
        val wv = tab.webView
        if (wv != null) {
            if (!dead) {
                if (dropSavedState) tab.scrollY = wv.scrollY else saveTabSnapshot(tab)
                removeTabScripts(tab)
                if (wv === browser) exitVideo()
            } else {
                tab.docStartHandlers.clear()
                tab.resetSubframes()
                tab.earlyHandler = null
                tab.earlyHost = null
            }
            if (::bottomStrip.isInitialized) bottomStrip.cancelTabMotion(tab)
            tab.webView = null
            tab.previewReady = false
            tab.faviconHost = null
            wv.disposeBrowser(dead)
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
        val live = allTabs().filter { it.isLive }
        val others = live.count { it !== keepTab }
        if (others == 0) return
        val cap = maxLiveWebViews()
        if (others + 1 <= cap) return
        val livePairs = live.map { it.id to it.lastUsedAt }
        val toEvict = TabPoolPolicy.evictionOrder(livePairs, keepTab.id, cap).toSet()
        if (toEvict.isEmpty()) return
        for (tab in allTabs()) {
            if (tab.id in toEvict) hibernateTab(tab)
        }
    }

    private fun ensureTabWebView(tab: TabSession): WebView {
        tab.webView?.let {
            if (tab === activeTab && it.parent == null) contentFrame.addView(it)
            return it
        }
        enforceLiveCap(tab)
        if (!workersAttached) {
            if (activityCount == 1) runCatching { cleanProfiles() }
            runCatching { WorkerShield.attach(shield, profile) }.onSuccess { workersAttached = true }
        }
        val wv = createBrowserWebView(tab).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            visibility = if (tab === activeTab && !inkShown) View.VISIBLE else View.GONE
            setBackgroundColor(palette.paper)
        }
        tab.webView = wv
        wv.setOnScrollChangeListener { _, _, y, _, old ->
            if (tab.webView === wv) tab.scrollY = y
            if (hideOnScroll && tab === activeTab && !inkShown && !immersiveReading && videoView == null && batch?.isActive != true) {
                if (!readerStage.isDragging) {
                    if (y <= 0) chromeVisible(true) else if (scrollJob?.isActive == true && y > old && !urlBar.hasFocus()) chromeVisible(false)
                }
            }
        }
        contentFrame.addView(wv)
        syncDocumentStartShieldForTab(tab)
        return wv
    }

    private var hiddenBars = false
    private var hideOffset = 0f
    private var chromeAnimator: android.animation.ValueAnimator? = null
    private var placeholder: View? = null
    private fun hidePlaceholder() {
        placeholder?.let { contentFrame.removeView(it) }
        placeholder = null
    }
    private fun waitingForPage() {
        hidePlaceholder()
        val c = palette
        val rows = col()
        rows.setPadding(c.dp(24), c.dp(28), c.dp(24), 0)
        rows.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        for ((width, height) in listOf(76 to 8, 210 to 18, -1 to 162, 164 to 10)) {
            val strip = View(this).apply { background = c.tile(c.border, 10) }
            rows.addView(strip, LinearLayout.LayoutParams(if (width < 0) -1 else c.dp(width), c.dp(height)).apply { bottomMargin = c.dp(16) })
        }
        rows.setBackgroundColor(c.paper)
        placeholder = rows
        contentFrame.addView(rows, FrameLayout.LayoutParams(-1, -1))
        rows.postDelayed({ if (placeholder === rows) hidePlaceholder() }, 1100)
    }

    private fun topBarHeight(): Float =
        bar.height.takeIf { it > 0 }?.toFloat() ?: 0f

    private fun bottomTravelDistance(): Float {
        val h = bottomStrip.height.takeIf { it > 0 } ?: return 0f
        val lp = bottomStrip.layoutParams as? FrameLayout.LayoutParams
        return (h + (lp?.bottomMargin ?: 0)).toFloat()
    }

    private fun bottomReservedHeight(): Int {
        val h = bottomStrip.height.takeIf { it > 0 } ?: return 0
        val lp = bottomStrip.layoutParams as? FrameLayout.LayoutParams
        return h + (lp?.topMargin ?: 0) + (lp?.bottomMargin ?: 0)
    }

    private fun syncReaderLayout() {
        if (!::contentFrame.isInitialized || !::bar.isInitialized || !::bottomStrip.isInitialized || !::readerStage.isInitialized) return
        val lp = contentFrame.layoutParams as? FrameLayout.LayoutParams ?: return
        val topH = bar.height
        val botH = bottomReservedHeight()

        if (immersiveReading) {
            if (lp.topMargin != 0 || lp.bottomMargin != 0) {
                lp.topMargin = 0
                lp.bottomMargin = 0
                contentFrame.layoutParams = lp
            }
            contentFrame.translationY = 0f
            return
        }

        if (hideOnScroll) {
            if (lp.topMargin != 0 || lp.bottomMargin != 0) {
                lp.topMargin = 0
                lp.bottomMargin = 0
                contentFrame.layoutParams = lp
            }
            applyChromeOffset(hideOffset.coerceIn(0f, topH.toFloat()))
        } else {
            chromeAnimator?.cancel()
            hideOffset = 0f
            hiddenBars = false
            bar.translationY = 0f
            bar.alpha = 1f
            if (readerStage.visibility == View.VISIBLE) bar.visibility = View.VISIBLE
            bottomStrip.translationY = 0f
            bottomStrip.alpha = 1f
            if (readerStage.visibility == View.VISIBLE) bottomStrip.visibility = View.VISIBLE
            contentFrame.translationY = 0f
            if (lp.topMargin != topH || lp.bottomMargin != botH) {
                lp.topMargin = topH
                lp.bottomMargin = botH
                contentFrame.layoutParams = lp
            }
        }
    }

    private fun applyChromeOffset(offset: Float) {
        val maxHide = topBarHeight()
        if (maxHide <= 0f) return
        val clamped = offset.coerceIn(0f, maxHide)
        hideOffset = clamped
        val progress = clamped / maxHide
        hiddenBars = progress >= 0.99f

        bar.translationY = -clamped
        bottomStrip.translationY = bottomTravelDistance() * progress
        contentFrame.translationY = maxHide - clamped

        val fullyHidden = progress >= 0.999f
        if (!immersiveReading && readerStage.visibility == View.VISIBLE) {
            val vis = if (fullyHidden) View.INVISIBLE else View.VISIBLE
            if (bar.visibility != vis) bar.visibility = vis
            if (bottomStrip.visibility != vis) bottomStrip.visibility = vis
        }
    }

    private fun snapChrome(vy: Float) {
        val maxHide = topBarHeight()
        if (maxHide <= 0f) return
        val minFling = android.view.ViewConfiguration.get(this).scaledMinimumFlingVelocity.toFloat()
        val hide = when {
            vy < -minFling -> true
            vy > minFling -> false
            else -> hideOffset >= maxHide * 0.5f
        }
        animateChromeTo(!hide)
    }

    private fun animateChromeTo(show: Boolean) {
        if (!hideOnScroll || immersiveReading) return
        val maxHide = topBarHeight()
        if (maxHide <= 0f || readerStage.visibility != View.VISIBLE) {
            chromeAnimator?.cancel()
            hideOffset = if (show) 0f else maxHide
            hiddenBars = !show
            if (maxHide > 0f) applyChromeOffset(hideOffset)
            return
        }
        val target = if (show) 0f else maxHide
        if (kotlin.math.abs(hideOffset - target) < 0.5f) {
            applyChromeOffset(target)
            return
        }
        chromeAnimator?.cancel()
        val remaining = kotlin.math.abs(target - hideOffset) / maxHide
        val durationMs = (100L + (110f * remaining).toLong()).coerceIn(90L, 210L)
        chromeAnimator = android.animation.ValueAnimator.ofFloat(hideOffset, target).apply {
            duration = durationMs
            interpolator = android.view.animation.DecelerateInterpolator()
            addUpdateListener { applyChromeOffset(it.animatedValue as Float) }
            start()
        }
    }

    private fun chromeVisible(show: Boolean, animate: Boolean = true) {
        if (immersiveReading) return
        if (!hideOnScroll) {
            syncReaderLayout()
            return
        }
        if (!animate || readerStage.visibility != View.VISIBLE) {
            chromeAnimator?.cancel()
            val maxHide = topBarHeight()
            hideOffset = if (show) 0f else maxHide
            hiddenBars = !show
            if (maxHide > 0f) applyChromeOffset(hideOffset)
            return
        }
        animateChromeTo(show)
    }

    private fun applyImmersiveReading(enabled: Boolean) {
        immersiveReading = enabled
        chromeAnimator?.cancel()
        val bars = androidx.core.view.WindowCompat.getInsetsController(window, layout)
        if (enabled) {
            hideOffset = topBarHeight()
            hiddenBars = true
            bar.visibility = View.GONE
            bottomStrip.visibility = View.GONE
            bars.hide(androidx.core.view.WindowInsetsCompat.Type.systemBars())
        } else {
            hideOffset = 0f
            hiddenBars = false
            bar.translationY = 0f
            bar.alpha = 1f
            bar.visibility = View.VISIBLE
            bottomStrip.translationY = 0f
            bottomStrip.alpha = 1f
            bottomStrip.visibility = View.VISIBLE
            bars.show(androidx.core.view.WindowInsetsCompat.Type.systemBars())
        }
        syncReaderLayout()
    }

    private inner class ReaderStageLayout(context: Context) : FrameLayout(context) {
        private val touchSlop = android.view.ViewConfiguration.get(context).scaledTouchSlop.toFloat()
        private val maxFlingVelocity = android.view.ViewConfiguration.get(context).scaledMaximumFlingVelocity.toFloat()
        private var velocityTracker: android.view.VelocityTracker? = null

        private var downX = 0f
        private var downY = 0f
        private var lastY = 0f
        private var ignoreGesture = true
        private var axisDecided = false
        private var trackingVertical = false
        var isDragging = false
            private set

        override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
            val wv = browser
            val active = hideOnScroll &&
                !inkShown &&
                !immersiveReading &&
                videoView == null &&
                batch?.isActive != true &&
                !urlBar.hasFocus() &&
                emptyTabHint.visibility != View.VISIBLE &&
                wv != null &&
                wv.isShown

            if (!active) {
                recycleTracker()
                isDragging = false
                ignoreGesture = true
                return super.dispatchTouchEvent(ev)
            }

            when (ev.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    recycleTracker()
                    val hitTop = bar.visibility == View.VISIBLE && ev.y <= bar.bottom + bar.translationY
                    val hitBottom = bottomStrip.visibility == View.VISIBLE && ev.y >= bottomStrip.top + bottomStrip.translationY
                    ignoreGesture = hitTop || hitBottom
                    axisDecided = false
                    trackingVertical = false
                    isDragging = false
                    downX = ev.x
                    downY = ev.y
                    lastY = ev.y
                    if (!ignoreGesture) {
                        velocityTracker = android.view.VelocityTracker.obtain().apply { addMovement(ev) }
                    }
                }

                MotionEvent.ACTION_POINTER_DOWN -> {
                    if (trackingVertical) {
                        isDragging = false
                        trackingVertical = false
                        snapChrome(0f)
                    }
                    ignoreGesture = true
                    recycleTracker()
                }

                MotionEvent.ACTION_MOVE -> {
                    if (!ignoreGesture) {
                        velocityTracker?.addMovement(ev)
                        val dx = ev.x - downX
                        val dyFromDown = ev.y - downY

                        if (!axisDecided) {
                            if (kotlin.math.abs(dx) > touchSlop || kotlin.math.abs(dyFromDown) > touchSlop) {
                                axisDecided = true
                                trackingVertical = kotlin.math.abs(dyFromDown) > kotlin.math.abs(dx) * 1.15f
                                isDragging = trackingVertical
                                if (trackingVertical) chromeAnimator?.cancel()
                                lastY = ev.y
                            }
                        } else if (trackingVertical) {
                            val dy = ev.y - lastY
                            lastY = ev.y

                            val maxHide = topBarHeight()
                            val next = (hideOffset - dy).coerceIn(0f, maxHide)
                            if (next != hideOffset && (wv.canScrollVertically(1) ||
                                ((dy >= 0f || hideOffset > 0f) && wv.canScrollVertically(-1)))) {
                                applyChromeOffset(next)
                            }
                        }
                    }
                }

                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    if (!ignoreGesture && trackingVertical) {
                        var vy = 0f
                        if (ev.actionMasked == MotionEvent.ACTION_UP) {
                            velocityTracker?.apply {
                                addMovement(ev)
                                computeCurrentVelocity(1000, maxFlingVelocity)
                                vy = yVelocity
                            }
                        }
                        isDragging = false
                        trackingVertical = false
                        if (!wv.canScrollVertically(1) && !wv.canScrollVertically(-1)) animateChromeTo(true)
                        else snapChrome(if (ev.actionMasked == MotionEvent.ACTION_UP) vy else 0f)

                        // WebView receives the full gesture below and handles its own fling.
                    } else {
                        isDragging = false
                    }
                    ignoreGesture = true
                    recycleTracker()
                }
            }
            return super.dispatchTouchEvent(ev)
        }

        private fun recycleTracker() {
            velocityTracker?.recycle()
            velocityTracker = null
        }
    }

    private fun selectTab(tab: TabSession, focusUrlIfBlank: Boolean = false) {
        hidePlaceholder()
        if (!immersiveReading) chromeVisible(true)
        val prev = activeTab
        if (prev !== tab) {
            remember(prev); thumbnail(prev); scrollJob?.cancel()
            epoch++
            batch?.cancel()
            captionJob?.cancel()
            filtering?.cancel()
            if (prev != null) {
                prev.webView?.evaluateJavascript("window.__mpReader?.finish()", null)
                prev.webView?.let { view ->
                    view.animate().cancel()
                    view.translationX = 0f
                    view.alpha = 1f
                    view.onPause()
                    view.visibility = View.GONE
                    // Let Chromium release compositor resources without discarding the tab.
                    contentFrame.removeView(view)
                }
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
            loading.progress = 0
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
            if (prev != null && prev !== tab) {
                wv.translationX = palette.dp(22).toFloat() * (if (allTabs().indexOf(tab) > allTabs().indexOf(prev)) 1 else -1)
                wv.animate().translationX(0f).setDuration(150).start()
            }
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

    private fun releasableRenderer(view: WebView?): androidx.webkit.WebViewRenderProcess? {
        if (view == null || shield.config.legacy || activityCount != 1 || popupViews != 0) return null
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_VIEW_RENDERER_TERMINATE) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.GET_WEB_VIEW_RENDERER)) return null
        return runCatching { WebViewCompat.getWebViewRenderProcess(view) }.getOrNull()
    }

    // A fresh home is safe only after the last tab has gone and both sides
    // of the private port agree that Ink is idle. Never terminate a shared renderer.
    private fun finishReaderSession() {
        if (privateMode && allTabs().isEmpty()) { finish(); return }
        if (activeTab != null || allTabs().isNotEmpty()) { lastRenderer = null; return }
        nav.onAllTabsClosed()
        shield.temporary = null
        shield.compatible = false
        shield.pausedHost = null
        emptyTabHint.visibility = View.GONE
        renderTabStrip()
        val id = epoch
        fun current() = !isDestroyed && !isFinishing && activeTab == null && epoch == id
        fun canRelease() = current() && !inkShown && !centerOpen && pendingInkActions.isEmpty() &&
            chooser == null && pendingExport == null && packNonce == null &&
            batch?.isCompleted != false && captionJob?.isCompleted != false
        val reader = lastRenderer
        lastRenderer = null
        if (!::engine.isInitialized || inkRetired) {
            fun returnHome() {
                if (!current()) return
                bar.visibility = View.GONE
                bottomStrip.visibility = View.GONE
                contentFrame.visibility = View.GONE
                readerStage.visibility = View.GONE
                nativeHome()
                nav.resetSurface(SurfaceRoute.NativeHome)
            }
            // Direct shared URL launch, without a workspace. All site views are gone.
            if (reader != null && canRelease() && activityCount == 1 && popupViews == 0 &&
                runCatching { reader.terminate() }.getOrDefault(false)) {
                layout.postDelayed({ returnHome() }, 100)
            } else returnHome()
            return
        }
        fun openInkHomeFallback() {
            showInkRaw(true, true)
            nav.resetSurface(SurfaceRoute.InkStudio, baseStack = listOf(SurfaceRoute.NativeHome))
        }
        if (!canRelease() || !engine.ready || releasableRenderer(engine.view) == null) {
            openInkHomeFallback()
            return
        }
        val target = engine
        var settled = false
        val timeout = Runnable {
            if (!settled && current()) {
                settled = true
                openInkHomeFallback()
            }
        }
        layout.postDelayed(timeout, 250)
        target.view.evaluateJavascript("window.inkIdleHome?.() ?? null") { raw ->
            if (settled || !current()) return@evaluateJavascript
            settled = true
            layout.removeCallbacks(timeout)
            val address = runCatching { JSONArray("[$raw]").get(0) as? String }.getOrNull()
            val renderer = if (target === engine && !inkRetired) releasableRenderer(target.view) else null
            if (address == null || renderer == null || !canRelease() || !target.ready) {
                openInkHomeFallback()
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
                    openInkHomeFallback()
                    if (address.isNotEmpty()) {
                        pendingInkActions.addLast {
                            if (current()) engine.send(ink("address").put("text", address))
                        }
                    }
                }
            }, 100)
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
        remember(tab)
        if (tab.url.startsWith("https://") && tab.url.length < 4096) {
            closed.addLast(Visit(tab.url, tab.title, tab.scrollY))
            if (closed.size > 10) closed.removeFirst()
        }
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
            inkDialog().setTitle("Close all ${allTabs().size} tabs?")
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

    private var stripPending = false
    private val drawTabs = Runnable {
        stripPending = false
        if (!isDestroyed) bottomStrip.render(activeGroup, activeTab, allTabs().size)
    }

    private fun renderTabStrip() {
        if (!::bottomStrip.isInitialized) return
        syncBack()
        // Navigation, title and Shield callbacks often arrive in the same frame.
        if (stripPending) return
        stripPending = true
        bottomStrip.postOnAnimation(drawTabs)
    }

    // Overlap provider initialization with the filter load for external links.
    // Opening the native library should still allocate no WebView.
    @androidx.annotation.OptIn(WebViewCompat.ExperimentalAsyncStartUp::class)
    private fun startProvider(): Deferred<Unit>? {
        val target = when (intent.action) {
            Intent.ACTION_VIEW -> intent.dataString
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            else -> null
        }
        if (NavigationPolicy.externalUrl(target) == null) return null
        val ready = CompletableDeferred<Unit>()
        val config = androidx.webkit.WebViewStartUpConfig.Builder(Dispatchers.IO.asExecutor()).build()
        runCatching {
            WebViewCompat.startUpWebView(applicationContext, config) { ready.complete(Unit) }
        }.onFailure { ready.complete(Unit) }
        return ready
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        activityCount++
        if (privateMode) {
            window.addFlags(8192)
            window.decorView.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        }
        onBackPressedDispatcher.addCallback(this, nav.backCallback)
        val provider = startProvider()
        scope.launch {
            val cfg = withContext(Dispatchers.IO) {
                vault
                Haptics.mode(this@MainActivity)
                ShieldConfig.read(prefs)
            }
            if (!isFinishing && !isDestroyed) initializeReader(cfg, provider)
        }
    }

    private fun initializeReader(cfg: ShieldConfig, provider: Deferred<Unit>?) {
        hideOnScroll = prefs.getBoolean("autoHide", false)
        shield = AdBlockEngine(applicationContext)
        shield.config = cfg
        shield.enabled = prefs.getBoolean("enabled", true)
        shield.proMode = prefs.getBoolean("pro", true)
        shield.fortress = shield.proMode && prefs.getBoolean("fortress", false)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            isFocusableInTouchMode = true
        }
        androidx.core.view.ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(
                androidx.core.view.WindowInsetsCompat.Type.systemBars() or
                    androidx.core.view.WindowInsetsCompat.Type.displayCutout() or
                    androidx.core.view.WindowInsetsCompat.Type.ime()
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        val style = ReaderChrome(this, prefs.getBoolean("readerDark", false))
        bar = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val row = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            setPadding(style.dp(3), style.dp(4), style.dp(3), style.dp(4))
        }
        bar.addView(row)
        loading = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            isIndeterminate = false
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        bar.addView(loading, LinearLayout.LayoutParams(-1, style.dp(2)))
        addressFrame = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, style.dp(44), 1f)
        }
        urlBar = EditText(this).apply {
            hint = "Search or address"
            textSize = 14f
            setSelectAllOnFocus(true)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setSingleLine(true)
            background = null
            setPadding(style.dp(12), 0, style.dp(4), 0)
            imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
            layoutParams = LinearLayout.LayoutParams(0, -1, 1f)
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) { loadInput(text.toString()); true } else false
            }
        }
        shieldBtn = Button(this).apply {
            text = modeName()
            setSingleLine(true)
            isAllCaps = false
            typeface = InkFonts.meta(context)
            textSize = 11f
            minWidth = 0
            minimumWidth = 0
            minHeight = 0
            minimumHeight = 0
            stateListAnimator = null
            setPadding(style.dp(7), 0, style.dp(12), 0)
            compoundDrawablePadding = style.dp(3)
            layoutParams = LinearLayout.LayoutParams(-2, -1)
            setOnClickListener { chooseShield() }
        }
        addressFrame.addView(urlBar)
        addressFrame.addView(shieldBtn)
        translateBtn = Button(this).apply {
            contentDescription = "Translate full chapter, visible panels or stop"
            setOnClickListener {
                if (batch?.isActive == true) { batch?.cancel(); toast("Translation stopped") }
                else if (browser == null) toast("Open a webpage first")
                else ReaderChrome(this@MainActivity, darkReader).sheet(
                    "Translate", "INK   /   V18",
                    listOf(
                        "Translate full chapter" to Glyph.TRANSLATE,
                        "Translate visible panels" to Glyph.AREA,
                        "Import loaded pages into Ink" to Glyph.PAGES
                    )
                ) { choice ->
                    when (choice) {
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
            setOnClickListener { batch?.cancel(); if (privateMode) overview() else showInk(true, true) }
        }
        row.addView(homeBtn)
        row.addView(addressFrame)
        row.addView(translateBtn)
        row.addView(settingsBtn)
        urlBar.setOnFocusChangeListener { _, focused ->
            android.transition.TransitionManager.beginDelayedTransition(
                addressFrame.parent as android.view.ViewGroup,
                android.transition.AutoTransition().apply { duration = 160 }
            )
            shieldBtn.visibility = if (focused) View.GONE else View.VISIBLE
            if (focused) {
                showingProgress = false
                urlBar.setText(lastPage.orEmpty())
                urlBar.selectAll()
            } else if (!focused && !showingProgress) showAddress(lastPage)
            syncBack()
        }

        emptyTabHint = TextView(this).apply {
            text = "Search or enter a website above"
            textSize = 15f
            setPadding(style.dp(16), 0, style.dp(16), 0)
            setOnClickListener {
                urlBar.requestFocus()
                getSystemService(InputMethodManager::class.java)?.showSoftInput(urlBar, InputMethodManager.SHOW_IMPLICIT)
            }
            gravity = Gravity.CENTER
            visibility = View.GONE
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        contentFrame = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            addView(emptyTabHint)
        }

        bottomStrip = BottomTabStrip(
            context = this,
            onGroupClick = { openGroupManagerDialog() },
            onSelectTab = { tab ->
                if (tab !== activeTab) selectTab(tab)
            },
            onCloseTab = { tab -> closeTab(tab) },
            onTabLongPress = { tab -> openTabActionsDialog(tab) },
            onNewTab = {
                val origin = activeTab?.let { TabOrigin.ParentTab(it.id) } ?: TabOrigin.NativeHome
                val tab = createTab(ensureDefaultGroup(), origin = origin)
                selectTab(tab, focusUrlIfBlank = true)
            },
            onOverviewClick = { overview() },
            back = { browser?.goBack() },
            forward = { browser?.goForward() },
            recent = { overview(true) }
        )

        bottomStrip.layoutDirection = if (prefs.getBoolean("leftHand", false)) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
        bar.elevation = style.dp(4).toFloat()
        readerStage = ReaderStageLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
            clipChildren = true
            clipToPadding = true
            visibility = View.GONE
            addView(contentFrame)
            addView(bar, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.TOP
            ))
            addView(bottomStrip, FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM
            ).apply {
                setMargins(style.dp(8), style.dp(4), style.dp(8), style.dp(6))
            })
        }
        bar.addOnLayoutChangeListener { _, _, top, _, bottom, _, oldTop, _, oldBottom ->
            if ((bottom - top) != (oldBottom - oldTop)) readerStage.post { syncReaderLayout() }
        }
        bottomStrip.addOnLayoutChangeListener { _, _, top, _, bottom, _, oldTop, _, oldBottom ->
            if ((bottom - top) != (oldBottom - oldTop)) readerStage.post { syncReaderLayout() }
        }
        // Measure the toolbar and final viewport while Chromium is starting.
        if (provider != null) readerStage.visibility = View.VISIBLE
        root.addView(readerStage)
        layout = root
        setContentView(root)
        updateAppearance(prefs.getBoolean("readerDark", false))

        val direct = when (intent.action) {
            Intent.ACTION_VIEW -> intent.dataString
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            else -> null
        }
        if (intent.action == Intent.ACTION_MAIN || intent.action == null) {
            readerStage.visibility = View.GONE
            nativeHome()
            nav.resetSurface(SurfaceRoute.NativeHome)
        } else if (direct == null || !(direct.startsWith("https://") || direct.startsWith("http://"))) {
            showInkRaw(true)
            nav.resetSurface(SurfaceRoute.InkStudio, baseStack = listOf(SurfaceRoute.NativeHome))
        }
        urlBar.isEnabled = false
        scope.launch {
            val loaded = withContext(Dispatchers.IO) {
                runCatching {
                    shield.loadDomains()
                    suffixes
                    readerOverlayJs
                    shield.playerJs
                    shield.pageJs
                    shield.defuseJs
                    if (shield.config.memory == "performance") shield.modernJs
                    if (shield.fortress && shield.config.legacy) shield.fortressJs
                }.isSuccess
            }
            if (provider != null) withTimeoutOrNull(1200) { provider.await() }
            if (!loaded) toast("Filters unavailable. Browsing without protection.")
            else syncDocumentStartShieldAll()
            urlBar.isEnabled = true
            refreshShield()
            this@MainActivity.loaded = true
            if (::engine.isInitialized && !inkRetired) engine.send(ink("mode").put("mode", modeName()))
            queued?.let { loadInput(it); queued = null } ?: handleIntent(intent)
            if (activeTab == null && !inkShown && startPage == null) {
                showInkRaw(true)
                nav.resetSurface(SurfaceRoute.InkStudio, baseStack = listOf(SurfaceRoute.NativeHome))
            }
        }
    }

    private fun openGroupManagerDialog(fromOverview: Boolean = false) {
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
        var acted = false
        inkDialog()
            .setTitle("Tab Groups (${allTabs().size}/${TabPoolPolicy.MAX_TABS} · max ${maxLiveWebViews()} live)")
            .setItems(items.toTypedArray()) { _, which ->
                acted = true
                nav.closeAllPanels()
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
            .setOnDismissListener {
                if (fromOverview && !acted) nav.resumeSuspendedPanel()
            }
            .show()
    }

    private fun openTabActionsDialog(tab: TabSession, fromOverview: Boolean = false) {
        val actions = mutableListOf<Pair<String, () -> Unit>>()
        actions.add((if (tab.pinned) "Unpin" else "Pin") to {
            tab.pinned = !tab.pinned
            if (fromOverview) nav.resumeSuspendedPanel() else renderTabStrip()
        })
        if (tab !== activeTab && tab.isLive) {
            actions.add("Hibernate tab (free RAM)" to {
                nav.closeAllPanels()
                hibernateTab(tab)
                renderTabStrip()
                toast("Tab hibernated")
            })
        }
        if (groups.size > 1) {
            actions.add("Move to another group" to {
                nav.closeAllPanels()
                promptMoveTabToGroup(tab)
            })
        }
        actions.add("Move to new group" to {
            nav.closeAllPanels()
            promptCreateGroup(moveTab = tab)
        })
        if (tab.url.startsWith("https://")) {
            actions.add("Duplicate in this group" to {
                nav.closeAllPanels()
                val grp = groups.firstOrNull { it.id == tab.groupId } ?: ensureDefaultGroup()
                val copy = createTab(grp, origin = TabOrigin.ParentTab(tab.id))
                selectTab(copy)
                loadInTab(copy, tab.url)
            })
        }
        actions.add("Close tab" to {
            nav.closeAllPanels()
            closeTab(tab)
        })

        var acted = false
        inkDialog()
            .setTitle(tab.shortLabel())
            .setItems(actions.map { it.first }.toTypedArray()) { _, i ->
                acted = true
                actions[i].second()
            }
            .setNegativeButton("Cancel", null)
            .setOnDismissListener {
                if (fromOverview && !acted) nav.resumeSuspendedPanel()
            }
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
        inkDialog()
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
                    val origin = activeTab?.let { TabOrigin.ParentTab(it.id) } ?: TabOrigin.NativeHome
                    val tab = createTab(created, origin = origin)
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
        inkDialog()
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
        inkDialog()
            .setTitle("Group color")
            .setItems(names) { _, idx ->
                group.color = TabPoolPolicy.GROUP_COLORS[idx]
                renderTabStrip()
            }.show()
    }

    private fun promptMoveTabToGroup(tab: TabSession) {
        val targets = groups.filter { it.id != tab.groupId }
        if (targets.isEmpty()) return
        inkDialog()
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
        val origin = activeTab?.let { TabOrigin.ParentTab(it.id) } ?: TabOrigin.NativeHome
        val tab = createTab(group, origin = origin)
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
        inkDialog()
            .setTitle(hostLabel)
            .setItems(options) { _, which ->
                when (which) {
                    0 -> loadInput(url, openInNewTab = true, origin = TabOrigin.ParentTab(tab.id))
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
                        val next = createTab(created, origin = TabOrigin.ParentTab(tab.id))
                        val wasInk = inkShown
                        selectTab(next)
                        if (wasInk || readerStage.visibility != View.VISIBLE) showInk(false, alreadySelected = true)
                        loadInTab(next, url)
                    }
                    3 -> {
                        val cm = getSystemService(ClipboardManager::class.java)
                        cm?.setPrimaryClip(ClipData.newPlainText("Link", url))
                        toast("✓  Link copied")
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
        setBackgroundColor(palette.paper)
        profile?.let { WebViewCompat.setProfile(this, it) }
        if (privateMode) importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        setDownloadListener { url, _, _, _, _ ->
            val dest = Uri.parse(url)
            if (privateMode || dest.scheme != "https" || dest.host == null || dest.userInfo != null) toast("Only regular HTTPS downloads are supported")
            else inkDialog().setTitle("Download from " + dest.host + "?").setMessage("The system will save this file to Downloads.")
                .setNegativeButton("Cancel", null).setPositiveButton("Save") { _, _ ->
                    runCatching {
                        val name = dest.lastPathSegment.orEmpty().replace(Regex("[^a-zA-Z0-9_.-]"), "_").takeLast(96).trim('.').ifBlank { "download" }
                        val req = android.app.DownloadManager.Request(dest).setTitle(name).setAllowedOverMetered(true)
                            .setDestinationInExternalPublicDir(android.os.Environment.DIRECTORY_DOWNLOADS, name)
                        getSystemService(android.app.DownloadManager::class.java).enqueue(req)
                        toast("Download queued")
                    }.onFailure { toast("Download unavailable") }
                }.show()
        }
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = true
            setSupportMultipleWindows(true)
            javaScriptCanOpenWindowsAutomatically = false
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
            override fun onReceivedIcon(view: WebView?, icon: Bitmap?) {
                if (view == null || view !== tab.webView || icon == null || icon.isRecycled) return
                val current = view.url?.let { Uri.parse(it).host?.lowercase() } ?: return
                if (tab.host != current) return
                tab.faviconHost = current
                bottomStrip.notifyFaviconChanged(tab, icon)
            }
            override fun onShowCustomView(view: View, callback: CustomViewCallback) {
                if (tab !== activeTab || videoView != null || inkShown) { callback.onCustomViewHidden(); return }
                videoView = view; videoExit = callback
                (window.decorView as android.view.ViewGroup).addView(view, android.view.ViewGroup.LayoutParams(-1, -1))
                androidx.core.view.WindowCompat.getInsetsController(window, layout).hide(androidx.core.view.WindowInsetsCompat.Type.systemBars())
                syncBack()
            }
            override fun onHideCustomView() = exitVideo()
            override fun onProgressChanged(view: WebView?, value: Int) {
                if (view != null && view === browser) loading.progress = if (value < 100) value else 0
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
                profile?.let { WebViewCompat.setProfile(child, it) }
                popupViews++
                pendingPopups.add(child)
                child.settings.apply { allowContentAccess = false; allowFileAccess = false }
                var closed = false
                val popupTrap = Regex(
                    """(?:^|[./_-])(?:popunder|popads?|adclick|clickunder|adserver|adredirect|adsterra|doubleclick|go2offer)(?:[./_-]|$)""",
                    RegexOption.IGNORE_CASE
                )
                fun closeChild() {
                    if (closed || !pendingPopups.remove(child)) return
                    closed = true
                    popupViews--
                    child.disposeBrowser()
                }
                child.webViewClient = object : WebViewClient() {
                    override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                        if (!closed && pendingPopups.remove(v)) { closed = true; popupViews--; v.disposeBrowser(dead = true) }
                        return true
                    }
                    override fun shouldOverrideUrlLoading(v: WebView, req: WebResourceRequest): Boolean {
                        val uri = req.url
                        val targetUrl = uri.toString()
                        val targetHost = uri.host.orEmpty().lowercase()
                        val targetPath = uri.path.orEmpty()
                        val decodedPath = runCatching { java.net.URLDecoder.decode(targetPath, "UTF-8") }.getOrDefault(targetPath)
                        val blockedAd = shieldOn && (
                            shield.isBlockedMainFrame(
                                url = targetUrl,
                                pageHost = tab.host,
                                isPaused = tab.paused,
                                isStrict = shield.fortress && !tab.compatible,
                                isTempAllow = tab.tempAllowHost == tab.host
                            ) ||
                                (!shield.config.off(tab.host, "player") && PlayerNetwork.isAdHost(targetHost, targetPath)) ||
                                (!shield.config.off(tab.host, "popup") &&
                                    (popupTrap.containsMatchIn(targetHost + targetPath) || popupTrap.containsMatchIn(targetHost + decodedPath)))
                            )
                        if (tab === activeTab && tab.webView === view && !isDestroyed && !inkShown && !closed && !blockedAd && !tab.popupDialogOpen && req.isForMainFrame &&
                            uri.scheme in setOf("http", "https") && uri.host != null && uri.userInfo == null
                        ) {
                            tab.popupDialogOpen = true
                            inkDialog()
                                .setTitle("Open link?")
                                .setMessage(uri.host)
                                .setNegativeButton("Cancel", null)
                                .setNeutralButton("This tab") { _, _ -> loadInput(targetUrl, openInNewTab = false) }
                                .setPositiveButton("New tab") { _, _ -> loadInput(targetUrl, openInNewTab = true, origin = TabOrigin.ParentTab(tab.id)) }
                                .setOnDismissListener { tab.popupDialogOpen = false }
                                .show()
                        }
                        child.post { closeChild() }
                        return true
                    }
                }
                transport.webView = child
                resultMsg.sendToTarget()
                layout.postDelayed({ closeChild() }, 5000)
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

                val shieldActive = shield.ready && shield.enabled && !tab.paused && tab.tempAllowHost != tab.host

                if (request.isForMainFrame) {
                    val toHost = u.host.orEmpty().lowercase()
                    val external = tab.navigation.isExternal(tab.host, toHost)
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

                    // 3. Preserve genuine external taps and never replay POST requests.
                    if (shieldActive && request.method == "GET" && !shield.config.off(tab.host, "navigation") && external && !request.hasGesture() && (tab.popupDialogOpen || now < tab.popupGuardUntil)) {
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
                } else if (shieldActive) {
                    // Block cross-origin ad/popunder redirects inside embedded player iframes.
                    val toHost = u.host.orEmpty().lowercase()
                    val toPath = u.path.orEmpty()
                    if (shield.isBlockedMainFrame(
                            url = u.toString(),
                            pageHost = tab.host,
                            isPaused = tab.paused,
                            isStrict = shield.fortress && !tab.compatible,
                            isTempAllow = tab.tempAllowHost == tab.host
                        ) || (!shield.config.off(tab.host, "player") && PlayerNetwork.isAdHost(toHost, toPath))
                    ) {
                        return true
                    }
                }
                return false
            }

            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val reqUri = request?.url ?: return null
                val u = reqUri.toString()
                if (reqUri.host.equals(InkEngine.HOST, true)) return WebResourceResponse("text/plain", "UTF-8", null)
                if (request.isForMainFrame) return null
                val headers = request.requestHeaders
                val dest = headers.entries.firstOrNull { it.key.equals("sec-fetch-dest", true) }?.value.orEmpty()
                val accept = headers.entries.firstOrNull { it.key.equals("accept", true) }?.value.orEmpty()
                val initiator = headers.entries.firstOrNull { it.key.equals("origin", true) || it.key.equals("referer", true) }?.value
                val frameHost = initiator?.let { runCatching { Uri.parse(it).host?.lowercase() }.getOrNull() } ?: tab.host
                val host = tab.host
                val response = shield.interceptForTab(
                    url = u,
                    pageHost = host,
                    destination = dest,
                    isPaused = tab.paused,
                    isStrict = shield.fortress && !tab.compatible,
                    isTempAllow = !host.isNullOrBlank() && tab.tempAllowHost == host,
                    method = request.method,
                    frameHost = frameHost,
                    acceptHeader = accept
                )
                if (response == null && shield.ready && shield.enabled && shield.proMode && !tab.paused && tab.tempAllowHost != host &&
                    (dest.equals("iframe", true) || dest.equals("frame", true)) &&
                    reqUri.scheme.equals("https", true)
                ) {
                    val subHost = reqUri.host?.lowercase()
                    if (!subHost.isNullOrBlank() && subHost != host && !isHostPaused(subHost)) {
                        val origin = "https://" + subHost + if (reqUri.port > 0) ":" + reqUri.port else ""
                        val pending = tab.subframeQueued
                        if (pending.reserve(origin) && view?.post {
                            if (pending === tab.subframeQueued && tab.webView === view) {
                                prepareSubframeScriptsForTab(tab, reqUri, origin, pending)
                            } else pending.remove(origin)
                        } != true) pending.remove(origin)
                    }
                }
                return response
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                if (view == null || view !== tab.webView) return
                if (view === browser && !inkShown && batch?.isActive != true) waitingForPage()
                tab.noRecord = false
                tab.previewEpoch++
                tab.previewReady = false
                tab.preview = null
                tab.faviconHost = null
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
                    if (::bottomStrip.isInitialized) bottomStrip.updateNavHints()
                }
                if (tab.groupId == activeGroup?.id) renderTabStrip()
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                if (view == null || view !== tab.webView) return
                if (url != view.url || url?.startsWith("https://") != true) return
                tab.previewReady = true
                if (view === browser) hidePlaceholder()
                injectShieldForTab(tab)
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, reload: Boolean) {
                if (view === browser) {
                    syncBack()
                    if (::bottomStrip.isInitialized) bottomStrip.updateNavHints()
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                if (view === browser) {
                    syncBack()
                    if (::bottomStrip.isInitialized) bottomStrip.updateNavHints()
                }
                if (view == null || view !== tab.webView) return
                if (url != view.url || url?.startsWith("https://") != true) return
                tab.previewReady = true
                injectShieldForTab(tab)
                if (tab.pendingRestoreScrollY <= 0) remember(tab)
                view.evaluateJavascript(readerOverlayJs + "\nwindow.__mpReader?.setDark($darkReader)", null)
                val restoreY = tab.pendingRestoreScrollY
                if (restoreY > 0) {
                    tab.pendingRestoreScrollY = 0
                    view.postDelayed({
                        if (tab.webView === view && view.url == url && view.scrollY == 0) view.scrollTo(0, restoreY)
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
                    } else if (privateMode) {
                        nav.navigateTo(SurfaceRoute.NativeHome)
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

    private fun prepareSubframeScriptsForTab(tab: TabSession, uri: Uri, origin: String, pending: SubframeQueue) {
        val page = tab.host
        scope.launch {
            var retained = false
            try {
                val wv = tab.webView ?: return@launch
                val host = uri.host?.lowercase() ?: return@launch
                fun valid() = tab.subframeQueued === pending && tab.webView === wv && tab.host == page &&
                    tab.docStartHandlers.isNotEmpty() && shield.ready && shield.enabled && shield.proMode &&
                    !tab.paused && tab.tempAllowHost != page && !isHostPaused(host)
                if (!valid()) return@launch
                val program = withContext(Dispatchers.Default) {
                    val hasS = !shield.config.off(page, "scriptlets") && shield.hasScriptlets(host)
                    val hasC = !shield.config.off(page, "cosmetic") && shield.hasCosmeticsOrProcedural(host)
                    if (!hasS && !hasC) return@withContext ""
                    val scriptlets = if (hasS) shield.scriptletsFor(host) else ""
                    val cosmetics = if (hasC) shield.buildCosmeticPayloadJs(host) else ""
                    if (scriptlets.isEmpty() && cosmetics.isEmpty()) return@withContext ""
                    buildString {
                        append("(() => {\n")
                        append("  if (window === window.top) return;\n")
                        if (scriptlets.isNotEmpty()) {
                            append(scriptlets).append("\n")
                        }
                        if (cosmetics.isNotEmpty()) {
                            append("  const __mpSubCosm = () => {\n")
                            append(cosmetics).append("\n")
                            append("  };\n")
                            append("  if (document.documentElement) __mpSubCosm();\n")
                            append("  else document.addEventListener('DOMContentLoaded', __mpSubCosm, { once: true });\n")
                        }
                        append("})();")
                    }
                }
                if (program.isEmpty() || !valid()) return@launch
                val handler = runCatching { WebViewCompat.addDocumentStartJavaScript(wv, program, setOf(origin)) }
                    .getOrNull() ?: return@launch
                if (tab.subframeHandlers.size >= 4) {
                    val oldest = tab.subframeHandlers.keys.first()
                    runCatching { tab.subframeHandlers.remove(oldest)?.remove() }
                    pending.remove(oldest)
                }
                tab.subframeHandlers[origin] = handler
                retained = true
            } finally {
                if (!retained) pending.remove(origin)
            }
        }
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
        shield.workerPaused = (0 until paused.length()).map { paused.getString(it) }.toSet()
        val compat = JSONArray(
            prefs.all.keys.filter { it.startsWith("compatible:") && prefs.getBoolean(it, false) }
                .map { it.removePrefix("compatible:") }
        )

        val cfg = shield.config
        val popupOff = cfg.exceptions("popup")
        val navOff = cfg.exceptions("navigation")
        val visualOff = cfg.exceptions("cosmetic")
        val playerOff = cfg.exceptions("player")
        val fortress = if (!shield.fortress) "" else if (cfg.legacy) shield.fortressJs else shield.modernJs
        val guard = if (shield.fortress && popupOff.length() > 0) shield.navJs else ""
        val profile = cfg.memory
        val baseScript = """
            (() => {
              const h = location.hostname.toLowerCase();
              const sites=[h,...Array.from(location.ancestorOrigins||[],o=>{try{return new URL(o).hostname.toLowerCase()}catch{return ''}}).filter(Boolean)];
              const anyMatch=(list,arr)=>list.some(s=>arr.some(x=>s===x||s.endsWith('.'+x)));
              const playerExempt=[...$paused,...$playerOff];
              const inkAndroidPlayer=!anyMatch(sites,playerExempt);
              ${shield.playerJs}
              if (location.protocol !== 'https:') return;
              if (anyMatch(sites,$paused)) return;
              const visualMuted=anyMatch(sites,$visualOff);
              const inkAndroidPolicy={adaptive:${!cfg.legacy && !cfg.prefs.optBoolean("classic")},permit:'${tab.permitEvent}',muted:visualMuted,memory:'$profile',sites:{}};
              ${shield.pageJs}
              ;
              if (window !== window.top) return;
              const matches=arr=>arr.some(site=>site===h||h.endsWith('.'+site));
              const allowPopup=matches($popupOff);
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
        """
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
                        add("(()=>{const inkAndroidPolicy={adaptive:${!cfg.legacy && !cfg.prefs.optBoolean("classic")},permit:'${tab.permitEvent}',muted:${cfg.off(host, "cosmetic")},memory:'${cfg.memory}',sites:{}};\n" + shield.pageJs + "\n})();")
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

    private suspend fun capture(index: Int, rect: JSONArray): String {
        val tab = activeTab ?: throw CancellationException()
        if (!tab.captureAllowed) {
            tab.captureAllowed = suspendCancellableCoroutine { cont ->
                val dialog = inkDialog()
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
            // Waiting for approval or another lane can move the page.
            check(js("window.__mpReader?.cropMatches($index,$rect)") == "true")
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
        inkDialog().setTitle("Translate full chapter?")
            .setMessage("Keep reading in this tab while panels are sent to Gemini. API charges apply. Only pages that need it will scroll automatically. Touch during automatic scrolling to pause. Restricted images need crop permission. Tap Stop to cancel.")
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
            chromeVisible(true)
            translationIcon(true)
            try {
                if (!engine.ready) { toast("v18 is starting. Try again shortly."); return@launch }
                if (!chapter && keyCount == 0) { toast("Add a Gemini key in Settings"); return@launch }
                val lang = language()
                var count = if (full) 0 else js("window.__mpReader?.begin($chapter)").toIntOrNull()?.coerceIn(0, if (chapter) 100 else 12) ?: 0
                val detected = if (full) js("window.__mpReader?.hybridBegin()").toIntOrNull() else 0
                if (detected == null) { toast("Reader still loading"); return@launch }
                if (!full && count == 0) { toast(if (chapter) "Scroll to load the chapter first" else "No untranslated panels in view"); return@launch }
                val source = chapterId(url)
                var imageBytes = 0
                if (chapter) engine.send(ink("newChapter").put("url", source))
                var success = 0
                var failure = ""
                toast(if (full) "Found $detected panels. Keep reading in this tab." else if (chapter) "Importing up to $count sections. Tap the stop icon to cancel." else "Translating $count sections. Tap the stop icon to cancel.")
                val manager = getSystemService(ActivityManager::class.java)
                val memory = ActivityManager.MemoryInfo()
                manager?.getMemoryInfo(memory)
                val parallelism = if (shield.config.memory != "eco" && !chapter && keyCount > 1 && manager != null && !manager.isLowRamDevice &&
                    !memory.lowMemory && memory.availMem > 700L * 1024 * 1024 && manager.memoryClass >= 256
                ) 2 else 1
                var next = 0
                var halt = false
                var retryAt = 0L
                val chapterRetries = ChapterRetries()
                var total = 0
                var steps = 0
                // Each discovery batch may be followed by more panels. Only fixed selections have a denominator.
                loading.isIndeterminate = full
                do {
                    if (full) {
                        if (id != epoch || browser !== wv || wv.url != url || !wv.isShown) break
                        if (++steps > 2500 || total >= 500) { failure = "Reader safety limit reached"; break }
                        if (steps > 1 && count == 0) delay(155)
                        val lanes = if (SystemClock.elapsedRealtime() < pressureUntil) 1 else parallelism
                        count = js("window.__mpReader?.hybridNext($lanes)").toIntOrNull() ?: -2
                        if (count !in 0..12) {
                            if (count == -3) failure = "Auto-scroll paused. Choose full chapter to resume."
                            else if (count == -4 && failure.isEmpty()) failure = "Site count includes extras. End unverified."
                            else if (count != -1 && count != -4) failure = "Some images did not load"
                            break
                        }
                        if (count == 0) continue
                        count = minOf(count, 500 - total)
                        next = 0
                        if (!urlBar.hasFocus()) { showingProgress = true; urlBar.setText("$success sections done") }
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
                                        var raw = if (full) js("window.__mpReader?.hybridTile($index)") else js("window.__mpReader?.tile($index)")
                                        if (full && raw == "\"wait\"") {
                                            val deadline = SystemClock.elapsedRealtime() + 8000
                                            while (raw == "\"wait\"" && SystemClock.elapsedRealtime() < deadline) {
                                                delay(35)
                                                ensureActive()
                                                if (id != epoch || browser !== wv || wv.url != url) throw CancellationException()
                                                raw = js("window.__mpReader?.hybridTile($index)")
                                            }
                                            if (raw == "\"wait\"") { failure = "Image encoding timed out"; continue }
                                        }
                                        if (raw.length > 4300000 || raw == "null" || chapter && raw.startsWith("[")) {
                                            if (full) failure = "Some panels changed or could not be read. Resume to retry."
                                            continue
                                        }
                                        val jpeg = if (raw.startsWith("[")) captureLock.withLock {
                                            ensureActive()
                                            if (id != epoch || browser !== wv || wv.url != url) throw CancellationException()
                                            capture(index, JSONArray(raw))
                                        } else if (raw.length >= 2 && raw.startsWith("\"") && raw.endsWith("\"")) {
                                            raw.substring(1, raw.length - 1).replace("\\/", "/")
                                        } else {
                                            JSONArray("[$raw]").getString(0)
                                        }
                                        if (id != epoch || browser !== wv || wv.url != url) break
                                        if (!withContext(Dispatchers.Default) { validJpeg(jpeg) }) {
                                            failure = "Unsupported panel image"
                                            continue
                                        }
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
                                        if (full && chapterRetries.take(obj)) {
                                            retryAt = maxOf(retryAt, SystemClock.elapsedRealtime() + 1600L)
                                            toast("Gemini temporarily unavailable. Retrying this section once.")
                                            obj = submit()
                                        } else if (obj.optBoolean("rateLimited") && !obj.optBoolean("daily") &&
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
                                        if (js("window.__mpReader?.render($index,$rows,$complete)") == "true") {
                                            if (complete) {
                                                success++
                                                if (!urlBar.hasFocus() && epoch == id) {
                                                    showingProgress = true
                                                    urlBar.setText(if (full) "Translated · $success sections" else "$success of $total · " + (success * 100 / maxOf(1, total)) + "%")
                                                    if (!full) loading.progress = success * 100 / maxOf(1, total)
                                                }
                                            }
                                        } else failure = "Panel changed. Resume to retry."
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
                    if (success > 0 && success == total && failure.isEmpty()) {
                        val tick = label("✓  " + success + " complete", 14f).apply {
                            background = palette.tile(palette.tint, 20); scaleX = .7f; scaleY = .7f; alpha = .2f
                        }
                        contentFrame.addView(tick, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.CENTER_HORIZONTAL))
                        tick.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(180).start()
                        tick.postDelayed({ tick.animate().alpha(0f).setDuration(160).withEndAction { contentFrame.removeView(tick) }.start() }, 1050)
                    }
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
                val ownsSession = batch == coroutineContext[Job] || batch?.isActive != true
                if (!isDestroyed && ownsSession) { loading.isIndeterminate = false; loading.progress = 0; translationIcon(false) }
                if (!isDestroyed && ownsSession && epoch == id && browser === wv) {
                    if (full && !urlBar.hasFocus()) showAddress(wv.url)
                    wv.evaluateJavascript("window.__mpReader?.finish()", null)
                }
            }
        }
    }

    private fun showAddress(raw: String?) {
        showingProgress = false
        val value = raw.orEmpty()
        val label = if (urlBar.hasFocus()) value else runCatching {
            val uri = Uri.parse(value)
            if (uri.scheme == "https") uri.encodedAuthority ?: value else value
        }.getOrDefault(value)
        if (urlBar.text.toString() != label) {
            urlBar.setText(label)
            urlBar.setSelection(0)
        }
    }

    private fun refreshShield() {
        val style = ReaderChrome(this, darkReader)
        val label = if (shield.enabled && activeTab?.tempAllowHost != null) "Allow" else modeName()
        val ink = if (label in listOf("Off", "Paused", "Allow")) style.muted else style.accent
        if (loaded && shieldBtn.text.toString() != label && label != "Off") {
            shieldBtn.scaleX = .86f; shieldBtn.scaleY = .86f; shieldBtn.animate().scaleX(1f).scaleY(1f).setDuration(220).start()
        }
        if (shieldBtn.text.toString() == label && shieldBtn.currentTextColor == ink &&
            shieldBtn.compoundDrawables[0] != null) return
        shieldBtn.text = label
        shieldBtn.setTextColor(ink)
        shieldBtn.setCompoundDrawables(style.icon(Glyph.SHIELD, ink, 14), null, null, null)
        shieldBtn.contentDescription = "Shield · $label"
    }

    private fun translationIcon(running: Boolean) {
        ReaderChrome(this, darkReader).command(translateBtn, if (running) Glyph.STOP else Glyph.TRANSLATE, true)
        translateBtn.contentDescription = if (running) "Stop translation" else "Translate full chapter, visible panels or stop"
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
            engine.send(
                ink("boot")
                    .put("privateSession", privateMode)
                    .put("readerDark", prefs.getBoolean("readerDark", false))
                    .put("classic", shield.config.prefs.optBoolean("classic"))
                    .put("legacy", shield.config.legacy)
                    .put("memory", shield.config.memory)
                    .put("keys", JSONArray(keys))
                    .put("language", language())
                    .put("mode", modeName())
            )
        }
    }

    private fun language() = prefs.getString("lang", "English").orEmpty().take(60)

    private fun showInk(show: Boolean, home: Boolean = false, alreadySelected: Boolean = false) {
        if (show) {
            cancelIdleInkRelease()
            if (nav.currentSurface != SurfaceRoute.InkStudio && nav.currentSurface != SurfaceRoute.ShieldDashboard) {
                inkShowHomeOnEnter = home
                nav.navigateTo(SurfaceRoute.InkStudio)
            } else {
                showInkRaw(true, home, alreadySelected)
            }
        } else {
            if (alreadySelected) {
                if (nav.currentSurface != SurfaceRoute.Reader) {
                    skipNextSelectOnEnterReader = true
                    nav.navigateTo(SurfaceRoute.Reader)
                } else {
                    showInkRaw(false, home = false, alreadySelected = true)
                }
            } else {
                nav.navigateTo(SurfaceRoute.Reader)
            }
        }
    }

    private fun showInkRaw(show: Boolean, home: Boolean = false, alreadySelected: Boolean = false) {
        detachNativeHome()
        chromeVisible(true, animate = !show)
        if (show) {
            cancelIdleInkRelease()
            ensureInk()
            engine.view.onResume()
            if (home) batch?.cancel()
            captionJob?.cancel()
            activeTab?.let {
                it.webView?.onPause()
            }
            if (home) {
                val tabCount = allTabs().size
                val tabsText = "$tabCount ${if (tabCount == 1) "tab" else "tabs"}"
                val hostLabel = currentHost?.let { h -> if (tabCount > 1) "$h ($tabsText)" else h }
                    ?: if (tabCount > 0) tabsText else ""
                val homeMessage = { engine.send(ink("home").put("mode", modeName()).put("host", hostLabel)) }
                if (!deferInk(homeMessage)) homeMessage()
            }
        } else {
            if (inkShown) engine.send(ink("home"))
            if (!alreadySelected) activeTab?.let { selectTab(it) }
        }
        if (::engine.isInitialized && !inkRetired) engine.view.visibility = if (show) View.VISIBLE else View.GONE
        readerStage.visibility = if (show) View.GONE else View.VISIBLE
        contentFrame.visibility = if (show) View.GONE else View.VISIBLE
        if (!show) {
            bar.visibility = if (immersiveReading) View.GONE else View.VISIBLE
            bottomStrip.visibility = if (immersiveReading) View.GONE else View.VISIBLE
            syncReaderLayout()
        }
        syncBack()
        releaseLater()
    }

    private fun updateAppearance(dark: Boolean) {
        darkReader = dark
        val chrome = ReaderChrome(this, dark)
        window.setBackgroundDrawable(ColorDrawable(chrome.paper))
        layout.setBackgroundColor(chrome.paper)
        readerStage.setBackgroundColor(chrome.paper)
        contentFrame.setBackgroundColor(chrome.paper)
        if (::engine.isInitialized && !inkRetired) engine.view.setBackgroundColor(chrome.paper)
        for (tab in allTabs()) {
            tab.webView?.setBackgroundColor(chrome.paper)
            tab.webView?.evaluateJavascript("window.__mpReader?.setDark($dark)", null)
        }
        val controller = androidx.core.view.WindowCompat.getInsetsController(window, layout)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
        bar.setBackgroundColor(chrome.paper)
        chrome.command(homeBtn, Glyph.BOOK)
        chrome.command(settingsBtn, Glyph.MENU)
        translationIcon(batch?.isActive == true)
        addressFrame.background = chrome.tile(chrome.card, 16, chrome.border)
        urlBar.setTextColor(chrome.ink)
        urlBar.setHintTextColor(chrome.muted)
        emptyTabHint.setTextColor(chrome.muted)
        emptyTabHint.compoundDrawablePadding = chrome.dp(14)
        emptyTabHint.setCompoundDrawables(null, chrome.icon(Glyph.BOOK, chrome.accent, 38), null, null)
        shieldBtn.background = android.graphics.drawable.InsetDrawable(chrome.touch(chrome.tint, 11), 0, chrome.dp(6), chrome.dp(6), chrome.dp(6))
        refreshShield()
        loading.progressTintList = android.content.res.ColorStateList.valueOf(chrome.accent)
        loading.indeterminateTintList = loading.progressTintList
        loading.progressBackgroundTintList = android.content.res.ColorStateList.valueOf(chrome.border)
        bottomStrip.applyTheme(dark)
        renderTabStrip()
    }

    private fun onInkRequest(data: JSONObject) {
        when (data.optString("action")) {
            "cleanupResult" -> toast(if (data.optBoolean("ok")) "Cleared selected Ink stores" else "Some Ink records could not be removed")
            "shieldCenter" -> shieldControl(data)
            "ready" -> {
                val queuedActions = pendingInkActions.toList()
                pendingInkActions.clear()
                if (inkShown && activeTab != null && !centerOpen && queuedActions.isEmpty()) {
                    engine.send(ink("mode").put("mode", modeName()))
                }
                queuedActions.forEach { it() }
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
            "resumeSite" -> if (activeTab != null) nav.returnToReaderFromInk()
            "rendererGone" -> {
                val wasCenter = centerOpen
                centerOpen = false
                if (wasCenter) nav.onShieldDashboardClosed()
                pendingInkActions.clear()
                batch?.cancel()
                captionJob?.cancel()
                chooser = null
                pendingExport = null
                val shown = inkShown
                layout.removeView(engine.view)
                engine.destroy(dead = true)
                engine = InkEngine(this, inkChrome(), ::onInkRequest, profile)
                engine.view.setBackgroundColor(palette.paper)
                engine.view.visibility = if (shown) View.VISIBLE else View.GONE
                layout.addView(engine.view)
                toast("Ink restarted. Reopen unsaved files and resume translation.")
            }
            "appearance" -> {
                if (privateMode || !engine.ready) return
                updateAppearance(data.optBoolean("dark"))
                prefs.edit().putBoolean("readerDark", darkReader).apply()
            }
            "connected" -> bootInk()
            "browse" -> loadInput(
                data.optString("query"),
                openInNewTab = activeTab?.url?.isNotEmpty() == true,
                origin = TabOrigin.InkStudio
            )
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
        inkDialog().setTitle("Translate video captions?")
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
        inkDialog().setTitle("Open visible area in Ink?")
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
        if (privateMode) {
            palette.sheet(
                "Private reading", "ISOLATED SESSION",
                listOf("Reading tools" to Glyph.BOOK, "Tabs" to Glyph.TABS, "Reload" to Glyph.RELOAD, "End private reading" to Glyph.CLEAR)
            ) {
                when (it) {
                    0 -> readingTools()
                    1 -> overview()
                    2 -> browser?.reload()
                    3 -> finish()
                }
            }
            return
        }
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
            if (allTabs().size > 1) "Close all tabs and free memory" else "Close site and free memory",
            "Reading tools", "History", "New private session", "Privacy & data", "Share page",
            "Browser preferences", "Shield", "Translate full chapter", "Translate visible panels", "Bookmarks", "Downloads"
        )
        val glyphs = listOf(
            Glyph.PLUS, Glyph.TABS, Glyph.PAGES, Glyph.MARK, Glyph.RELOAD, Glyph.SETTINGS,
            Glyph.CAPTIONS, Glyph.AREA, Glyph.SLEEP, Glyph.CLOSE, Glyph.CLEAR, Glyph.BOOK,
            Glyph.HISTORY, Glyph.SLEEP, Glyph.SHIELD, Glyph.SHARE, Glyph.SETTINGS, Glyph.SHIELD,
            Glyph.TRANSLATE, Glyph.AREA, Glyph.MARK, Glyph.PAGES
        )
        ReaderChrome(this, darkReader).sheet("Reader", currentHost ?: "INK   /   V18", items.zip(glyphs)) { index ->
            when (index) {
                0 -> {
                    val origin = activeTab?.let { TabOrigin.ParentTab(it.id) } ?: TabOrigin.NativeHome
                    val t = createTab(ensureDefaultGroup(), origin = origin)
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
                11 -> readingTools()
                12 -> historyPanel()
                13 -> startPrivate()
                14 -> privacy()
                15 -> activeTab?.url?.let {
                    startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, it), "Share page"))
                }
                16 -> browserSettings()
                17 -> chooseShield()
                18 -> if (batch?.isActive != true) confirmFull() else toast("Translation in progress")
                19 -> if (batch?.isActive != true) startBatch() else toast("Translation in progress")
                20 -> openCollection()
                21 -> downloads()
            }
        }
    }

    private fun handleIntent(incoming: Intent) {
        when (incoming.action) {
            Intent.ACTION_SEND -> {
                val text = incoming.getStringExtra(Intent.EXTRA_TEXT)?.trim()?.takeIf { it.length <= 4096 } ?: return
                if (Regex("^(?:javascript|file|content|data|intent|blob|market):", RegexOption.IGNORE_CASE).containsMatchIn(text)) return
                val link = text.split(Regex("\\s+")).firstNotNullOfOrNull(NavigationPolicy::externalUrl)
                if (link != null) loadInput(link, openInNewTab = activeTab?.url?.isNotEmpty() == true, origin = TabOrigin.External)
                else if (text.isNotEmpty() && !text.contains("://")) {
                    showInk(true, true)
                    val fill = { engine.send(ink("address").put("text", text)) }
                    if (!deferInk(fill)) fill()
                }
            }
            Intent.ACTION_VIEW -> NavigationPolicy.externalUrl(incoming.dataString)?.let {
                loadInput(it, openInNewTab = activeTab?.url?.isNotEmpty() == true, origin = TabOrigin.External)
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
        if (tab.webView == null && shield.config.memory == "performance" && allTabs().none { it.isLive }) {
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

    private fun loadInput(raw: String, openInNewTab: Boolean = false, origin: TabOrigin? = null) {
        if (centerOpen) { centerOpen = false; engine.send(ink("shieldDismiss")) }
        if (!loaded) { queued = raw.trim(); return }
        val url = normalizeInputUrl(raw) ?: return

        val resolvedOrigin = origin ?: when (nav.currentSurface) {
            SurfaceRoute.NativeHome -> TabOrigin.NativeHome
            SurfaceRoute.InkStudio, SurfaceRoute.ShieldDashboard -> TabOrigin.InkStudio
            SurfaceRoute.Reader -> activeTab?.let { TabOrigin.ParentTab(it.id) } ?: TabOrigin.NativeHome
        }

        val grp = ensureDefaultGroup()
        val tab = if (openInNewTab || activeTab == null) {
            createTab(grp, origin = resolvedOrigin)
        } else {
            activeTab!!.also { if (origin != null) it.origin = origin }
        }
        val wasInk = inkShown
        if (!tab.isLive) { tab.url = ""; tab.savedState = null }
        selectTab(tab)
        if (wasInk || readerStage.visibility != View.VISIBLE) showInk(false, alreadySelected = true)
        // Don't force a blinking web caret on touch-only navigation. A tap
        // still focuses the field normally. Keep automatic focus for keyboards.
        val touch = layout.isInTouchMode &&
            resources.configuration.keyboard == android.content.res.Configuration.KEYBOARD_NOKEYS
        val editing = urlBar.hasFocus()
        if (touch) layout.requestFocus() else urlBar.clearFocus()
        if (editing || androidx.core.view.ViewCompat.getRootWindowInsets(layout)
                ?.isVisible(androidx.core.view.WindowInsetsCompat.Type.ime()) == true) {
            getSystemService(InputMethodManager::class.java)
                ?.hideSoftInputFromWindow(urlBar.windowToken, 0)
        }
        loadInTab(tab, url)
        enforceLiveCap(tab)
        if (!touch) tab.webView?.requestFocus()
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
        redirectPrompt = inkDialog().setTitle("Fortress held a redirect")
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
            delay(when (shield.config.memory) { "eco" -> 60000L; "performance" -> 600000L; else -> 180000L })
            if (!inkShown) hibernateBackgroundTabs()
            if (inkShown && !centerOpen && batch?.isActive != true) {
                // Hibernate WebViews to free RAM while preserving open tabs, URLs, and scroll positions
                hibernateAllTabs(dropSavedState = false)
            }
        }
    }

    private suspend fun showDashboard(message: String = "") {
        centerOpen = true
        nav.onShieldDashboardOpened()
        releaseJob?.cancel()
        val cfg = shield.config
        val data = cfg.data
        val counters = if (browser == null) null else runCatching {
            JSONArray(js("(()=>{const s=window.__inkFortress?.stats;return [window.__inkOverlayCount||0,(window.__inkBlockedPopups||0)+(s?.popups||0),s?.recovered||0,Array.isArray(window.__inkEvents32)?window.__inkEvents32.slice(-16):[]]})()"))
        }.getOrNull()
        val totalHeld = allTabs().sumOf { it.navigation.held }
        val pageCount = shield.siteBlocks(currentHost)
        val total = shield.blocked.get()
        val trackers = shield.trackers.get().coerceAtMost(total)
        val stats = JSONObject().put("ads", total - trackers).put("trackers", trackers).put("matches", total).put("redirects", totalHeld)
            .put("events", counters?.optJSONArray(3)).put("overlays", counters?.optInt(0)).put("popups", counters?.optInt(1)).put("recovered", counters?.optInt(2))
            .put("reasons", JSONArray().put(shield.lastRule.ifEmpty { "No network match recorded" }).put("This site $pageCount · first-party paths ${shield.paths.get()} · bait substitutions ${shield.substitutions.get()} · EasyPrivacy hosts $trackers · other blocks counted as ads"))
        val core = if (cfg.native && ShieldIndex.approved()) "Rust + Kotlin" else "Kotlin"
        val liveCount = allTabs().count { it.isLive }
        val info = JSONObject().put("prefs", cfg.prefs).put("pack", cfg.pack).put("previous", data.optJSONObject("previous"))
            .put("canRollback", data.has("previous")).put("history", data.optJSONArray("history"))
            .put("host", currentHost.orEmpty()).put("mode", modeName()).put("native", core)
            .put("temporary", activeTab?.tempAllowHost != null).put("version", cfg.pack.optLong("version"))
            .put("message", message).put("stats", stats).put("filters", shield.filterCount())
            .put("memory", "App PSS ${android.os.Debug.getPss() / 1024} MiB · $liveCount/${allTabs().size} live tabs · ${shield.hits.get()} cache hits · ${if (cfg.native) ShieldIndex.report else "Kotlin"}")
        engine.send(ink("shieldView").put("data", info))
    }

    private fun shieldControl(m: JSONObject) {
        if (privateMode) return
        if (m.optString("op") == "status" && deferInk { shieldControl(m) }) return
        scope.launch {
            val op = m.optString("op")
            val cfg = shield.config
            val data = JSONObject(cfg.data.toString())
            try {
                when (op) {
                    "close" -> {
                        centerOpen = false
                        nav.onShieldDashboardClosed()
                        releaseLater()
                        return@launch
                    }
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
                        activeTab?.let { t -> t.webView?.evaluateJavascript("dispatchEvent(new CustomEvent('${t.permitEvent}',{detail:${allow != null}}))", null) }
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
                        engine.send(
                            ink("shieldVerified").put("nonce", nonce).put("raw", body)
                                .put("prefs", cfg.prefs).put("previous", cfg.pack)
                        )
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
                    if (next.memory != cfg.memory || next.legacy != cfg.legacy || next.prefs.optBoolean("classic") != cfg.prefs.optBoolean("classic")) bootInk()
                }
                if (centerOpen) showDashboard("Settings applied")
            } catch (_: Exception) {
                if (centerOpen) engine.send(ink("shieldError").put("message", "Update or setting unavailable. Check your source and try again."))
            }
        }
    }

    private fun chooseShield() {
        if (privateMode) { toast("Private session · " + modeName()); return }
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
            inkDialog().setTitle(if (shield.config.legacy) "Shield 3.0" else if (shield.config.prefs.optBoolean("classic")) "Shield 3.1" else "Shield 3.2")
                .setNeutralButton("Dashboard") { _, _ -> nav.navigateTo(SurfaceRoute.ShieldDashboard) }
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

    private fun inkDialog(): AlertDialog.Builder = object : AlertDialog.Builder(this@MainActivity) {
        override fun create(): AlertDialog {
            val dialog = super.create()
            val c = palette
            dialog.setOnShowListener {
                dialog.window?.apply {
                    setBackgroundDrawable(c.tile(c.paper, 24))
                    if (privateMode) addFlags(8192)
                    decorView.setPadding(c.dp(8), c.dp(12), c.dp(8), c.dp(10))
                }
                fun style(v: View) {
                    if (v is android.view.ViewGroup) for (i in 0 until v.childCount) style(v.getChildAt(i))
                    if (v is TextView && v !is EditText) {
                        val header = v.id == androidx.appcompat.R.id.alertTitle
                        v.typeface = if (header) InkFonts.heading(v.context) else InkFonts.ui(v.context)
                        v.textSize = if (header) 24f else 16f
                        v.setTextColor(if (v is Button) c.accent else c.ink)
                        v.setLineSpacing(0f, 1.12f)
                        if (v is Button) { v.isAllCaps = false; v.minHeight = c.dp(48) }
                    }
                }
                dialog.window?.decorView?.let { style(it) }
            }
            nav.trackTransientDialog(dialog)
            return dialog
        }
    }

    private fun sectionLabel(title: String) = label(title.uppercase(java.util.Locale.ROOT), 12f, true).apply {
        val c = palette
        setTextColor(c.accent)
        setPadding(c.dp(12), c.dp(24), c.dp(12), c.dp(8))
    }

    private fun navigate(name: String, description: String, glyph: Glyph, detail: TextView? = null, tap: () -> Unit): View {
        val c = palette
        val line = LinearLayout(this).apply {
            gravity = Gravity.CENTER_VERTICAL
            background = c.touch(Color.TRANSPARENT, 16)
            isFocusable = true
            setPadding(c.dp(6), c.dp(11), c.dp(6), c.dp(11))
            minimumHeight = c.dp(56)
            setOnClickListener { haptic(HapticKind.TAP); tap() }
        }
        line.addView(ImageView(this).apply {
            background = c.tile(c.tint, 20)
            setImageDrawable(c.icon(glyph, c.accent, 21))
            scaleType = ImageView.ScaleType.CENTER
        }, LinearLayout.LayoutParams(c.dp(40), c.dp(40)))
        val texts = col()
        texts.addView(label(name, 17f).apply {
            typeface = InkFonts.strong(context)
            setPadding(c.dp(14), 0, c.dp(8), 0)
        })
        if (description.isNotEmpty()) texts.addView((detail ?: label(description, 14f, true)).apply {
            setPadding(c.dp(14), c.dp(2), c.dp(8), 0)
        })
        line.addView(texts, LinearLayout.LayoutParams(0, -2, 1f))
        line.addView(ImageView(this).apply { setImageDrawable(c.icon(Glyph.NEXT, c.muted, 18)) })
        return line
    }

    private fun choice(title: String) = androidx.appcompat.widget.SwitchCompat(this).apply {
        val c = palette
        text = title; textSize = 16f; typeface = InkFonts.ui(context); setTextColor(c.ink)
        minHeight = c.dp(54); switchPadding = c.dp(14)
        setPadding(c.dp(12), c.dp(9), c.dp(12), c.dp(9))
        val states = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        trackTintList = android.content.res.ColorStateList(states, intArrayOf(c.accent, c.border))
        thumbTintList = android.content.res.ColorStateList(states, intArrayOf(c.paper, c.muted))
        setOnClickListener { haptic(if (isChecked) HapticKind.TOGGLE_ON else HapticKind.TOGGLE_OFF) }
    }

    private fun primary(title: String, action: () -> Unit) = link(title, action).apply {
        val c = palette
        gravity = Gravity.CENTER
        typeface = InkFonts.strong(context)
        textSize = 17f; background = c.touch(c.accent, 26); setTextColor(c.paper)
    }

    private fun styleInput(field: EditText) {
        val c = palette
        field.apply {
            typeface = InkFonts.ui(context); textSize = 16f
            background = c.tile(c.card, 16, c.border)
            setTextColor(c.ink); setHintTextColor(c.muted)
            setPadding(c.dp(16), c.dp(14), c.dp(16), c.dp(14))
            setLineSpacing(0f, 1.17f)
        }
    }

    private fun openSettingsDialog() {
        if (privateMode) { toast("Settings are available in regular browsing"); return }
        nav.openPanel(PanelRoute.Settings)
    }

    private fun buildSettingsPanel(box: LinearLayout) {
        val c = palette
        val draft = nav.settingsDraft
        val keyInput = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
            isSaveEnabled = false
            imeOptions = EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
            hint = "Paste Gemini keys here"
            minLines = 2; maxLines = 5; gravity = Gravity.TOP
            styleInput(this)
        }
        val langInput = EditText(this).apply {
            hint = "English"
            setSingleLine(true)
            setText(draft?.language ?: prefs.getString("lang", "English"))
            styleInput(this)
            setCompoundDrawables(c.icon(Glyph.TRANSLATE, c.accent, 22), null, null, null)
            compoundDrawablePadding = c.dp(12)
        }
        val clear = choice("Remove saved keys")
        val host = currentHost
        val pause = choice("Pause Shield on " + host.orEmpty()).apply {
            isChecked = if (draft != null && draft.host == host) draft.pauseHost else (host != null && activeTab?.paused == true)
        }
        box.addView(sectionLabel("Translate into"))
        box.addView(langInput)
        box.addView(sectionLabel("Gemini access"))
        box.addView(keyInput)
        box.addView(label("One key per line. Leave blank to keep your current keys.", 14f, true))
        if (keyCount > 0 || prefs.contains("sealedKeys") || prefs.contains("keys")) box.addView(clear)
        box.addView(sectionLabel("Browser"))
        box.addView(navigate("Privacy & data", "History, site data and private tabs", Glyph.SHIELD) {
            nav.settingsDraft = SettingsDraft(langInput.text.toString(), host, pause.isChecked)
            nav.pushPanel(PanelRoute.Privacy)
        })
        val feedback = label(Haptics.mode(this).label, 14f, true)
        box.addView(navigate("Touch feedback", feedback.text.toString(), Glyph.SETTINGS, feedback) {
            val modes = HapticMode.entries
            palette.sheet("Touch feedback", "HAPTICS", modes.map { it.label to Glyph.SETTINGS }) { i ->
                val picked = modes[i]
                Haptics.setMode(this, picked)
                if (picked != HapticMode.OFF) layout.haptic(HapticKind.CONFIRM, bypassCooldown = true)
                feedback.text = picked.label
            }
        })
        if (host != null) box.addView(pause)

        box.addView(
            label(
                if (shield.ready) "Shield   ·   Filters updated " + assets.open("shield/version.txt").bufferedReader().use { it.readText().trim() }
                else "Filters unavailable",
                14f, true
            )
        )
        fun save() {
            val newKeys = keyInput.text.toString().trim()
            val erase = clear.isChecked
            if (!erase && newKeys.isNotBlank() && (newKeys.lines().size > 32 ||
                newKeys.lines().any { !translator.validKey(it.trim()) })
            ) {
                toast("Enter up to 32 keys, one per line. Settings unchanged.")
                return
            }
            if (erase && newKeys.isNotBlank()) { toast("Choose either replacement or removal"); return }
            val language = langInput.text.toString().trim().ifBlank { "English" }
            scope.launch {
                try {
                    withContext(Dispatchers.IO) {
                        if (erase || newKeys.isNotBlank()) vault.save(if (erase) "" else newKeys)
                    }
                    prefs.edit().putString("lang", language).apply()
                    if (host != null && pause.isChecked != (activeTab?.paused == true)) {
                        prefs.edit().putBoolean("paused:$host", pause.isChecked).apply()
                        hibernateBackgroundTabs(); syncDocumentStartShieldAll()
                        if (currentHost == host) browser?.reload()
                    }
                    batch?.cancel(); captionJob?.cancel()
                    if (::engine.isInitialized && !inkRetired) bootInk()
                    nav.closeAllPanels(animate = true)
                    toast("Settings saved")
                } catch (_: Exception) { toast("Could not store keys securely") }
            }
        }
        box.addView(
            primary("Save changes") {
                if (clear.isChecked) inkDialog().setTitle("Remove all saved keys?")
                    .setNegativeButton("Cancel", null).setPositiveButton("Remove") { _, _ -> save() }.show()
                else save()
            },
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = c.dp(18); bottomMargin = c.dp(12) }
        )
    }

    private val privateMode get() = this is PrivateReader
    private val profile by lazy { if (privateMode) "ink-private-" + java.util.UUID.randomUUID() else null }
    private val logDb by lazy { ReadingLog(applicationContext) }
    private val closed = ArrayDeque<Visit>()
    private var startPage: View? = null
    private var immersiveReading = false
        set(value) { field = value; syncBack() }
    private var scrollJob: Job? = null
    private val palette get() = ReaderChrome(this, darkReader)

    private fun refreshHome() {
        if (startPage?.isShown == true) nativeHome()
    }

    private fun cleanProfiles() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) return
        val store = androidx.webkit.ProfileStore.getInstance()
        for (name in store.allProfileNames.filter { it.startsWith("ink-private-") && it != profile })
            runCatching { store.deleteProfile(name) }
    }

    private fun remember(t: TabSession?) {
        if (privateMode || t == null || !prefs.getBoolean("history", false) || t.url.isEmpty()) return
        if (t.noRecord) return
        val visit = Visit(t.url, t.title, maxOf(t.pendingRestoreScrollY, t.scrollY))
        scope.launch(Dispatchers.IO) { runCatching { logDb.record(visit) } }
    }

    private fun thumbnail(t: TabSession?) {
        val view = t?.webView ?: return
        if (privateMode || !t.previewReady || view !== browser || !view.isShown || !view.hasWindowFocus() ||
            videoView != null || placeholder != null || view.translationX != 0f ||
            shield.config.memory == "eco" || pressureUntil > SystemClock.elapsedRealtime()) return

        // Copy just the visible page from the last submitted window buffer. Drawing
        // a WebView on a software canvas forces a second synchronous page raster.
        val src = android.graphics.Rect()
        if (!view.getLocalVisibleRect(src)) return
        val xy = IntArray(2)
        view.getLocationInWindow(xy)
        src.offset(xy[0] - view.scrollX, xy[1] - view.scrollY)
        if (bottomStrip.isShown) {
            bottomStrip.getLocationInWindow(xy)
            src.bottom = minOf(src.bottom, xy[1])
        }
        if (src.isEmpty) return
        src.bottom = minOf(src.bottom, src.top + src.width() * 196 / 160)
        val height = (src.height() * 160 / src.width()).coerceIn(1, 196)
        val bitmap = Bitmap.createBitmap(160, height, Bitmap.Config.RGB_565)
        val id = ++t.previewEpoch
        try {
            android.view.PixelCopy.request(window, src, bitmap, { result ->
                if (result != android.view.PixelCopy.SUCCESS || t.previewEpoch != id || isDestroyed) {
                    bitmap.recycle()
                } else {
                    scope.launch {
                        val data = withContext(Dispatchers.Default) {
                            try {
                                val out = ByteArrayOutputStream()
                                if (bitmap.compress(Bitmap.CompressFormat.JPEG, 72, out)) out.toByteArray() else null
                            } finally { bitmap.recycle() }
                        }
                        if (id != t.previewEpoch || data == null) return@launch
                        val recent = allTabs().sortedByDescending { it.lastUsedAt }
                        if (t in recent.take(10)) t.preview = data
                        recent.drop(10).forEach { it.preview = null }
                    }
                }
            }, Handler(Looper.getMainLooper()))
        } catch (_: IllegalArgumentException) {
            // A window losing its surface has no frame to copy.
            bitmap.recycle()
        }
    }

    private fun col() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }

    private fun label(value: String, size: Float = 15f, sub: Boolean = false) = TextView(this).apply {
        val c = palette
        text = value; textSize = size; setTextColor(if (sub) c.muted else c.ink)
        typeface = if (size >= 23) InkFonts.heading(context) else if (size <= 12) InkFonts.meta(context) else InkFonts.ui(context)
        fontFeatureSettings = "tnum"; setLineSpacing(0f, 1.08f)
        setPadding(c.dp(14), c.dp(8), c.dp(14), c.dp(8))
        if (sub) letterSpacing = if (size <= 12) .07f else .004f
    }

    private fun link(value: String, action: () -> Unit) = label(value).apply {
        val c = palette
        gravity = Gravity.CENTER_VERTICAL
        minHeight = c.dp(54); background = c.touch(Color.TRANSPARENT, 14); isFocusable = true
        setOnClickListener { haptic(HapticKind.TAP); action() }
    }

    private fun search(hintText: String, shortHint: String = "Search", changed: (String) -> Unit) = EditText(this).apply {
        val c = palette
        hint = hintText; setSingleLine(true); textSize = 16f; typeface = InkFonts.ui(context)
        setCompoundDrawables(c.icon(Glyph.SEARCH, c.muted, 21), null, null, null); compoundDrawablePadding = c.dp(12)
        setTextColor(c.ink); setHintTextColor(c.muted)
        background = c.tile(c.card, 28, c.border)
        setPadding(c.dp(16), c.dp(14), c.dp(16), c.dp(14))
        isSaveEnabled = false; importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        // Measure the actual text space after scaling, padding and the magnifier.
        addOnLayoutChangeListener { _, left, _, right, _, _, _, _, _ ->
            val widthPx = right - left - compoundPaddingLeft - compoundPaddingRight - c.dp(4)
            val next = when {
                paint.measureText(hintText) <= widthPx -> hintText
                paint.measureText(shortHint) <= widthPx -> shortHint
                else -> "Search"
            }
            if (hint.toString() != next) hint = next
        }
        doAfterTextChanged { changed(it.toString().trim()) }
    }

    private fun overview(recent: Boolean = false) = nav.openPanel(PanelRoute.Overview(recent))

    private fun buildOverviewPanel(box: LinearLayout, d: ComponentDialog, recent: Boolean) {
        thumbnail(activeTab)
        val c = palette
        var filter = ""
        var group: String? = null
        val grid = GridLayout(this)
        fun draw() {
            grid.removeAllViews()
            val list = prefs.getBoolean("listTabs", false)
            val cols = if (list) 1 else (resources.configuration.screenWidthDp / 174).coerceIn(2, 5)
            grid.columnCount = cols
            val data = allTabs().filter { (group == null || it.groupId == group) && (it.title + " " + it.url).contains(filter, true) }
                .sortedWith(compareByDescending<TabSession> { !recent && it.pinned }.thenByDescending { it.lastUsedAt })
            for (t in data) {
                val card = col()
                val current = t === activeTab
                card.background = c.touch(if (current) c.tint else c.card, 16)
                if (!list) {
                    val preview = t.preview
                    card.addView(ImageView(this).apply {
                        if (preview != null) {
                            scaleType = ImageView.ScaleType.CENTER_CROP
                            var decoding: Job? = null
                            fun visible() {
                                if (!isAttachedToWindow) return
                                if (!getGlobalVisibleRect(android.graphics.Rect())) {
                                    decoding?.cancel(); decoding = null; setImageDrawable(null)
                                } else if (drawable == null && decoding == null) decoding = scope.launch {
                                    val pic = withContext(Dispatchers.Default) {
                                        android.graphics.BitmapFactory.decodeByteArray(
                                            preview, 0, preview.size,
                                            android.graphics.BitmapFactory.Options().apply { inPreferredConfig = Bitmap.Config.RGB_565 }
                                        )
                                    }
                                    if (isAttachedToWindow) setImageBitmap(pic)
                                }
                            }
                            val listener = android.view.ViewTreeObserver.OnScrollChangedListener { visible() }
                            addOnAttachStateChangeListener(object : View.OnAttachStateChangeListener {
                                override fun onViewAttachedToWindow(v: View) { viewTreeObserver.addOnScrollChangedListener(listener); post { visible() } }
                                override fun onViewDetachedFromWindow(v: View) { viewTreeObserver.removeOnScrollChangedListener(listener); decoding?.cancel() }
                            })
                        } else setImageDrawable(c.icon(if (t.isLive) Glyph.BOOK else Glyph.SLEEP, c.accent, 30))
                        background = c.tile(if (current) c.tint else c.card, 16, c.border)
                    }, LinearLayout.LayoutParams(-1, c.dp(96)))
                }
                val row = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
                row.addView(label((if (t.pinned) "★ " else "") + (if (!t.isLive) "○ " else "") + t.shortLabel(), 14f).apply {
                    maxLines = 2; ellipsize = android.text.TextUtils.TruncateAt.END
                }, LinearLayout.LayoutParams(0, -2, 1f))
                row.addView(Button(this).apply {
                    c.command(this, Glyph.CLOSE)
                    contentDescription = "Close " + t.shortLabel()
                    setOnClickListener {
                        nav.closeAllPanels()
                        closeTab(t)
                    }
                })
                card.addView(row)
                card.addView(label(t.host ?: "New tab", 11f, true).apply { maxLines = 1; ellipsize = android.text.TextUtils.TruncateAt.END })
                if (!list) card.getChildAt(0).setOnLongClickListener { it.startDragAndDrop(null, View.DragShadowBuilder(it), t, 0) }
                card.setOnClickListener {
                    nav.closeAllPanels()
                    selectTab(t, t.url.isEmpty())
                }
                card.setOnLongClickListener {
                    nav.suspendPanelForDialog()
                    openTabActionsDialog(t, fromOverview = true)
                    true
                }
                card.setOnTouchListener(object : View.OnTouchListener {
                    var x = 0f
                    override fun onTouch(v: View, e: MotionEvent): Boolean {
                        if (e.actionMasked == 0) x = e.x
                        if (e.actionMasked == 1 && kotlin.math.abs(e.x - x) > v.width * .56f && !t.pinned) {
                            v.cancelLongPress()
                            v.isEnabled = false
                            v.animate().alpha(0f).scaleY(.18f).translationX(e.x - x).setDuration(155).withEndAction {
                                if (d.isShowing) {
                                    closeTab(t)
                                    if (activeTab != null) nav.replacePanel(PanelRoute.Overview(recent))
                                    else nav.closeAllPanels()
                                }
                            }.start()
                            return true
                        }
                        return false
                    }
                })
                grid.addView(card, GridLayout.LayoutParams().apply { width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f); setMargins(6, 8, 6, 8) })
            }
        }
        box.addView(search("Search tabs") { filter = it; draw() })
        val chips = LinearLayout(this)
        fun chip(name: String, key: String?) {
            chips.addView(link(name) { group = key; draw() }.apply {
                setOnDragListener { _, e ->
                    val t = e.localState as? TabSession
                    if (e.action == android.view.DragEvent.ACTION_DROP && key != null && t != null) {
                        groups.find { it.id == key }?.let { moveTabToGroup(t, it) }
                        nav.closeAllPanels()
                    }
                    t != null && key != null
                }
            })
        }
        chip("All", null); for (g in groups) chip(g.name, g.id)
        chips.addView(link("Grid / List") { prefs.edit().putBoolean("listTabs", !prefs.getBoolean("listTabs", false)).apply(); draw() })
        box.addView(HorizontalScrollView(this).apply { addView(chips) })
        box.addView(grid)
        draw()
        nav.setActivePanelTrim { level ->
            val clearAll = level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN
            for (i in 0 until grid.childCount) {
                val card = grid.getChildAt(i) as? LinearLayout ?: continue
                val thumb = card.getChildAt(0) as? ImageView ?: continue
                if (clearAll || !thumb.getGlobalVisibleRect(android.graphics.Rect())) {
                    thumb.setImageDrawable(palette.icon(Glyph.SLEEP, palette.accent, 30))
                }
            }
        }
        fun action(text: String, fn: () -> Unit) { box.addView(link(text) { nav.closeAllPanels(); fn() }) }
        action("New tab") {
            val origin = activeTab?.let { TabOrigin.ParentTab(it.id) } ?: TabOrigin.NativeHome
            selectTab(createTab(origin = origin), true)
        }
        box.addView(link("Manage groups") {
            nav.suspendPanelForDialog()
            openGroupManagerDialog(fromOverview = true)
        })
        if (closed.isNotEmpty()) action("Undo close · " + closed.last().title.take(36)) { restoreVisit(closed.removeLast()) }
        if (closed.size > 1) box.addView(link("Recently closed · " + closed.size) {
            nav.pushPanel(PanelRoute.RecentlyClosed)
        })
        action("Hibernate background tabs") { hibernateBackgroundTabs(); toast("Background tabs hibernated") }
        action("Close duplicate tabs") { bulkClose(true) }
        action("Close others") { bulkClose(false) }
        action("Close all tabs") { confirmCloseAll() }
    }

    private fun buildRecentlyClosedPanel(box: LinearLayout) {
        if (closed.isEmpty()) {
            box.addView(label("No recently closed tabs", 16f, true))
            return
        }
        for (v in closed.reversed()) {
            box.addView(link(v.title + "\n" + Uri.parse(v.url).host) {
                nav.closeAllPanels()
                closed.remove(v)
                restoreVisit(v)
            })
        }
    }

    private fun bulkClose(duplicates: Boolean) {
        val seen = mutableSetOf<String>()
        val remove = allTabs().sortedByDescending { it === activeTab || it.pinned }.filter {
            val duplicate = !seen.add(it.url)
            it !== activeTab && !it.pinned && (!duplicates || duplicate && it.url.startsWith("https://"))
        }
        if (remove.isEmpty()) { toast("No matching tabs"); return }
        inkDialog().setTitle("Close " + remove.size + " tabs?").setMessage("Unsaved website changes will be lost.")
            .setNegativeButton("Cancel", null).setPositiveButton("Close") { _, _ -> remove.forEach { closeTab(it) } }.show()
    }

    private fun restoreVisit(v: Visit, origin: TabOrigin? = null) {
        loadInput(v.url, true, origin = origin)
        activeTab?.pendingRestoreScrollY = v.scroll
    }

    private fun historyPanel() = nav.openPanel(PanelRoute.History)

    private fun buildHistoryPanel(box: LinearLayout): () -> Unit {
        val list = col()
        var job: Job? = null
        var offset = 0
        var query = ""
        val selected = mutableSetOf<String>()
        fun remove(sites: Boolean) {
            if (selected.isEmpty()) { toast("Select visits first"); return }
            val targets = selected.toSet()
            val hosts = targets.map { Uri.parse(it).host }.toSet()
            fun matches(uri: Uri) = if (sites) uri.host in hosts else uri.toString() in targets
            inkDialog().setTitle(if (sites) "Delete all visits to " + hosts.size + " sites?" else "Delete " + targets.size + " visits?")
                .setNegativeButton("Cancel", null).setPositiveButton("Delete") { _, _ ->
                    allTabs().filter { matches(Uri.parse(it.url)) }.forEach { it.noRecord = true }
                    closed.removeAll { matches(Uri.parse(it.url)) }
                    scope.launch {
                        try {
                            withContext(Dispatchers.IO) { logDb.erase(0, Long.MAX_VALUE, ::matches) }
                            refreshHome()
                            nav.replacePanel(PanelRoute.History)
                        } catch (_: Exception) { toast("History unavailable") }
                    }
                }.show()
        }
        fun refresh() {
            job?.cancel()
            job = scope.launch {
                delay(160)
                val rows = try {
                    withContext(Dispatchers.IO) { logDb.load(query, offset, 26) }
                } catch (_: Exception) {
                    if (isActive) toast("Could not unlock reading history")
                    return@launch
                }
                list.removeAllViews()
                var group = ""
                for (v in rows.take(25)) {
                    val day = android.text.format.DateUtils.getRelativeTimeSpanString(v.time, System.currentTimeMillis(), 86400000L).toString()
                    if (group != day) { group = day; list.addView(label(group, 12f, true)) }
                    val entry = LinearLayout(this@MainActivity).apply { gravity = Gravity.CENTER_VERTICAL }
                    list.addView(entry)
                    entry.addView(CheckBox(this@MainActivity).apply {
                        contentDescription = "Select " + v.title
                        isChecked = v.url in selected
                        setOnCheckedChangeListener { _, yes -> if (yes) selected.add(v.url) else selected.remove(v.url) }
                    })
                    entry.addView(link(v.title + "\n" + Uri.parse(v.url).host) {
                        nav.closeAllPanels()
                        restoreVisit(v)
                    }.apply {
                        setOnLongClickListener {
                            inkDialog().setTitle("Delete this entry?").setPositiveButton("Delete") { _, _ ->
                                allTabs().filter { it.url == v.url }.forEach { it.noRecord = true }
                                closed.removeAll { it.url == v.url }
                                scope.launch { withContext(Dispatchers.IO) { logDb.forget(v.url) }; refreshHome(); refresh() }
                            }.setNegativeButton("Cancel", null).show(); true
                        }
                    })
                }
                if (rows.isEmpty()) list.addView(label("No saved visits", 16f, true))
                if (offset > 0) list.addView(link("Previous") { offset -= 25; refresh() })
                if (rows.size > 25) list.addView(link("Next") { offset += 25; refresh() })
            }
        }
        box.addView(search("Search titles or sites") { query = it; offset = 0; refresh() })
        box.addView(LinearLayout(this).apply {
            addView(link("Delete selected") { remove(false) }, LinearLayout.LayoutParams(0, -2, 1f))
            addView(link("Delete sites") { remove(true) }, LinearLayout.LayoutParams(0, -2, 1f))
        })
        box.addView(label("Hold a visit to delete it", 12f, true))
        box.addView(list)
        nav.setActivePanelTrim {
            scope.launch(Dispatchers.IO) { logDb.releaseIndex() }
        }
        refresh()
        return {
            job?.cancel()
            scope.launch(Dispatchers.IO) { logDb.releaseIndex() }
        }
    }

    private fun privacy() = nav.openPanel(PanelRoute.Privacy)

    private fun buildPrivacyPanel(box: LinearLayout) {
        fun toggle(title: String, key: String) {
            box.addView(choice(title).apply {
                isChecked = prefs.getBoolean(key, false)
                setOnCheckedChangeListener { _, value ->
                    prefs.edit().putBoolean(key, value).apply()
                    if (key == "history") { if (!value) closed.clear(); refreshHome() }
                }
            })
        }
        box.addView(sectionLabel("Reading history"))
        toggle("Save reading history", "history")
        box.addView(navigate("Browsing history", "Search, resume or delete visits", Glyph.HISTORY) {
            nav.pushPanel(PanelRoute.History)
        })
        val retainNow = prefs.getInt("retainDays", 30)
        val retainDetail = label(retainNow.toString() + if (retainNow == 1) " day" else " days", 14f, true)
        box.addView(navigate("Keep history", retainDetail.text.toString(), Glyph.PAGES, retainDetail) {
            val days = listOf(1, 7, 30, 90, 365)
            palette.sheet("Keep history", "AUTOMATIC CLEANUP", days.map { (it.toString() + if (it == 1) " day" else " days") to Glyph.HISTORY }) { i ->
                prefs.edit().putInt("retainDays", days[i]).apply()
                retainDetail.text = days[i].toString() + if (days[i] == 1) " day" else " days"
            }
        })
        box.addView(sectionLabel("Private tabs"))
        box.addView(navigate("Private browsing", "Use an isolated browsing session", Glyph.SLEEP) {
            nav.closeAllPanels()
            startPrivate()
        })
        toggle("Require device unlock for private tabs", "privateLock")
        box.addView(sectionLabel("Manage data"))
        box.addView(navigate("Clear browsing data", "Choose a date range and what to remove", Glyph.CLEAR) {
            nav.pushPanel(PanelRoute.ClearData)
        })
        box.addView(navigate("Clear on exit", "Set your automatic cleanup preferences", Glyph.SETTINGS) {
            nav.pushPanel(PanelRoute.ClearOnExit)
        })
        box.addView(navigate("Downloads", "Files saved on this device", Glyph.PAGES) {
            nav.pushPanel(PanelRoute.Downloads)
        })
        if (currentHost != null) box.addView(sectionLabel("Current site"))
        currentHost?.let { host ->
            val keep = prefs.getStringSet("keepSites", emptySet())!!.toMutableSet()
            box.addView(link((if (host in keep) "Stop protecting history for " else "Keep history during automatic cleanup · ") + host) {
                if (!keep.remove(host)) keep.add(host)
                prefs.edit().putStringSet("keepSites", keep).apply()
                nav.replacePanel(PanelRoute.Privacy)
            })
            if (WebViewFeature.isFeatureSupported(WebViewFeature.DELETE_BROWSING_DATA) && !host.endsWith(".invalid")) {
                box.addView(link("Clear cookies and site storage · " + host) {
                    inkDialog().setTitle("Remove site data?").setMessage("This signs you out of " + host + " and may affect related subdomains.")
                        .setNegativeButton("Cancel", null).setPositiveButton("Clear") { _, _ ->
                            runCatching {
                                androidx.webkit.WebStorageCompat.deleteBrowsingDataForSite(WebStorage.getInstance(), "https://" + host) { toast("Site data cleared") }
                            }.onFailure { toast("Unable to remove site data") }
                        }.show()
                })
            }
            val exclude = prefs.getStringSet("excluded", emptySet())!!.toMutableSet()
            box.addView(link((if (host in exclude) "Allow history for " else "Exclude ") + host) {
                if (!exclude.remove(host)) exclude.add(host)
                prefs.edit().putStringSet("excluded", exclude).apply()
                nav.replacePanel(PanelRoute.Privacy)
            })
        }
    }

    private fun buildClearOnExitPanel(box: LinearLayout) {
        box.addView(label("These options apply when you exit normally. Android may close the app without running cleanup.", 14f, true))
        for ((title, key) in listOf("Reading history" to "exitHistory", "Cookies on all sites" to "exitCookies", "Cached website files" to "exitFiles")) {
            box.addView(choice(title).apply {
                isChecked = prefs.getBoolean(key, false)
                setOnCheckedChangeListener { _, value -> prefs.edit().putBoolean(key, value).apply() }
            })
        }
    }

    private fun clearDataPanel() = nav.openPanel(PanelRoute.ClearData)

    private fun buildClearDataPanel(box: LinearLayout) {
        val c = palette
        val rangeTitles = listOf("All time", "Last hour", "Last day", "Last week", "Custom dates")
        var range = 0
        val dates = EditText(this).apply {
            hint = "YYYY-MM-DD to YYYY-MM-DD"; styleInput(this); visibility = View.GONE
        }
        box.addView(sectionLabel("History range"))
        val rangeField = link("All time") {}.apply {
            setCompoundDrawables(c.icon(Glyph.HISTORY, c.accent, 21), null, c.icon(Glyph.NEXT, c.muted, 18), null)
            compoundDrawablePadding = c.dp(12); background = c.touch(c.card, 16)
            setOnClickListener {
                palette.sheet("History range", "BROWSING HISTORY", rangeTitles.map { it to Glyph.HISTORY }) { i ->
                    range = i; text = rangeTitles[i]
                    dates.visibility = if (i == 4) View.VISIBLE else View.GONE
                    if (i != 4) dates.text.clear()
                }
            }
        }
        box.addView(rangeField)
        box.addView(dates)
        val check = listOf(
            "Reading history", "All website cookies", "Cached website files",
            "Website permissions and temporary grants", "Translation history",
            "Subtitle history", "Chapter checkpoints", "Saved websites"
        ).mapIndexed { i, title ->
            if (i == 0) box.addView(sectionLabel("Browser"))
            if (i == 4) box.addView(sectionLabel("Ink library"))
            choice(title).apply { box.addView(this) }
        }
        box.addView(label("Only reading history uses the date range. Other choices apply to all sites and dates. API keys and settings stay saved.", 14f, true))
        box.addView(primary("Clear selected data") {
            if (range == 4 && dates.text.isBlank()) { toast("Enter both dates"); return@primary }
            if (check.none { it.isChecked }) { toast("Select at least one item"); return@primary }
            val datespan = runCatching {
                val parts = dates.text.toString().trim().split(" to ")
                require(parts.size == 2)
                val zone = java.time.ZoneId.systemDefault()
                val a = java.time.LocalDate.parse(parts[0]).atStartOfDay(zone).toInstant().toEpochMilli()
                val b = java.time.LocalDate.parse(parts[1]).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli() - 1
                require(a <= b); a to b
            }.getOrNull()
            if (dates.text.isNotBlank() && datespan == null) toast("Enter a valid date range")
            else if (check.drop(4).any { it.isChecked } && (batch?.isActive == true || captionJob?.isActive == true)) toast("Finish translation before clearing saved work")
            else if (check.any { it.isChecked }) inkDialog().setTitle("Clear selected data?").setMessage("Removing cookies may sign you out. Active pages can recreate data.")
                .setNegativeButton("Cancel", null).setPositiveButton("Clear") { _, _ ->
                    val since = when (range) { 0 -> 0L; else -> System.currentTimeMillis() - listOf(0, 1, 24, 168)[range] * 3600000L }
                    if (check[0].isChecked) {
                        closed.clear()
                        allTabs().forEach { it.noRecord = true }
                        scope.launch {
                            withContext(Dispatchers.IO) {
                                if (datespan == null) logDb.clear(since) else logDb.erase(datespan.first, datespan.second) { true }
                            }
                            refreshHome()
                        }
                    }
                    if (check[1].isChecked) {
                        val cm = CookieManager.getInstance()
                        cm.removeAllCookies {
                            scope.launch(Dispatchers.IO) { runCatching { cm.flush() } }
                        }
                    }
                    if (check[2].isChecked) {
                        runCatching {
                            val target = browser ?: if (::engine.isInitialized && !inkRetired) engine.view else null
                            if (target != null) target.clearCache(true)
                            else WebView(applicationContext).apply { clearCache(true); disposeBrowser() }
                        }
                    }
                    if (check[3].isChecked) {
                        GeolocationPermissions.getInstance().clearAll()
                        allTabs().forEach { it.webView?.clearSslPreferences(); it.captureAllowed = false; it.tempAllowHost = null }
                    }
                    val categories = listOf("cache", "captions", "checkpoints", "sites").filterIndexed { i, _ -> check[4 + i].isChecked }
                    if (categories.isNotEmpty()) {
                        val sendClear = { engine.send(ink("clearLocal").put("categories", JSONArray(categories))) }
                        if (!deferInk(sendClear)) sendClear()
                    }
                    nav.popPanel()
                    toast("Clearing selected data")
                }.show()
        })
    }

    private val unlock = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (it.resultCode == RESULT_OK) startActivity(Intent(this, PrivateReader::class.java))
    }

    private fun startPrivate() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
            toast("Update Android System WebView for isolated profiles"); return
        }
        if (prefs.getBoolean("privateLock", false) && android.os.Build.VERSION.SDK_INT >= 30) {
            val auth = android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG or android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL
            android.hardware.biometrics.BiometricPrompt.Builder(this).setTitle("Private reading").setAllowedAuthenticators(auth).build()
                .authenticate(android.os.CancellationSignal(), mainExecutor, object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                    override fun onAuthenticationSucceeded(result: android.hardware.biometrics.BiometricPrompt.AuthenticationResult) {
                        if (!isFinishing && !isDestroyed) startActivity(Intent(this@MainActivity, PrivateReader::class.java))
                    }
                })
        } else if (prefs.getBoolean("privateLock", false)) {
            // Only pre-30 devices reach this credential fallback.
            @Suppress("DEPRECATION")
            val prompt = getSystemService(android.app.KeyguardManager::class.java).createConfirmDeviceCredentialIntent("Private tabs", "Unlock Manga Pro")
            if (prompt == null) toast("Set a device screen lock first") else unlock.launch(prompt)
        } else startActivity(Intent(this, PrivateReader::class.java))
    }

    private fun readingTools() = nav.openPanel(PanelRoute.ReadingTools)

    private fun buildReadingToolsPanel(box: LinearLayout) {
        fun action(title: String, fn: () -> Unit) { box.addView(link(title) { nav.closeAllPanels(); fn() }) }
        action(if (immersiveReading) "Show controls" else "Focus mode · Back to exit") {
            applyImmersiveReading(!immersiveReading)
        }
        action(if (scrollJob?.isActive == true) "Stop auto-scroll" else "Start auto-scroll") {
            if (scrollJob?.isActive == true) scrollJob?.cancel() else {
                val v = browser
                scrollJob = scope.launch {
                    while (v != null && v === browser && v.isShown && v.canScrollVertically(1)) {
                        v.scrollBy(0, prefs.getInt("speed", 2)); delay(32)
                    }
                }
            }
        }
        action("Show or hide translations") {
            browser?.evaluateJavascript("window.__mpReader?.toggleOriginal()", null)
        }
        for ((key, name) in listOf("volume" to "Volume buttons turn pages", "leftHand" to "Left-handed toolbar", "autoHide" to "Hide controls on scroll")) {
            box.addView(CheckBox(this).apply {
                text = name; setTextColor(palette.ink); isChecked = prefs.getBoolean(key, false)
                setOnCheckedChangeListener { _, enabled ->
                    prefs.edit().putBoolean(key, enabled).apply()
                    if (key == "autoHide") {
                        hideOnScroll = enabled
                        if (!immersiveReading) {
                            hideOffset = 0f
                            syncReaderLayout()
                        }
                    }
                    if (key == "leftHand") bottomStrip.layoutDirection = if (enabled) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
                }
            })
        }
        box.addView(label("Scrolling speed", 13f, true))
        box.addView(SeekBar(this).apply {
            max = 7; progress = prefs.getInt("speed", 2) - 1
            setOnSeekBarChangeListener(slider { prefs.edit().putInt("speed", it + 1).apply() })
        })
        box.addView(label("Brightness · zero follows system", 13f, true))
        box.addView(SeekBar(this).apply {
            max = 100; progress = (window.attributes.screenBrightness * 100).toInt().coerceAtLeast(0)
            setOnSeekBarChangeListener(slider { value -> window.attributes = window.attributes.apply { screenBrightness = if (value == 0) -1f else value / 100f } })
        })
    }

    private fun slider(change: (Int) -> Unit) = object : SeekBar.OnSeekBarChangeListener {
        override fun onStartTrackingTouch(s: SeekBar) {}
        override fun onStopTrackingTouch(s: SeekBar) {}
        override fun onProgressChanged(s: SeekBar, p: Int, fromUser: Boolean) { if (fromUser) change(p) }
    }

    override fun onKeyDown(keyCode: Int, event: android.view.KeyEvent): Boolean {
        if (!inkShown && browser?.isShown == true && prefs.getBoolean("volume", false) && keyCode in 24..25) {
            browser?.let { it.scrollBy(0, (if (keyCode == 24) -1 else 1) * it.height * 8 / 10) }; return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun openCollection() {
        showInk(true, true)
        val open = { engine.send(ink("collection")) }
        if (!deferInk(open)) open()
    }

    private fun downloads() = nav.openPanel(PanelRoute.Downloads)

    private fun buildDownloadsPanel(box: LinearLayout) {
        box.addView(link("Open system downloads") {
            nav.closeAllPanels()
            runCatching { startActivity(Intent(android.app.DownloadManager.ACTION_VIEW_DOWNLOADS)) }.onFailure { toast("No download manager available") }
        })
        val dm = getSystemService(android.app.DownloadManager::class.java)
        scope.launch {
            val rows = withContext(Dispatchers.IO) {
                val items = mutableListOf<Triple<Long, String, Int>>()
                dm.query(android.app.DownloadManager.Query())?.use { c ->
                    while (items.size < 100 && c.moveToNext()) items.add(
                        Triple(
                            c.getLong(c.getColumnIndexOrThrow("_id")),
                            c.getString(c.getColumnIndexOrThrow("title")).orEmpty(),
                            c.getInt(c.getColumnIndexOrThrow("status"))
                        )
                    )
                }
                items
            }
            if (rows.isEmpty()) box.addView(label("Files downloaded in Manga Pro will appear here.", 14f, true))
            for ((id, title, status) in rows) box.addView(link(title + " · " + when (status) { 8 -> "Open"; 16 -> "Failed"; 4 -> "Paused"; else -> "Downloading" }) {
                val uri = dm.getUriForDownloadedFile(id)
                if (uri != null) runCatching {
                    startActivity(Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
                }.onFailure { toast("No compatible app") }
            })
        }
    }

    private fun nativeHome() {
        detachNativeHome()
        val c = palette
        val box = col()
        val compact = resources.configuration.run { screenHeightDp < 700 || (fontScale > 1.2f && screenWidthDp < 480) }
        box.setPadding(c.dp(20), c.dp(if (compact) 8 else 20), c.dp(20), c.dp(20))
        val logo = label(if (privateMode) "Private" else "Manga Pro", 24f).apply { setPadding(0, 0, 0, 0) }
        logo.setCompoundDrawables(c.icon(if (privateMode) Glyph.SHIELD else Glyph.BOOK, c.accent, 28), null, null, null)
        logo.compoundDrawablePadding = c.dp(12)
        val mast = LinearLayout(this).apply { gravity = Gravity.CENTER_VERTICAL }
        mast.addView(logo, LinearLayout.LayoutParams(0, -2, 1f))
        mast.addView(Button(this).apply { c.command(this, Glyph.MENU); contentDescription = "Browser menu"; setOnClickListener { browserSettings() } })
        box.addView(mast)
        if (resources.configuration.screenHeightDp >= 540) {
            val sky = HomeScene.artwork(prefs.getString("scene", "classic"), darkReader, java.time.LocalDate.now().monthValue)
            val opts = android.graphics.BitmapFactory.Options().apply { inSampleSize = 2; inPreferredConfig = Bitmap.Config.RGB_565 }
            box.addView(
                ImageView(this).apply {
                    val artwork = this
                    homeArtView = artwork
                    homeArtJob = scope.launch {
                        val art = withContext(Dispatchers.IO) {
                            assets.open("ink/icons/ink-" + sky + ".webp").use { android.graphics.BitmapFactory.decodeStream(it, null, opts) }
                        }
                        if (artwork.isAttachedToWindow && homeArtView === artwork) {
                            homeArtBitmap?.let { if (!it.isRecycled) it.recycle() }
                            homeArtBitmap = art
                            artwork.setImageBitmap(art)
                        } else art?.recycle()
                    }
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    background = c.tile(c.tint, 20); clipToOutline = true
                    if (android.animation.ValueAnimator.areAnimatorsEnabled()) { alpha = 0f; animate().alpha(1f).setDuration(270).start() }
                },
                LinearLayout.LayoutParams(-1, c.dp((resources.configuration.screenWidthDp * .52f).toInt().coerceIn(138, if (compact) 154 else 264)))
                    .apply { topMargin = c.dp(if (compact) 8 else 20); bottomMargin = c.dp(if (compact) 12 else 25) }
            )
        }
        box.addView(label(if (privateMode) "Private reading" else "Your reading room", 32f).apply { setPadding(0, 0, 0, c.dp(16)) })
        val field = search("Search or enter a website", "Search or URL") {}
        field.imeOptions = EditorInfo.IME_ACTION_GO or EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
        field.setOnEditorActionListener { _, _, _ ->
            loadInput(field.text.toString(), openInNewTab = activeTab?.url?.isNotEmpty() == true, origin = TabOrigin.NativeHome)
            true
        }
        box.addView(field)
        box.addView(
            label(
                if (privateMode) "Separate site data. Close private reading to discard the session. Cloud requests still reach Gemini." else "QUICK ACCESS",
                12f, true
            ).apply { setPadding(c.dp(2), c.dp(if (compact) 16 else 32), 0, c.dp(10)) }
        )
        fun go(name: String, fn: () -> Unit) {
            val icon = when {
                name.startsWith("Ink") -> Glyph.PAGES
                name.startsWith("Bookmarks") -> Glyph.MARK
                name.startsWith("Continue") -> Glyph.HISTORY
                else -> Glyph.CLOSE
            }
            val parts = name.split("   ·   ")
            box.addView(navigate(parts.first(), parts.getOrNull(1).orEmpty(), icon, tap = fn))
        }
        if (!privateMode) {
            go("Ink Studio   ·   Translate files and captions") { nav.navigateTo(SurfaceRoute.InkStudio) }
            go("Bookmarks   ·   Revisit saved sites") {
                nav.navigateTo(SurfaceRoute.InkStudio)
                val bookmarks = { engine.send(ink("collection")) }
                if (!deferInk(bookmarks)) bookmarks()
            }
        } else go("End private reading") { finish() }

        val pageRef = ScrollView(this).apply {
            addView(box, FrameLayout.LayoutParams(minOf(resources.displayMetrics.widthPixels, c.dp(700)), -2, Gravity.CENTER_HORIZONTAL))
        }
        startPage = pageRef
        layout.addView(pageRef, LinearLayout.LayoutParams(-1, 0, 1f))

        if (!privateMode && prefs.getBoolean("history", false)) {
            scope.launch {
                val last = withContext(Dispatchers.IO) { runCatching { logDb.load("", 0, 1).firstOrNull() }.getOrNull() }
                if (last != null && startPage === pageRef && pageRef.isAttachedToWindow) {
                    go("Continue   ·   " + last.title.take(42)) {
                        restoreVisit(last, origin = TabOrigin.NativeHome)
                    }
                }
            }
        }
        syncBack()
    }

    private fun browserSettings() {
        if (privateMode) { finish(); return }
        palette.sheet(
            "Browser", "INK    /    02",
            listOf(
                "Private browsing" to Glyph.SLEEP,
                "History" to Glyph.HISTORY,
                "Privacy & data" to Glyph.SHIELD,
                "Settings" to Glyph.SETTINGS,
                "Appearance" to Glyph.MARK,
                "Shield dashboard" to Glyph.SHIELD
            )
        ) { i ->
            when (i) {
                0 -> startPrivate()
                1 -> historyPanel()
                2 -> privacy()
                3 -> openSettingsDialog()
                4 -> {
                    val names = listOf("Paper", "Obsidian", "Midnight", "Sakura", "Forest", "Monochrome", "Seasons")
                    palette.sheet(
                        "Appearance", "INK    /    COLOR",
                        names.map { it to Glyph.MARK },
                        onDismiss = { browserSettings() }
                    ) { j ->
                        val dark = j == 1 || j == 2 || (j == 6 && darkReader)
                        val scene = listOf("classic", "classic", "midnight", "sakura", "forest", "mono", "seasons")[j]
                        prefs.edit().putString("scene", scene).putBoolean("readerDark", dark).apply()
                        updateAppearance(dark)
                        if (::engine.isInitialized && !inkRetired) engine.send(ink("readerTheme").put("dark", dark))
                        if (startPage?.isShown == true) nativeHome()
                    }
                }
                5 -> nav.navigateTo(SurfaceRoute.ShieldDashboard)
            }
        }
    }

    override fun onPause() {
        if (inkShown) {
            engine.view.evaluateJavascript("document.querySelector('#pages video')?.pause()", null)
            engine.view.onPause()
        } else {
            activeTab?.webView?.onPause()
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (inkShown) engine.view.onResume()
        else activeTab?.webView?.onResume()
        nav.onActivityResume()
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        allTabs().forEach { it.previewEpoch++; it.preview = null }
        if (::shield.isInitialized) {
            shield.trim()
            if (level >= TRIM_MEMORY_RUNNING_LOW) {
                pressureUntil = SystemClock.elapsedRealtime() + when (shield.config.memory) {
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
        if (::shield.isInitialized && level >= TRIM_MEMORY_BACKGROUND) {
            shield.dropPageData()
            if (inkShown) hibernateAllTabs(dropSavedState = true)
        }
        nav.onMemoryPressure(level)
    }

    override fun onStop() {
        batch?.cancel()
        captionJob?.cancel()
        scrollJob?.cancel()
        remember(activeTab)
        super.onStop()
    }

    override fun onDestroy() {
        cancelIdleInkRelease()
        detachNativeHome()
        pendingInkActions.clear()
        nav.destroy()
        chromeAnimator?.cancel()
        chromeAnimator = null
        if (::bottomStrip.isInitialized) bottomStrip.removeCallbacks(drawTabs)
        exitVideo()
        val remaining = pendingPopups.toList()
        pendingPopups.clear()
        popupViews -= remaining.size
        remaining.forEach { it.disposeBrowser() }
        if (::shield.isInitialized && !privateMode && isFinishing) {
            if (prefs.getBoolean("exitCookies", false)) {
                runCatching {
                    val cm = CookieManager.getInstance()
                    cm.removeAllCookies {
                        Thread { runCatching { cm.flush() } }.start()
                    }
                }
            }
            if (prefs.getBoolean("exitFiles", false)) {
                runCatching {
                    val target = browser ?: if (::engine.isInitialized && !inkRetired) engine.view else null
                    if (target != null) target.clearCache(true)
                    else WebView(applicationContext).apply { clearCache(true); disposeBrowser() }
                }
            }
        }
        epoch++
        scope.cancel()
        chooser?.onReceiveValue(null)
        chooser = null
        for (tab in allTabs()) hibernateTab(tab, dropSavedState = true)
        groups.clear()
        if (::engine.isInitialized && !inkRetired) engine.destroy()
        spareBitmap?.recycle()
        if (privateMode) profile?.let { runCatching { androidx.webkit.ProfileStore.getInstance().deleteProfile(it) } }
        if (::shield.isInitialized && !privateMode && isFinishing && prefs.getBoolean("exitHistory", false)) runCatching { logDb.autoClear(Long.MAX_VALUE) }
        if (::shield.isInitialized && !privateMode) runCatching { logDb.close() }
        activityCount--
        super.onDestroy()
    }
}