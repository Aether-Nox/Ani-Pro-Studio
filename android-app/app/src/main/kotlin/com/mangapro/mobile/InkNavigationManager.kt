package com.mangapro.mobile

import android.animation.ValueAnimator
import android.app.Dialog
import android.content.ComponentCallbacks2
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.Window
import android.view.WindowManager
import android.view.animation.AccelerateInterpolator
import android.view.animation.DecelerateInterpolator
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.window.BackEvent
import android.window.OnBackAnimationCallback
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.activity.ComponentDialog
import androidx.activity.OnBackPressedCallback
import androidx.annotation.RequiresApi
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.mangapro.mobile.ReaderChrome.Glyph
import java.lang.ref.WeakReference

/** Lightweight route tokens kept on the back stack instead of live Dialog windows. */
internal sealed interface PanelRoute {
    data object Settings : PanelRoute
    data object Privacy : PanelRoute
    data object History : PanelRoute
    data object ClearData : PanelRoute
    data object ClearOnExit : PanelRoute
    data object Downloads : PanelRoute
    data class Overview(val recent: Boolean = false) : PanelRoute
    data object RecentlyClosed : PanelRoute
    data object ReadingTools : PanelRoute
}

/** Top-level visual surfaces managed sequentially; only one surface stays active at a time. */
internal sealed interface SurfaceRoute {
    data object NativeHome : SurfaceRoute
    data object InkStudio : SurfaceRoute
    data object ShieldDashboard : SurfaceRoute
    data object Reader : SurfaceRoute
}

/** Non-sensitive Settings draft preserved while navigating into nested Privacy panels. */
internal data class SettingsDraft(
    val language: String,
    val host: String?,
    val pauseHost: Boolean
)

/**
 * Flicker-free, single-window panel stack + sequential top-level surface router.
 * - Reuses one Dialog window across nested panel transitions while destroying old views/indices immediately to save RAM.
 * - Never toggles FLAG_SECURE on a live window or drops the dim scrim between nested panels.
 * - Preserves per-route ScrollView offsets across panel destruction/re-creation.
 * - Reclaims active panel caches (indexes, offscreen bitmaps) and idle WebViews under memory pressure,
 *   and suspends backgrounded read-only panels while sparing form-entry panels.
 * - Supports Android 14+ predictive back previews via native OnBackAnimationCallback without forcing HWUI alpha layers on WebViews.
 * - Guards async WebView back evaluation against double-taps and stalled JS threads.
 */
