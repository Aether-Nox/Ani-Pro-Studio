package com.mangapro.mobile

import org.junit.Assert.*
import org.junit.Test

class TabPoolTest {
    @Test fun profileAndMemoryPressureCaps() {
        val plenty = 2L * 1024 * 1024 * 1024
        val tight = 300L * 1024 * 1024
        assertEquals(1, TabPoolPolicy.maxLiveWebViews("eco", false, false, plenty))
        assertEquals(2, TabPoolPolicy.maxLiveWebViews("balanced", false, false, plenty))
        assertEquals(3, TabPoolPolicy.maxLiveWebViews("performance", false, false, plenty))
        // Low RAM or lowMemory flag forces cap down to 1 even in performance profile
        assertEquals(1, TabPoolPolicy.maxLiveWebViews("performance", true, false, plenty))
        assertEquals(1, TabPoolPolicy.maxLiveWebViews("performance", false, true, plenty))
        assertEquals(1, TabPoolPolicy.maxLiveWebViews("performance", false, false, tight))
    }

    @Test fun lruEvictionNeverEvictsActiveTab() {
        val live = listOf("a" to 100L, "b" to 300L, "c" to 200L, "d" to 400L)
        // Cap = 2, keeping "a" (oldest) -> evicts "c" (200) and "b" (300), keeps "a" and "d"
        assertEquals(listOf("c", "b"), TabPoolPolicy.evictionOrder(live, keepId = "a", cap = 2))
        // Cap = 1, keeping "b" -> evicts a, c, d in oldest-first order
        assertEquals(listOf("a", "c", "d"), TabPoolPolicy.evictionOrder(live, keepId = "b", cap = 1))
        // Already within cap -> no evictions
        assertTrue(TabPoolPolicy.evictionOrder(live.take(2), keepId = "a", cap = 2).isEmpty())
    }
}