package com.mangapro.mobile

import android.os.Bundle
import android.os.SystemClock
import android.webkit.WebView
import androidx.webkit.ScriptHandler
import java.util.UUID

/** Pure memory-budget & LRU policy kept free of Android view state for JVM unit testing. */
internal object TabPoolPolicy {
    const val MAX_TABS = 24
    const val MAX_GROUPS = 8
    const val LOW_AVAIL_BYTES = 512L * 1024L * 1024L

    val GROUP_COLORS = intArrayOf(
        0xFFC74D2F.toInt(), // Vermilion Ink
        0xFF2B6CB0.toInt(), // Cobalt
        0xFF2F855A.toInt(), // Jade
        0xFF805AD5.toInt(), // Violet
        0xFFD69E2E.toInt(), // Amber
        0xFFB83280.toInt()  // Rose
    )

    fun maxLiveWebViews(
        profile: String,
        isLowRamDevice: Boolean,
        lowMemory: Boolean,
        availMemBytes: Long
    ): Int {
        if (profile == "eco" || isLowRamDevice || lowMemory || availMemBytes in 1 until LOW_AVAIL_BYTES) {
            return 1
        }
        return when (profile) {
            "performance" -> 3
            else -> 2
        }
    }

    /** Returns the IDs of live tabs that must be evicted (oldest-used first) to keep total <= cap. */
    fun evictionOrder(
        liveTabs: List<Pair<String, Long>>,
        keepId: String,
        cap: Int
    ): List<String> {
        val safeCap = cap.coerceAtLeast(1)
        val candidates = liveTabs.filter { it.first != keepId }.sortedBy { it.second }
        val excess = (candidates.size + 1) - safeCap
        return if (excess <= 0) emptyList() else candidates.take(excess).map { it.first }
    }
}

internal class TabGroup(
    val id: String = UUID.randomUUID().toString(),
    var name: String,
    var color: Int,
    val tabs: MutableList<TabSession> = mutableListOf()
)

internal class TabSession(
    val id: String = UUID.randomUUID().toString(),
    var groupId: String,
    val navigation: NavigationPolicy
) {
    var noRecord = false
    @Volatile var url: String = ""
    @Volatile var title: String = "New Tab"
    @Volatile var host: String? = null
    @Volatile var scrollY: Int = 0
    @Volatile var paused: Boolean = false
    @Volatile var compatible: Boolean = false
    val permitEvent = java.util.UUID.randomUUID().toString()
    @Volatile var tempAllowHost: String? = null
    @Volatile var popupGuardUntil: Long = 0L
    @Volatile var popupDialogOpen: Boolean = false
    var origin: TabOrigin = TabOrigin.NativeHome

    var pinned = false
    var preview: ByteArray? = null
    var previewEpoch = 0
    var previewReady = false
    var savedState: Bundle? = null
    var pendingRestoreScrollY: Int = 0
    var lastUsedAt: Long = SystemClock.elapsedRealtime()
    var lastRecoveryAt: Long = -60000L
    var captureAllowed: Boolean = false

    var webView: WebView? = null
    var faviconHost: String? = null
    var earlyHost: String? = null
    var earlyHandler: ScriptHandler? = null
    val docStartHandlers: MutableList<ScriptHandler> = mutableListOf()
    // Bounded LRU of document-start scriptlet/cosmetic handlers for embedded player iframe origins (UI thread only).
    val subframeHandlers: LinkedHashMap<String, ScriptHandler> = LinkedHashMap(8, 0.75f, true)
    // Thread-safe deduplication set checked from shouldInterceptRequest (IO thread) before scheduling UI registration.
    @Volatile var subframeQueued = SubframeQueue()
        private set
    fun resetSubframes() {
        subframeHandlers.clear()
        subframeQueued = SubframeQueue()
    }

    val isLive: Boolean get() = webView != null

    fun shortLabel(): String {
        val cleanTitle = title.trim()
        if (cleanTitle.isNotEmpty() && cleanTitle != "New Tab" && !cleanTitle.startsWith("https://")) {
            return cleanTitle.take(18)
        }
        val bareHost = host?.removePrefix("www.")?.takeIf { it.isNotBlank() }
        return bareHost?.take(18) ?: "New Tab"
    }

    fun touch() {
        lastUsedAt = SystemClock.elapsedRealtime()
    }
}
// One queue per document-start policy. Keep four registration slots plus four in flight.
internal class SubframeQueue {
    private val origins = HashSet<String>()
    @Synchronized fun reserve(origin: String): Boolean = origins.size < 8 && origins.add(origin)
    @Synchronized fun remove(origin: String) { origins.remove(origin) }
}

// Add near the bottom of TabModels.kt:
internal sealed interface TabOrigin {
    data object NativeHome : TabOrigin
    data object InkStudio : TabOrigin
    data object External : TabOrigin
    data class ParentTab(val tabId: String) : TabOrigin
}