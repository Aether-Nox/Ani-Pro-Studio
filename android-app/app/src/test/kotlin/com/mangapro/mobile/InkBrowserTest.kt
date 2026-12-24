package com.mangapro.mobile

import org.junit.Assert.*
import org.junit.Test

class InkBrowserTest {
    @Test fun artworkBoundaries() {
        val prints = (1..12).map { HomeScene.artwork("seasons",false,it) }
        assertEquals(listOf("winter","winter","spring","spring","spring","day","day","day","night","night","night","winter"), prints)
        assertEquals("night", HomeScene.artwork("midnight",true,3))
        assertEquals("day", HomeScene.artwork(null,false,12))
    }
    @Test fun queryNeverSkipsKnownMatches() {
        val index = VisitIndex()
        index.add(1,"Ink 마법 漫画ページ Chapter 03")
        for (s in listOf("","In","마법","漫画ページ","CHAPTER 03")) assertTrue(index.candidate(1,s))
        assertFalse(index.candidate(1,"Unrelated example reader"))
        index.reset()
        assertTrue(index.candidate(1,"Unrelated example reader"))
    }
    @Test fun overBudgetFallsBackToDatabase() {
        val index = VisitIndex()
        index.add(0,"i".repeat(131))
        assertTrue(index.candidate(0,"unindexed"))
        for (i in 1L..513L) index.add(i,"comic")
        assertFalse(index.candidate(512,"fallback"))
        assertTrue(index.candidate(513,"fallback"))
    }
}
