package com.mangapro.mobile

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Outline
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.os.PowerManager
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.graphics.ColorUtils
import com.mangapro.mobile.ReaderChrome.Glyph
import kotlin.math.abs

/** Compact floating sphere-tab dock (zero breaking changes to MainActivity / TabModels).
 *  - Left: group color sphere (tap: groups, hold: tab actions) + Back (tap: back, hold: forward)
 *  - Center: scrollable site-icon orbs with fading edges (tap: switch, tap active: scroll to top,
 *            hold: tab actions, swipe horizontally: switch tab, swipe up: tab overview)
 *  - Right: New tab + (hold: close current tab) + Chrome-style tab counter badge (hold: recent)
 */
internal class BottomTabStrip(
    context: Context,
    val onGroupClick: () -> Unit,
    val onSelectTab: (TabSession) -> Unit,
    val onCloseTab: (TabSession) -> Unit,
    val onTabLongPress: (TabSession) -> Unit,
    val onNewTab: () -> Unit,
    val onOverviewClick: () -> Unit,
    val back: () -> Unit,
    val forward: () -> Unit,
    val recent: () -> Unit
) : LinearLayout(context) {

    private data class CachedIcon(
        val host: String?,
        val sourceKey: Long,
        val bitmap: Bitmap
    )

    private enum class GestureMode { NONE, SWIPE_HORIZONTAL, SWIPE_UP }

    private var darkMode = false
    private var chrome = ReaderChrome(context, false)
    private var tabs = listOf<TabSession>()
    private var active: TabSession? = null
    private var groupColor: Int = TabPoolPolicy.GROUP_COLORS[0]
    private var totalCount = 0
    private var lastCount = -1
    private var lastSignature = ""
    private var activeOrbView: View? = null

    // Lightweight in-memory favicon cache keyed by tab ID.
    // Obsolete bitmaps are queued here and recycled only AFTER orb ImageViews release them.
    private val iconCache = HashMap<String, CachedIcon>()
    private val pendingRecycle = ArrayList<Bitmap>()

    // The platform icon callback is authoritative; a stale WebView.favicon may belong to another host.
    private val faviconDelaysMs = longArrayOf(650L, 1800L, 4200L)
    private var faviconRetryTabId: String? = null
    private var faviconRetryHost: String? = null
    private var faviconRetryStep = 0
    private val faviconRetryRunnable = Runnable { runFaviconRetry() }

    private val groupDot = GradientDrawable().apply { shape = GradientDrawable.OVAL }
    private var backBtnView: ImageButton? = null
    private var countWrapView: FrameLayout? = null

    private val orbRow = LinearLayout(context).apply {
        orientation = HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
    }
    private val orbScroll = HorizontalScrollView(context).apply {
        isHorizontalScrollBarEnabled = false
        isVerticalScrollBarEnabled = false
        overScrollMode = View.OVER_SCROLL_NEVER
        isHorizontalFadingEdgeEnabled = true
        isFillViewport = false
        addView(orbRow, FrameLayout.LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.MATCH_PARENT))
    }
    private val countText = TextView(context).apply {
        gravity = Gravity.CENTER
        typeface = InkFonts.meta(context)
        fontFeatureSettings = "tnum"
        textSize = 11f
        includeFontPadding = false
    }
    private val circleOutline = object : ViewOutlineProvider() {
        override fun getOutline(view: View, outline: Outline) {
            outline.setOval(0, 0, view.width, view.height)
        }
    }

    private var animateGesture=false
    private var gestureCancelled=false
    private var scrollToTopAnimator:ObjectAnimator?=null
    private var downX = 0f
    private var downY = 0f
    private var gestureMode = GestureMode.NONE
    private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop.toFloat()
    private val swipeThreshold = maxOf(resources.displayMetrics.density * 36f, touchSlop * 2f)
    private val swipeUpThreshold = maxOf(resources.displayMetrics.density * 34f, touchSlop * 2f)
    private val maxDragPx = resources.displayMetrics.density * 18f
    private val maxLiftPx = resources.displayMetrics.density * 10f

    init {
        orientation = HORIZONTAL
        visibility = GONE
        gravity = Gravity.CENTER_VERTICAL
        isHorizontalScrollBarEnabled = false
        isVerticalScrollBarEnabled = false
        clipToOutline = true

        // Keep active orb visible after rotation, split-screen, or tab bar resizing
        orbScroll.addOnLayoutChangeListener { _, left, _, right, _, oldLeft, _, oldRight, _ ->
            if ((right - left) != (oldRight - oldLeft)) {
                centerActiveOrb(animate = false)
            }
        }
        orbRow.addOnLayoutChangeListener { _, left, _, right, _, oldLeft, _, oldRight, _ ->
            if ((right - left) != (oldRight - oldLeft)) {
                centerActiveOrb(animate = false)
            }
        }

        applyTheme(false)
    }

    // performLongClick otherwise plays Android's default pulse in addition to our own.
    private fun View.onStripHold(handler:()->Boolean){
        setOnLongClickListener {
            val before=isHapticFeedbackEnabled
            try{handler()}finally{
                isHapticFeedbackEnabled=false
                post { isHapticFeedbackEnabled=before }
            }
        }
    }

    private fun isPowerSave(): Boolean =
        context.getSystemService(PowerManager::class.java)?.isPowerSaveMode == true

    private fun reduceMotion(): Boolean =
        isPowerSave() || !ValueAnimator.areAnimatorsEnabled()

    fun applyTheme(dark: Boolean) {
        darkMode = dark
        chrome = ReaderChrome(context, dark)
        lastSignature = ""
        val c = chrome
        scrollToTopAnimator?.cancel()
        clearOrbViews()
        recyclePendingBitmaps()
        removeAllViews()

        val pillFill = ColorUtils.setAlphaComponent(c.paper, if (dark) 242 else 246)
        background = c.tile(pillFill, 22, c.border)
        elevation = c.dp(5).toFloat()
        setPadding(c.dp(5), c.dp(2), c.dp(5), c.dp(2))
        minimumHeight = c.dp(44)
        orbScroll.setFadingEdgeLength(c.dp(16))

        // 1. Group color sphere (tap = tab groups, hold = active tab actions)
        val groupBtn = FrameLayout(context).apply {
            contentDescription = "Switch or manage tab groups"
            background = c.touch(Color.TRANSPARENT, 18)
            val dot = View(context).apply {
                groupDot.setColor(groupColor)
                background = groupDot
            }
            addView(dot, FrameLayout.LayoutParams(c.dp(10), c.dp(10), Gravity.CENTER))
            setOnClickListener { haptic(HapticKind.TAP); onGroupClick() }
            onStripHold { active?.let { t -> haptic(HapticKind.TICK); onTabLongPress(t) }; true }
        }
        addView(groupBtn, LayoutParams(c.dp(32), c.dp(38)))

        // 2. Back button (tap = back, hold = forward)
        // 2. Back button (tap = back in tab history, hold = forward; never closes the app)
        val backBtn = ImageButton(context).apply {
            contentDescription = "Back (hold for forward)"
            scaleType = ImageView.ScaleType.CENTER
            setImageDrawable(c.icon(Glyph.BACK, c.ink, 18))
            background = c.touch(Color.TRANSPARENT, 18)
            setOnClickListener {
                val wv = active?.webView
                if (wv != null && runCatching { wv.canGoBack() }.getOrDefault(false)) {
                    haptic(HapticKind.TAP)
                    back()
                    post { updateNavHints() }
                } else {
                    haptic(HapticKind.REJECT)
                    if (!reduceMotion()) {
                        animate().cancel()
                        translationX = -chrome.dp(3).toFloat()
                        animate().translationX(0f).setDuration(120L).start()
                    }
                }
            }
            onStripHold {
                val wv = active?.webView
                if (wv != null && runCatching { wv.canGoForward() }.getOrDefault(false)) {
                    haptic(HapticKind.TICK)
                    forward()
                    post { updateNavHints() }
                } else {
                    haptic(HapticKind.REJECT)
                }
                true
            }
        }
        backBtnView = backBtn
        addView(backBtn, LayoutParams(c.dp(34), c.dp(38)))

        // Hairline divider
        addView(
            View(context).apply { setBackgroundColor(c.border) },
            LayoutParams(c.dp(1), c.dp(18)).apply { marginStart = c.dp(2); marginEnd = c.dp(4) }
        )

        // 3. Center scrollable website-icon orbs
        (orbScroll.parent as? ViewGroup)?.removeView(orbScroll)
        addView(orbScroll, LayoutParams(0, c.dp(38), 1f))

        // Hairline divider
        addView(
            View(context).apply { setBackgroundColor(c.border) },
            LayoutParams(c.dp(1), c.dp(18)).apply { marginStart = c.dp(4); marginEnd = c.dp(2) }
        )

        // 4. New tab + (tap = new tab, hold = close active tab)
        val newBtn = ImageButton(context).apply {
            contentDescription = "New tab (hold to close tab)"
            scaleType = ImageView.ScaleType.CENTER
            setImageDrawable(c.icon(Glyph.PLUS, c.accent, 18))
            background = c.touch(c.tint, 17)
            setOnClickListener { haptic(HapticKind.TAP); onNewTab() }
            onStripHold { active?.let { t -> haptic(HapticKind.GESTURE_END); onCloseTab(t) }; true }
        }
        addView(newBtn, LayoutParams(c.dp(34), c.dp(34)).apply { marginEnd = c.dp(2) })

        // 5. Chrome-style rounded-square tab counter badge (tap = overview, hold = recent)
        val badgeBox = GradientDrawable().apply {
            setColor(Color.TRANSPARENT)
            cornerRadius = c.dp(5).toFloat()
            setStroke(c.dp(2), c.ink)
        }
        (countText.parent as? ViewGroup)?.removeView(countText)
        countText.apply {
            setTextColor(c.ink)
            background = InsetDrawable(badgeBox, c.dp(7), c.dp(8), c.dp(7), c.dp(8))
            contentDescription = "All tab groups"
            text = formatTabCount(totalCount)
            setOnClickListener { haptic(HapticKind.TAP); onOverviewClick() }
            onStripHold { haptic(HapticKind.TICK); recent(); true }
        }
        val countWrap = FrameLayout(context).apply {
            background = c.touch(Color.TRANSPARENT, 18)
            addView(countText, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        }
        countWrapView = countWrap
        addView(countWrap, LayoutParams(c.dp(36), c.dp(38)))

        updateNavHints()
        rebuildOrbs()
    }

    fun render(group: TabGroup?, tab: TabSession?, total: Int) {
        tabs = group?.tabs?.toList().orEmpty()
        if(tab!==active)scrollToTopAnimator?.cancel()
        active = tab
        groupColor = group?.color ?: TabPoolPolicy.GROUP_COLORS[0]
        totalCount = total
        groupDot.setColor(groupColor)
        updateTabCounter(total)
        updateNavHints()

        val iconChanged = syncFavicons()
        val sig = buildSignature()
        if (iconChanged || sig != lastSignature) {
            lastSignature = sig
            rebuildOrbs()
        } else {
            // Even when orb views didn't rebuild, recycle any non-displayed leftovers safely
            recyclePendingBitmaps()
        }
        scheduleFaviconRefreshIfNeeded()
    }

    fun notifyFaviconChanged(tab: TabSession, icon:Bitmap) {
        if (tabs.none { it===tab }) return
        if(tab===active)cancelFaviconRetry()
        if (syncFavicons(tab,icon)) {
            lastSignature = buildSignature()
            rebuildOrbs()
        }
    }

    private fun formatTabCount(total: Int): String = when {
        total <= 0 -> "0"
        total > 99 -> "99+"
        else -> total.toString()
    }

    private fun updateTabCounter(total: Int) {
        if(total!=lastCount)countText.text = formatTabCount(total)
        if (lastCount >= 0 && lastCount != total && !reduceMotion()) {
            countWrapView?.apply {
                animate().cancel()
                scaleX = 0.86f
                scaleY = 0.86f
                animate().scaleX(1f).scaleY(1f).setDuration(150L).start()
            }
        }
        lastCount = total
    }

    internal fun updateNavHints() {
        val canBack = runCatching { active?.webView?.canGoBack() == true }.getOrDefault(false)
        backBtnView?.alpha = if (canBack) 1f else 0.45f
    }

    private fun faviconSourceKey(bmp: Bitmap): Long =
        (System.identityHashCode(bmp).toLong() shl 32) xor
            ((bmp.width.toLong() shl 16) or (bmp.height.toLong() and 0xFFFFL))

    /** Syncs cached downscaled favicons without recycling anything while views still draw it. */
    private fun syncFavicons(source:TabSession?=null,icon:Bitmap?=null): Boolean {
        var changed = false
        val currentIds = HashSet<String>(tabs.size)
        val iconPx = chrome.dp(20).coerceAtLeast(16)

        for (t in tabs) {
            currentIds.add(t.id)
            val existing = iconCache[t.id]
            if (existing != null && existing.host != t.host) {
                pendingRecycle.add(existing.bitmap)
                iconCache.remove(t.id)
                changed = true
            }

            if(t.faviconHost==null || t.host!=t.faviconHost || (source!=null&&t!==source))continue
            // WebView may hand out a new Bitmap wrapper for the same favicon.
            // Only a new icon callback or a missing cache entry needs scaling.
            if (source == null && existing != null && existing.host == t.host && !existing.bitmap.isRecycled) continue
            val raw = (if(source===t)icon else runCatching { t.webView?.favicon }.getOrNull())
                ?.takeIf { !it.isRecycled && it.width > 0 && it.height > 0 } ?: continue
            val key = faviconSourceKey(raw)
            val current = iconCache[t.id]
            if (current != null && current.sourceKey == key && !current.bitmap.isRecycled) continue

            val scaled = runCatching { Bitmap.createScaledBitmap(raw, iconPx, iconPx, true) }.getOrNull() ?: continue
            val owned = if (scaled === raw) runCatching { raw.copy(Bitmap.Config.ARGB_8888, false) }.getOrNull() else scaled
            if (owned != null && !owned.isRecycled) {
                if (current != null) pendingRecycle.add(current.bitmap)
                iconCache[t.id] = CachedIcon(t.host, key, owned)
                changed = true
            }
        }

        val it = iconCache.entries.iterator()
        while (it.hasNext()) {
            val entry = it.next()
            if (entry.key !in currentIds) {
                pendingRecycle.add(entry.value.bitmap)
                it.remove()
                changed = true
            }
        }
        return changed
    }

    private fun cancelFaviconRetry() {
        removeCallbacks(faviconRetryRunnable)
        faviconRetryTabId = null
        faviconRetryHost = null
        faviconRetryStep = 0
    }

    private fun scheduleFaviconRefreshIfNeeded() {
        val t = active
        val needsIcon = t != null &&
            isAttachedToWindow &&
            visibility == VISIBLE &&
            !isPowerSave() &&
            t.isLive && t.faviconHost==t.host &&
            t.url.startsWith("https://") &&
            iconCache[t.id]?.takeIf { !it.bitmap.isRecycled } == null

        if (!needsIcon) {
            cancelFaviconRetry()
            return
        }
        if (faviconRetryTabId == t.id && faviconRetryHost == t.host) return

        removeCallbacks(faviconRetryRunnable)
        faviconRetryTabId = t.id
        faviconRetryHost = t.host
        faviconRetryStep = 0
        postDelayed(faviconRetryRunnable, faviconDelaysMs[0])
    }

    private fun runFaviconRetry() {
        if (!isAttachedToWindow || visibility != VISIBLE || isPowerSave()) {
            cancelFaviconRetry()
            return
        }
        val t = active
        if (t == null || t.id != faviconRetryTabId || t.host != faviconRetryHost) {
            cancelFaviconRetry()
            return
        }
        if (syncFavicons()) {
            lastSignature = buildSignature()
            rebuildOrbs()
        }
        if (iconCache[t.id]?.takeIf { !it.bitmap.isRecycled } != null) {
            cancelFaviconRetry()
            return
        }
        faviconRetryStep++
        if (faviconRetryStep < faviconDelaysMs.size) {
            postDelayed(faviconRetryRunnable, faviconDelaysMs[faviconRetryStep])
        } else {
            cancelFaviconRetry()
        }
    }

    private fun buildSignature(): String = buildString(tabs.size * 28 + 28) {
        append(darkMode).append('|').append(groupColor).append('|').append(active?.id).append('|')
        for (t in tabs) {
            val icon = iconCache[t.id]
            append(t.id).append(':')
                .append(t.host.orEmpty()).append(':').append(t.shortLabel()).append(':')
                .append(if (t.pinned) 'P' else '-')
                .append(if (t.isLive) 'L' else 'H')
                .append(':')
                .append(icon?.sourceKey ?: 0L)
                .append(';')
        }
    }

    private fun orbTint(host: String?): Int {
        if (host.isNullOrBlank()) return chrome.tint
        val base = TabPoolPolicy.GROUP_COLORS[(host.hashCode() and 0x7fffffff) % TabPoolPolicy.GROUP_COLORS.size]
        return ColorUtils.blendARGB(chrome.paper, base, if (darkMode) 0.34f else 0.18f)
    }

    private fun orbLetter(t: TabSession): String {
        val h = t.host?.removePrefix("www.")?.removePrefix("m.")?.trim()
        val ch = h?.firstOrNull { it.isLetterOrDigit() }
            ?: t.title.firstOrNull { it.isLetterOrDigit() }
            ?: '•'
        return ch.uppercaseChar().toString()
    }

    /** Detaches every ImageView drawable BEFORE any underlying Bitmap is recycled. */
    private fun clearOrbViews() {
        for (i in 0 until orbRow.childCount) {
            val orb = orbRow.getChildAt(i) as? ViewGroup ?: continue
            for (j in 0 until orb.childCount) {
                (orb.getChildAt(j) as? ImageView)?.setImageDrawable(null)
            }
        }
        orbRow.removeAllViews()
        activeOrbView = null
    }

    private fun recyclePendingBitmaps() {
        if (pendingRecycle.isEmpty()) return
        for (bmp in pendingRecycle) {
            if (!bmp.isRecycled) bmp.recycle()
        }
        pendingRecycle.clear()
    }

    fun cancelTabMotion(tab:TabSession){
        if(active!==tab)return
        scrollToTopAnimator?.cancel()
        scrollToTopAnimator=null
        cancelFaviconRetry()
    }

    private fun scrollActiveTabToTop(tab: TabSession, orb: View) {
        val wv = tab.webView ?: return
        if (wv.scrollY > 0) {
            haptic(HapticKind.TICK)
            if (reduceMotion()) {
                wv.scrollTo(0, 0)
            } else {
                scrollToTopAnimator?.cancel()
                scrollToTopAnimator=ObjectAnimator.ofInt(wv, "scrollY", wv.scrollY, 0).apply {
                    duration = 220L
                    start()
                }
            }
        } else if (!reduceMotion()) {
            orb.animate().cancel()
            orb.animate().scaleX(1.16f).scaleY(1.16f).setDuration(90L).withEndAction {
                orb.animate().scaleX(1.07f).scaleY(1.07f).setDuration(110L).start()
            }.start()
        }
    }

    private fun rebuildOrbs() {
        val c = chrome
        clearOrbViews()
        recyclePendingBitmaps()

        val orbSize = c.dp(28)
        val iconSize = c.dp(17)
        val reduce = reduceMotion()

        for (t in tabs) {
            val isCurrent = t === active
            val cachedBmp = iconCache[t.id]?.bitmap?.takeIf { !it.isRecycled }

            val ring = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(if (cachedBmp != null) c.card else orbTint(t.host))
                setStroke(
                    c.dp(if (isCurrent) 2 else 1),
                    if (isCurrent) c.accent else c.border
                )
            }

            val orb = FrameLayout(context).apply {
                isSelected=isCurrent
                contentDescription = t.shortLabel()
                background = ring
                alpha = when {
                    isCurrent -> 1f
                    t.isLive -> 0.88f
                    else -> 0.48f
                }
                if (isCurrent && !reduce) {
                    scaleX = 1.07f
                    scaleY = 1.07f
                }
                setOnClickListener {
                    if (t !== active) {
                        haptic(HapticKind.TAP)
                        onSelectTab(t)
                    } else {
                        scrollActiveTabToTop(t, this)
                    }
                }
                onStripHold {
                    haptic(HapticKind.TICK)
                    onTabLongPress(t)
                    true
                }
            }

            when {
                cachedBmp != null -> {
                    orb.addView(ImageView(context).apply {
                        setImageBitmap(cachedBmp)
                        scaleType = ImageView.ScaleType.CENTER_CROP
                        outlineProvider = circleOutline
                        clipToOutline = true
                    }, FrameLayout.LayoutParams(iconSize, iconSize, Gravity.CENTER))
                }
                t.url.isEmpty() -> {
                    orb.addView(ImageView(context).apply {
                        setImageDrawable(c.icon(Glyph.BOOK, if (isCurrent) c.accent else c.muted, 13))
                        scaleType = ImageView.ScaleType.CENTER
                    }, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
                }
                else -> {
                    orb.addView(TextView(context).apply {
                        text = orbLetter(t)
                        textSize = 11.5f
                        typeface = InkFonts.strong(context)
                        setTextColor(if (isCurrent) c.accent else c.ink)
                        gravity = Gravity.CENTER
                        includeFontPadding = false
                    }, FrameLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
                }
            }

            if (t.pinned) {
                orb.addView(View(context).apply {
                    background = GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setColor(c.accent)
                    }
                }, FrameLayout.LayoutParams(c.dp(5), c.dp(5), Gravity.TOP or Gravity.END))
            }

            orbRow.addView(orb, LayoutParams(orbSize, orbSize).apply {
                marginStart = c.dp(3)
                marginEnd = c.dp(3)
            })
            if (isCurrent) activeOrbView = orb
        }

        centerActiveOrb(animate = !reduce)
    }

    private fun centerActiveOrb(animate: Boolean) {
        val target = activeOrbView ?: return
        orbScroll.post {
            if (target !== activeOrbView || !target.isAttachedToWindow) return@post
            val maxScroll = (orbRow.width - orbScroll.width).coerceAtLeast(0)
            val scrollX = ((target.left + target.width / 2) - orbScroll.width / 2).coerceIn(0, maxScroll)
            if (animate && !reduceMotion()) orbScroll.smoothScrollTo(scrollX, 0)
            else orbScroll.scrollTo(scrollX, 0)
        }
    }

    private fun resetGesture(animateBack: Boolean) {
        gestureMode = GestureMode.NONE
        parent?.requestDisallowInterceptTouchEvent(false)
        orbScroll.animate().cancel()
        if (animateBack && animateGesture && (orbScroll.translationX != 0f || orbScroll.translationY != 0f)) {
            orbScroll.animate().translationX(0f).translationY(0f).setDuration(140L).start()
        } else {
            orbScroll.translationX = 0f
            orbScroll.translationY = 0f
        }
    }

    override fun dispatchTouchEvent(e:MotionEvent):Boolean {
        if(e.actionMasked==MotionEvent.ACTION_POINTER_DOWN){
            gestureCancelled=true
            resetGesture(false)
        }
        return super.dispatchTouchEvent(e)
    }

    override fun onInterceptTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                gestureCancelled=false
                animateGesture=!reduceMotion()
                downX = e.x
                downY = e.y
                gestureMode = GestureMode.NONE
            }
            MotionEvent.ACTION_MOVE -> {
                if (gestureMode == GestureMode.NONE && !gestureCancelled) {
                    val dx = e.x - downX
                    val dy = e.y - downY
                    if (dy < -swipeUpThreshold && abs(dy) > abs(dx) * 1.25f) {
                        gestureMode = GestureMode.SWIPE_UP
                        parent?.requestDisallowInterceptTouchEvent(true)
                    } else if (abs(dx) > swipeThreshold && abs(dx) > abs(dy) * 1.25f) {
                        val scrollDir = if (dx < 0) 1 else -1
                        val inOrbRail = downX >= orbScroll.left && downX <= orbScroll.right
                        if (!inOrbRail || !orbScroll.canScrollHorizontally(scrollDir)) {
                            gestureMode = GestureMode.SWIPE_HORIZONTAL
                            parent?.requestDisallowInterceptTouchEvent(true)
                        }
                    }
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                resetGesture(animateBack = true)
            }
        }
        return gestureMode != GestureMode.NONE
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.actionMasked) {
            MotionEvent.ACTION_MOVE -> {
                if (animateGesture && !gestureCancelled) {
                    when (gestureMode) {
                        GestureMode.SWIPE_HORIZONTAL -> if (tabs.size > 1) {
                            orbScroll.translationX = ((e.x - downX) * 0.24f).coerceIn(-maxDragPx, maxDragPx)
                        }
                        GestureMode.SWIPE_UP -> {
                            orbScroll.translationY = ((e.y - downY) * 0.18f).coerceIn(-maxLiftPx, 0f)
                        }
                        GestureMode.NONE -> Unit
                    }
                }
            }
            MotionEvent.ACTION_UP -> {
                val mode = gestureMode
                val dx = e.x - downX
                val dy = e.y - downY
                resetGesture(animateBack = true)
                when (mode) {
                    GestureMode.SWIPE_UP -> if (dy < -swipeUpThreshold) {
                        haptic(HapticKind.TICK)
                        onOverviewClick()
                    }
                    GestureMode.SWIPE_HORIZONTAL -> if (abs(dx) > swipeThreshold && tabs.size > 1) {
                        val i = tabs.indexOf(active)
                        if (i >= 0) {
                            val isRtl = layoutDirection == View.LAYOUT_DIRECTION_RTL
                            val step = if ((dx < 0) xor isRtl) 1 else tabs.size - 1
                            haptic(HapticKind.TICK)
                            onSelectTab(tabs[(i + step) % tabs.size])
                        }
                    }
                    GestureMode.NONE -> Unit
                }
            }
            MotionEvent.ACTION_CANCEL -> {
                resetGesture(animateBack = true)
            }
        }
        return true
    }

    override fun onVisibilityChanged(changedView: View, visibility: Int) {
        super.onVisibilityChanged(changedView, visibility)
        if (visibility != VISIBLE) {
            cancelFaviconRetry()
            resetGesture(animateBack = false)
        } else {
            scheduleFaviconRefreshIfNeeded()
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        // If reattached after a temporary detach, cleanly repopulate orbs & favicons
        if (tabs.isNotEmpty() && orbRow.childCount == 0) {
            syncFavicons()
            lastSignature = buildSignature()
            rebuildOrbs()
        }
        scheduleFaviconRefreshIfNeeded()
    }

    override fun onDetachedFromWindow() {
        scrollToTopAnimator?.cancel()
        scrollToTopAnimator=null
        super.onDetachedFromWindow()
        cancelFaviconRetry()
        resetGesture(animateBack = false)
        countWrapView?.animate()?.cancel()
        // Clear all ImageViews BEFORE recycling bitmaps so no view can ever draw a recycled bitmap
        clearOrbViews()
        for (entry in iconCache.values) {
            pendingRecycle.add(entry.bitmap)
        }
        iconCache.clear()
        recyclePendingBitmaps()
        lastSignature = ""
    }
}