internal class InkNavigationManager(
    private val activity: AppCompatActivity,
    private val host: Host
) {
    interface Host {
        val isPrivateMode: Boolean
        val isEcoMode: Boolean
        val isDestroyedOrFinishing: Boolean
        val hasVideoView: Boolean
        val isImmersiveReading: Boolean
        val isUrlBarFocused: Boolean
        val isInkShown: Boolean
        val isInkReady: Boolean
        val isShieldCenterOpen: Boolean
        val canBrowserGoBack: Boolean
        val activeTabOrigin: TabOrigin?
        val isActiveTabBlank: Boolean
        val activeSurfaceView: View?

        fun palette(): ReaderChrome
        fun exitVideo()
        fun clearUrlBarFocus()
        fun exitImmersiveReading()
        fun browserGoBack()
        fun dismissShieldCenterInWeb()
        fun evaluateInkBack(onResult: (handled: Boolean) -> Unit)
        fun tryReturnToParentTab(parentId: String): Boolean
        fun closeBlankActiveTab()
        fun hibernateActiveTabForBack()
        fun releaseIdleInkNow()

        fun enterNativeHome(animate: Boolean)
        fun leaveNativeHome()
        fun enterInkStudio(animate: Boolean, fromShield: Boolean)
        fun leaveInkStudio(scheduleIdleRelease: Boolean)
        fun enterShieldDashboard(animate: Boolean)
        fun enterReader(animate: Boolean)
        fun leaveReader()

        fun panelTitle(route: PanelRoute): String
        fun renderPanel(route: PanelRoute, body: LinearLayout, dialog: ComponentDialog): (() -> Unit)?
    }

    private companion object {
        const val MAX_PANEL_STACK = 12
        const val MAX_SURFACE_STACK = 6
        const val INK_BACK_TIMEOUT_MS = 350L
    }

    /** Isolated out-of-line API 34+ helper so ART on API 26–33 never resolves OnBackAnimationCallback. */
    @RequiresApi(34)
    private object Api34Back {
        fun register(
            dispatcher: OnBackInvokedDispatcher,
            onStarted: (BackEvent) -> Unit = {},
            onProgressed: (BackEvent) -> Unit,
            onCancelled: () -> Unit,
            onInvoked: () -> Unit
        ): OnBackInvokedCallback {
            val cb = object : OnBackAnimationCallback {
                override fun onBackStarted(backEvent: BackEvent) = onStarted(backEvent)
                override fun onBackProgressed(backEvent: BackEvent) = onProgressed(backEvent)
                override fun onBackCancelled() = onCancelled()
                override fun onBackInvoked() = onInvoked()
            }
            dispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb)
            return cb
        }

        fun unregister(dispatcher: OnBackInvokedDispatcher, callback: Any?) {
            val cb = callback as? OnBackInvokedCallback ?: return
            runCatching { dispatcher.unregisterOnBackInvokedCallback(cb) }
        }
    }

    private val mainHandler = Handler(Looper.getMainLooper())

    private val panelStack = ArrayDeque<PanelRoute>()
    private val panelScrollY = HashMap<PanelRoute, Int>()
    private var activeRoute: PanelRoute? = null
    private var activePanel: ManagedPanelDialog? = null
    private var activeBox: LinearLayout? = null
    private var activeTitleView: TextView? = null
    private var activeCloseBtn: Button? = null
    private var activeContentHost: FrameLayout? = null
    private var activeScroll: ScrollView? = null
    private var activeDispose: (() -> Unit)? = null
    private var activeTrim: ((Int) -> Unit)? = null
    private var activeDialogDark: Boolean = false
    private var activeDialogSecure: Boolean = false
    private var animatingOut = false
    private var suspendedForMemory = false

    private val surfaceBackStack = ArrayDeque<SurfaceRoute>()
    var currentSurface: SurfaceRoute = SurfaceRoute.NativeHome
        private set

    private val transientDialogs = ArrayList<WeakReference<Dialog>>()
    private var inkBackToken = 0
    private var inkBackPending = false
    private var inkBackTimeout: Runnable? = null

    private var activityBackAnimCallback: Any? = null
    private var surfacePreviewView: View? = null

    var settingsDraft: SettingsDraft? = null

    val currentPanelRoute: PanelRoute? get() = activeRoute
    val panelDepth: Int get() = panelStack.size + if (activeRoute != null) 1 else 0
    val surfaceDepth: Int get() = surfaceBackStack.size

    /** Used on API 26–33; on API 34+, native OnBackAnimationCallback drives predictive back directly. */
    val backCallback = object : OnBackPressedCallback(false) {
        override fun handleOnBackPressed() = handleBack()
    }

    private fun onSurfaceBackStarted() {
        if (!shouldAnimate()) return
        if (host.hasVideoView || host.isUrlBarFocused || host.isImmersiveReading ||
            activePanel?.isShowing == true || host.canBrowserGoBack
        ) return
        // Only preview native views; scaling/fading WebView containers causes black GPU flashes.
        if (currentSurface == SurfaceRoute.NativeHome) {
            surfacePreviewView = host.activeSurfaceView
        }
    }

    private fun onSurfaceBackProgressed(progress: Float, fromLeftEdge: Boolean) {
        val view = surfacePreviewView ?: return
        val p = progress.coerceIn(0f, 1f)
        val dir = if (fromLeftEdge) 1f else -1f
        view.translationX = dir * host.palette().dp(16) * p
    }

    private fun resetSurfacePreview(animate: Boolean) {
        val view = surfacePreviewView ?: return
        surfacePreviewView = null
        view.animate().cancel()
        if (animate && shouldAnimate()) {
            view.animate()
                .translationX(0f)
                .setDuration(130L)
                .setInterpolator(DecelerateInterpolator())
                .start()
        } else {
            view.translationX = 0f
        }
    }

    private fun syncActivityBack(enable: Boolean) {
        if (Build.VERSION.SDK_INT >= 34) {
            backCallback.isEnabled = false
            if (enable && activityBackAnimCallback == null && !host.isDestroyedOrFinishing) {
                activityBackAnimCallback = Api34Back.register(
                    dispatcher = activity.onBackInvokedDispatcher,
                    onStarted = { onSurfaceBackStarted() },
                    onProgressed = { event ->
                        onSurfaceBackProgressed(event.progress, event.swipeEdge == BackEvent.EDGE_LEFT)
                    },
                    onCancelled = { resetSurfacePreview(animate = true) },
                    onInvoked = {
                        resetSurfacePreview(animate = false)
                        handleBack()
                    }
                )
            } else if (!enable && activityBackAnimCallback != null) {
                unregisterActivityBackAnim()
            }
        } else {
            backCallback.isEnabled = enable
        }
    }

    private fun unregisterActivityBackAnim() {
        val cb = activityBackAnimCallback ?: return
        activityBackAnimCallback = null
        if (Build.VERSION.SDK_INT >= 34) {
            Api34Back.unregister(activity.onBackInvokedDispatcher, cb)
        }
    }

    private fun unregisterDialogBackAnim(dialog: ManagedPanelDialog) {
        val cb = dialog.backAnimCallback ?: return
        dialog.backAnimCallback = null
        if (Build.VERSION.SDK_INT >= 34) {
            Api34Back.unregister(dialog.onBackInvokedDispatcher, cb)
        }
    }

    private fun shouldAnimate(): Boolean =
        !host.isEcoMode && ValueAnimator.areAnimatorsEnabled()

    private fun isSensitiveRoute(route: PanelRoute): Boolean =
        host.isPrivateMode || when (route) {
            PanelRoute.Settings,
            PanelRoute.Privacy,
            PanelRoute.History,
            PanelRoute.ClearData,
            PanelRoute.ClearOnExit -> true
            else -> false
        }

    private fun isFormPanel(route: PanelRoute): Boolean =
        route is PanelRoute.Settings || route is PanelRoute.ClearData

    // ------------------------------------------------------------
    // Transient Dialog Registry (Sheets & AlertDialogs)
    // ------------------------------------------------------------

    /** Tracks any non-panel sheet or AlertDialog so it never leaks on destroy/switch. */
    fun trackTransientDialog(dialog: Dialog) {
        pruneTransientDialogs()
        transientDialogs.add(WeakReference(dialog))
    }

    fun dismissTransientDialogs() {
        val snapshot = transientDialogs.mapNotNull { it.get() }
        transientDialogs.clear()
        for (d in snapshot) {
            runCatching { if (d.isShowing) d.dismiss() }
        }
    }

    private fun pruneTransientDialogs() {
        transientDialogs.removeAll { it.get()?.isShowing != true }
    }

    // ------------------------------------------------------------
    // Panel Stack (Single Reused Window — Zero Window Flicker)
    // ------------------------------------------------------------

    /** Registers a foreground-safe cache trim hook for the currently rendering panel. */
    fun setActivePanelTrim(handler: (level: Int) -> Unit) {
        activeTrim = handler
    }

    /** Starts a fresh panel hierarchy from outside any panel. */
    fun openPanel(route: PanelRoute) {
        if (host.isDestroyedOrFinishing) return
        suspendedForMemory = false
        panelStack.clear()
        panelScrollY.clear()
        if (route !is PanelRoute.Settings) settingsDraft = null
        showOrSwapPanel(route, direction = 0)
    }

    /** Pushes the current route onto the stack, frees its views, and swaps to [route] inside the same window. */
    fun pushPanel(route: PanelRoute) {
        if (host.isDestroyedOrFinishing) return
        suspendedForMemory = false
        activeRoute?.let { current ->
            saveActiveScrollOffset(current)
            if (current != route) {
                panelStack.addLast(current)
                while (panelStack.size > MAX_PANEL_STACK) panelStack.removeFirst()
            }
        }
        showOrSwapPanel(route, direction = 1)
    }

    /** Refreshes the current panel in place without tearing down the dialog window. */
    fun replacePanel(route: PanelRoute) {
        if (host.isDestroyedOrFinishing) return
        activeRoute?.let(::saveActiveScrollOffset)
        showOrSwapPanel(route, direction = 0, subtle = true)
    }

    /**
     * Temporarily suspends the current panel (freeing its Dialog window) while an AlertDialog
     * child picker (e.g., Manage groups / Tab actions) is shown.
     */
    fun suspendPanelForDialog() {
        activeRoute?.let { current ->
            saveActiveScrollOffset(current)
            panelStack.addLast(current)
            while (panelStack.size > MAX_PANEL_STACK) panelStack.removeFirst()
        }
        dismissActivePanelImmediate()
    }

    fun resumeSuspendedPanel() {
        if (host.isDestroyedOrFinishing || suspendedForMemory) return
        val previous = panelStack.removeLastOrNull() ?: return
        showOrSwapPanel(previous, direction = -1)
    }

    /**
     * Steps back one route inside the existing dialog window (zero flicker),
     * or slides out and destroys the dialog when at the root of the panel stack.
     */
    fun popPanel(fromDrag: Boolean = false) {
        if (host.isDestroyedOrFinishing || animatingOut) return
        val dialog = activePanel ?: run {
            val previous = panelStack.removeLastOrNull()
            if (previous != null) showOrSwapPanel(previous, direction = -1)
            return
        }
        val leavingRoute = activeRoute
        val previous = panelStack.removeLastOrNull()

        if (leavingRoute != null) {
            panelScrollY.remove(leavingRoute)
            if (leavingRoute == PanelRoute.Settings && panelStack.none { it == PanelRoute.Settings }) {
                settingsDraft = null
            }
        }

        // Nested panel: keep the SAME Dialog window open and swap only the inner content.
        if (previous != null && dialog.isShowing) {
            activeBox?.apply {
                animate().cancel()
                translationY = 0f
                scaleX = 1f
                scaleY = 1f
                alpha = 1f
            }
            showOrSwapPanel(previous, direction = -1)
            return
        }

        // Root panel: slide the sheet smoothly down and release the Dialog window.
        val box = activeBox
        if (box != null && shouldAnimate() && dialog.isShowing) {
            animatingOut = true
            val targetY = if (fromDrag) box.height.toFloat().coerceAtLeast(180f)
            else maxOf(host.palette().dp(48).toFloat(), box.translationY + host.palette().dp(28).toFloat())
            box.animate().cancel()
            box.animate()
                .translationY(targetY)
                .alpha(0f)
                .setDuration(135L)
                .setInterpolator(AccelerateInterpolator())
                .withEndAction {
                    animatingOut = false
                    dismissDialogCleanly(dialog)
                    syncBack()
                }
                .start()
        } else {
            dismissDialogCleanly(dialog)
            syncBack()
        }
    }

    /** Clears the entire panel stack and closes the active panel (for terminal actions). */
    fun closeAllPanels(animate: Boolean = false) {
        suspendedForMemory = false
        panelStack.clear()
        panelScrollY.clear()
        settingsDraft = null
        val dialog = activePanel ?: return
        val box = activeBox
        if (animate && box != null && shouldAnimate() && dialog.isShowing && !animatingOut) {
            animatingOut = true
            box.animate().cancel()
            box.animate()
                .translationY(host.palette().dp(36).toFloat())
                .alpha(0f)
                .setDuration(120L)
                .setInterpolator(AccelerateInterpolator())
                .withEndAction {
                    animatingOut = false
                    dismissDialogCleanly(dialog)
                    syncBack()
                }
                .start()
        } else {
            animatingOut = false
            dismissDialogCleanly(dialog)
            syncBack()
        }
    }

    private fun saveActiveScrollOffset(route: PanelRoute) {
        val y = activeScroll?.scrollY ?: 0
        if (y > 0) panelScrollY[route] = y else panelScrollY.remove(route)
    }

    private fun disposeActiveContentOnly() {
        val dispose = activeDispose
        activeDispose = null
        activeTrim = null
        activeScroll?.animate()?.cancel()
        activeContentHost?.removeAllViews()
        activeScroll = null
        dispose?.invoke()
    }

    private fun dismissActivePanelImmediate() {
        animatingOut = false
        activePanel?.let(::dismissDialogCleanly)
    }

    private fun dismissDialogCleanly(dialog: ManagedPanelDialog) {
        unregisterDialogBackAnim(dialog)
        val dispose = if (activePanel === dialog) activeDispose else null
        if (activePanel === dialog) {
            activeBox?.animate()?.cancel()
            activeScroll?.animate()?.cancel()
            activeContentHost?.removeAllViews()
            activePanel = null
            activeBox = null
            activeTitleView = null
            activeCloseBtn = null
            activeContentHost = null
            activeScroll = null
            activeRoute = null
            activeDispose = null
            activeTrim = null
        }
        dialog.programmaticDismiss = true
        runCatching { if (dialog.isShowing) dialog.dismiss() }
        dispose?.invoke()
    }

    private fun showOrSwapPanel(route: PanelRoute, direction: Int, subtle: Boolean = false) {
        val c = host.palette()
        val needsSecure = isSensitiveRoute(route)
        val existing = activePanel
        if (existing != null && existing.isShowing && !animatingOut &&
            activeDialogDark == c.dark && (!needsSecure || activeDialogSecure)
        ) {
            swapContentInsideDialog(existing, route, direction, subtle)
            return
        }

        // First panel (or theme/security escalation): create one fresh window with FLAG_SECURE set BEFORE show().
        dismissActivePanelImmediate()
        createAndShowDialog(route, needsSecure, direction, subtle)
    }

    private fun swapContentInsideDialog(
        dialog: ManagedPanelDialog,
        route: PanelRoute,
        direction: Int,
        subtle: Boolean
    ) {
        val c = host.palette()
        val contentHost = activeContentHost ?: return

        // Immediately release previous panel's views and resources (e.g. ReadingLog index).
        disposeActiveContentOnly()

        activeRoute = route
        activeTitleView?.text = host.panelTitle(route)
        activeCloseBtn?.contentDescription = if (panelStack.isNotEmpty()) "Back" else "Dismiss"

        val body = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, 0, 0, c.dp(32))
        }
        val scroll = ScrollView(activity).apply {
            layoutParams = FrameLayout.LayoutParams(-1, -1)
            addView(body)
        }
        activeScroll = scroll
        activeDispose = host.renderPanel(route, body, dialog)
        contentHost.addView(scroll)

        panelScrollY[route]?.takeIf { it > 0 }?.let { savedY ->
            scroll.post { if (activeScroll === scroll) scroll.scrollTo(0, savedY) }
        }

        if (shouldAnimate() && !subtle && direction != 0) {
            val shift = c.dp(22).toFloat() * direction
            scroll.translationX = shift
            scroll.alpha = 0.72f
            scroll.animate()
                .translationX(0f)
                .alpha(1f)
                .setDuration(150L)
                .setInterpolator(DecelerateInterpolator())
                .start()
        }
        syncBack()
    }

    private fun createAndShowDialog(
        route: PanelRoute,
        secure: Boolean,
        direction: Int,
        subtle: Boolean
    ) {
        val c = host.palette()
        val dialog = ManagedPanelDialog(activity)
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        dialog.setCanceledOnTouchOutside(true)

        val baseBottomPad = c.dp(16)
        val box = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(c.dp(16), c.dp(12), c.dp(16), baseBottomPad)
        }
        box.addView(
            View(activity).apply { background = c.tile(c.border, 2) },
            LinearLayout.LayoutParams(c.dp(38), c.dp(4)).apply {
                gravity = Gravity.CENTER_HORIZONTAL
                bottomMargin = c.dp(12)
            }
        )
        val header = LinearLayout(activity).apply { gravity = Gravity.CENTER_VERTICAL }
        val titleView = TextView(activity).apply {
            text = host.panelTitle(route)
            textSize = 28f
            setTextColor(c.ink)
            typeface = InkFonts.heading(context)
            fontFeatureSettings = "tnum"
            setLineSpacing(0f, 1.08f)
            setPadding(c.dp(14), c.dp(8), c.dp(14), c.dp(8))
        }
        val closeBtn = Button(activity).apply {
            c.command(this, Glyph.CLOSE)
            contentDescription = if (panelStack.isNotEmpty()) "Back" else "Dismiss"
            setOnClickListener { popPanel() }
        }
        header.addView(titleView, LinearLayout.LayoutParams(0, -2, 1f))
        header.addView(closeBtn)
        box.addView(header)
        box.addView(
            View(activity).apply { setBackgroundColor(c.border) },
            LinearLayout.LayoutParams(-1, 1).apply {
                setMargins(c.dp(12), c.dp(10), c.dp(12), c.dp(8))
            }
        )

        val contentHost = FrameLayout(activity)
        val body = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, 0, 0, c.dp(32))
        }
        val scroll = ScrollView(activity).apply {
            layoutParams = FrameLayout.LayoutParams(-1, -1)
            addView(body)
        }
        contentHost.addView(scroll)
        box.addView(contentHost, LinearLayout.LayoutParams(-1, 0, 1f))

        activeRoute = route
        activePanel = dialog
        activeBox = box
        activeTitleView = titleView
        activeCloseBtn = closeBtn
        activeContentHost = contentHost
        activeScroll = scroll
        activeDialogDark = c.dark
        activeDialogSecure = secure

        // Configure window BEFORE show() and BEFORE renderPanel() so FLAG_SECURE never flashes.
        dialog.setContentView(box)
        dialog.window?.apply {
            setBackgroundDrawable(c.tile(c.paper, 24))
            setGravity(Gravity.BOTTOM)
            setWindowAnimations(0)
            setDimAmount(0.42f)
            if (secure) addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            if (Build.VERSION.SDK_INT < 30) {
                @Suppress("DEPRECATION")
                setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
            } else {
                ViewCompat.setOnApplyWindowInsetsListener(box) { view, insets ->
                    val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
                    view.setPadding(view.paddingLeft, view.paddingTop, view.paddingRight, baseBottomPad + ime)
                    insets
                }
            }
        }

        activeDispose = host.renderPanel(route, body, dialog)

        if (Build.VERSION.SDK_INT < 34) {
            dialog.onBackPressedDispatcher.addCallback(dialog, object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() = popPanel()
            })
        }

        dialog.setOnDismissListener {
            unregisterDialogBackAnim(dialog)
            if (!dialog.programmaticDismiss && activePanel === dialog) {
                val dispose = activeDispose
                activePanel = null
                activeBox = null
                activeTitleView = null
                activeCloseBtn = null
                activeContentHost = null
                activeScroll = null
                activeRoute = null
                activeDispose = null
                activeTrim = null
                panelStack.clear()
                panelScrollY.clear()
                settingsDraft = null
                dispose?.invoke()
                syncBack()
            }
        }

        dialog.show()

        // Predictive back gesture inside ComponentDialog on Android 14+ (API 34+).
        // Registered after show() so it takes priority over Dialog's default cancel callback.
        if (Build.VERSION.SDK_INT >= 34) {
            dialog.backAnimCallback = Api34Back.register(
                dispatcher = dialog.onBackInvokedDispatcher,
                onProgressed = { event ->
                    if (!shouldAnimate() || animatingOut) return@register
                    val p = event.progress.coerceIn(0f, 1f)
                    if (panelStack.isNotEmpty()) {
                        activeScroll?.translationX = c.dp(24) * p
                    } else {
                        box.translationY = c.dp(36) * p
                    }
                },
                onCancelled = {
                    if (animatingOut) return@register
                    activeScroll?.animate()?.translationX(0f)?.setDuration(120L)?.start()
                    box.animate().translationY(0f).setDuration(120L).start()
                },
                onInvoked = { popPanel() }
            )
        }

        dialog.window?.setLayout(
            minOf(activity.resources.displayMetrics.widthPixels, c.dp(720)),
            (activity.resources.displayMetrics.heightPixels * 0.87).toInt()
        )

        panelScrollY[route]?.takeIf { it > 0 }?.let { savedY ->
            scroll.post { if (activeScroll === scroll) scroll.scrollTo(0, savedY) }
        }

        var startY = 0f
        header.setOnTouchListener { _, e ->
            when (e.actionMasked) {
                MotionEvent.ACTION_DOWN -> startY = e.rawY
                MotionEvent.ACTION_MOVE -> box.translationY = maxOf(0f, e.rawY - startY)
                else -> {
                    if (box.translationY > c.dp(55)) popPanel(fromDrag = true)
                    else box.animate().translationY(0f).setDuration(120L).start()
                }
            }
            true
        }

        // Slide up smoothly at full opacity (no low-alpha dark flash against the dim scrim).
        if (shouldAnimate() && !subtle) {
            box.translationY = c.dp(if (direction < 0) 24 else 40).toFloat()
            box.animate()
                .translationY(0f)
                .setDuration(170L)
                .setInterpolator(DecelerateInterpolator())
                .start()
        }
        syncBack()
    }

    private inner class ManagedPanelDialog(context: Context) : ComponentDialog(context) {
        var programmaticDismiss = false
        var backAnimCallback: Any? = null
        override fun cancel() = popPanel()
    }

    // ------------------------------------------------------------
    // Top-Level Surface Stack (NativeHome / InkStudio / Shield / Reader)
    // ------------------------------------------------------------

    /** Resets surface history to [route] (used during cold launch or after all tabs close). */
    fun resetSurface(route: SurfaceRoute, baseStack: List<SurfaceRoute> = emptyList()) {
        cancelPendingInkBack()
        surfaceBackStack.clear()
        for (item in baseStack) {
            if (item != route) surfaceBackStack.addLast(item)
        }
        currentSurface = route
        syncBack()
    }

    /** Removes Reader from the back stack once all tabs have been closed. */
    fun onAllTabsClosed() {
        surfaceBackStack.removeAll { it == SurfaceRoute.Reader }
        syncBack()
    }

    /** Navigates forward to [target], pushing the outgoing surface without cycles. */
    fun navigateTo(target: SurfaceRoute) {
        if (host.isDestroyedOrFinishing) return
        if (currentSurface == target) {
            syncBack()
            return
        }
        switchSurface(target, pushCurrent = true, fromBack = false)
    }

    /** Called when Shield Dashboard opens from inside Ink Studio (#launch31) or from Reader/Home. */
    fun onShieldDashboardOpened() {
        if (currentSurface == SurfaceRoute.ShieldDashboard) return
        surfaceBackStack.removeAll { it == SurfaceRoute.ShieldDashboard }
        surfaceBackStack.addLast(currentSurface)
        while (surfaceBackStack.size > MAX_SURFACE_STACK) surfaceBackStack.removeFirst()
        currentSurface = SurfaceRoute.ShieldDashboard
        syncBack()
    }

    /** Called when Shield Dashboard closes via #close31 or Back. */
    fun onShieldDashboardClosed() {
        if (currentSurface != SurfaceRoute.ShieldDashboard) {
            syncBack()
            return
        }
        val previous = surfaceBackStack.removeLastOrNull() ?: SurfaceRoute.NativeHome
        switchSurface(previous, pushCurrent = false, fromBack = true)
    }

    /** Called when user taps "Return to <site>" inside Ink Studio. */
    fun returnToReaderFromInk() {
        if (surfaceBackStack.lastOrNull() == SurfaceRoute.Reader) {
            popSurface()
        } else {
            navigateTo(SurfaceRoute.Reader)
        }
    }

    /** Pops the previous top-level surface sequentially. */
    fun popSurface(): Boolean {
        val previous = surfaceBackStack.removeLastOrNull() ?: return false
        switchSurface(previous, pushCurrent = false, fromBack = true)
        return true
    }

    private fun switchSurface(target: SurfaceRoute, pushCurrent: Boolean, fromBack: Boolean) {
        cancelPendingInkBack()
        resetSurfacePreview(animate = false)
        dismissTransientDialogs()
        val previous = currentSurface
        if (pushCurrent) {
            surfaceBackStack.removeAll { it == target || it == previous }
            surfaceBackStack.addLast(previous)
            while (surfaceBackStack.size > MAX_SURFACE_STACK) surfaceBackStack.removeFirst()
        }
        currentSurface = target
        val animate = shouldAnimate()
        val sharedInkWebView = (previous == SurfaceRoute.ShieldDashboard && target == SurfaceRoute.InkStudio) ||
            (previous == SurfaceRoute.InkStudio && target == SurfaceRoute.ShieldDashboard)

        when (previous) {
            SurfaceRoute.NativeHome -> if (target != SurfaceRoute.NativeHome) host.leaveNativeHome()
            SurfaceRoute.InkStudio, SurfaceRoute.ShieldDashboard -> if (!sharedInkWebView && target != previous) {
                host.leaveInkStudio(scheduleIdleRelease = target == SurfaceRoute.NativeHome)
            }
            SurfaceRoute.Reader -> if (target != SurfaceRoute.Reader) host.leaveReader()
        }

        when (target) {
            SurfaceRoute.NativeHome -> host.enterNativeHome(animate)
            SurfaceRoute.InkStudio -> host.enterInkStudio(
                animate = animate && !sharedInkWebView,
                fromShield = previous == SurfaceRoute.ShieldDashboard
            )
            SurfaceRoute.ShieldDashboard -> host.enterShieldDashboard(animate && !sharedInkWebView)
            SurfaceRoute.Reader -> host.enterReader(animate && !fromBack)
        }
        syncBack()
    }

    /** Smooth slide-in for pure native views only; never lowers alpha on WebViews. */
    fun animateSurfaceIn(view: View?, animate: Boolean) {
        if (view == null || !animate || !shouldAnimate()) return
        if (view is android.webkit.WebView || currentSurface != SurfaceRoute.NativeHome) {
            view.alpha = 1f
            view.translationY = 0f
            return
        }
        view.animate().cancel()
        view.alpha = 1f
        view.translationY = host.palette().dp(10).toFloat()
        view.animate()
            .translationY(0f)
            .setDuration(140L)
            .setInterpolator(DecelerateInterpolator())
            .start()
    }

    // ------------------------------------------------------------
    // Unified Back-Press Dispatcher
    // ------------------------------------------------------------

    fun syncBack() {
        val atRootHome = currentSurface == SurfaceRoute.NativeHome &&
            surfaceBackStack.isEmpty() &&
            !host.hasVideoView &&
            !host.isImmersiveReading &&
            !host.isUrlBarFocused &&
            !host.isInkShown &&
            activePanel?.isShowing != true
        syncActivityBack(!atRootHome)
    }

    fun handleBack() {
        if (host.isDestroyedOrFinishing) return

        // 1. Fullscreen HTML5 video
        if (host.hasVideoView) {
            host.exitVideo()
            syncBack()
            return
        }

        // 2. Active managed panel (fallback if dispatched to Activity)
        if (activePanel?.isShowing == true) {
            popPanel()
            return
        }

        // 3. Focused address bar -> unfocus & restore address first
        if (host.isUrlBarFocused) {
            host.clearUrlBarFocus()
            syncBack()
            return
        }

        // 4. Immersive / focus reading mode
        if (host.isImmersiveReading) {
            host.exitImmersiveReading()
            syncBack()
            return
        }

        // 5. Shield Dashboard overlay inside Ink WebView
        if (host.isShieldCenterOpen && host.isInkShown) {
            if (host.isInkReady) host.dismissShieldCenterInWeb()
            else onShieldDashboardClosed()
            return
        }

        // 6. Ink Studio (unwind dialog/popover -> HUD -> #studio -> previous surface)
        if (host.isInkShown) {
            if (!host.isInkReady) {
                popInkStudioSurface()
                return
            }
            if (inkBackPending) return
            inkBackPending = true
            val token = ++inkBackToken
            val timeout = Runnable {
                if (inkBackPending && inkBackToken == token) {
                    inkBackPending = false
                    inkBackTimeout = null
                    popInkStudioSurface()
                }
            }
            inkBackTimeout = timeout
            mainHandler.postDelayed(timeout, INK_BACK_TIMEOUT_MS)
            host.evaluateInkBack { handled ->
                if (!inkBackPending || inkBackToken != token) return@evaluateInkBack
                cancelPendingInkBack()
                if (!handled && !host.isDestroyedOrFinishing) {
                    popInkStudioSurface()
                }
            }
            return
        }

        // 7. Website Reader (WebView history -> hibernate & pop to parent tab / Ink Studio / Main Home)
        if (currentSurface == SurfaceRoute.Reader) {
            if (host.canBrowserGoBack) {
                host.browserGoBack()
                syncBack()
                return
            }
            val origin = host.activeTabOrigin
            if (host.isActiveTabBlank) {
                host.closeBlankActiveTab()
            } else {
                host.hibernateActiveTabForBack()
            }
            if (origin is TabOrigin.ParentTab && host.tryReturnToParentTab(origin.tabId)) {
                syncBack()
                return
            }
            if (!popSurface()) {
                val fallback = if (origin is TabOrigin.InkStudio) SurfaceRoute.InkStudio else SurfaceRoute.NativeHome
                switchSurface(fallback, pushCurrent = false, fromBack = true)
            }
            return
        }

        // 8. Non-root fallback or exit from root NativeHome
        if (!popSurface()) {
            unregisterActivityBackAnim()
            backCallback.isEnabled = false
            activity.onBackPressedDispatcher.onBackPressed()
        }
    }

    private fun popInkStudioSurface() {
        if (!popSurface()) {
            switchSurface(SurfaceRoute.NativeHome, pushCurrent = false, fromBack = true)
        }
    }

    private fun cancelPendingInkBack() {
        inkBackToken++
        inkBackPending = false
        inkBackTimeout?.let { mainHandler.removeCallbacks(it) }
        inkBackTimeout = null
    }

    // ------------------------------------------------------------
    // Tiered Memory Pressure Relief & Resume Restoration
    // ------------------------------------------------------------

    @Suppress("DEPRECATION")
    fun onMemoryPressure(level: Int) {
        // 1. Drop scroll offsets for inactive routes and prune dead transient refs.
        val current = activeRoute
        panelScrollY.keys.retainAll { it == current }
        pruneTransientDialogs()

        // 2. Ask the active panel to drop heavy internal caches (indexes, offscreen bitmaps) without closing.
        activeTrim?.invoke(level)

        // 3. Don't wait out the idle timer for a hidden Ink WebView under memory pressure.
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            host.releaseIdleInkNow()
        }

        // 4. App is backgrounded: release read-only panel Dialog windows completely,
        //    sparing form-entry panels (Settings, ClearData) so unsaved input isn't lost.
        if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND) {
            val route = activeRoute
            if (route != null && !isFormPanel(route) && !suspendedForMemory) {
                saveActiveScrollOffset(route)
                panelStack.addLast(route)
                dismissActivePanelImmediate()
                suspendedForMemory = true
            } else if (route == null && panelStack.isNotEmpty() && !suspendedForMemory) {
                // Keep a panel that was suspended for an AlertDialog closed until onResume().
                suspendedForMemory = true
            }
            dismissTransientDialogs()
        }
    }

    fun onActivityResume() {
        if (!suspendedForMemory || host.isDestroyedOrFinishing) return
        suspendedForMemory = false
        resumeSuspendedPanel()
    }

    fun destroy() {
        suspendedForMemory = false
        cancelPendingInkBack()
        resetSurfacePreview(animate = false)
        unregisterActivityBackAnim()
        backCallback.isEnabled = false
        dismissTransientDialogs()
        panelStack.clear()
        panelScrollY.clear()
        surfaceBackStack.clear()
        settingsDraft = null
        dismissActivePanelImmediate()
    }
}