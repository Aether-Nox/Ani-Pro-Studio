package com.mangapro.mobile

import org.junit.Assert.*
import org.junit.Test

class AdBlockEngineTest {
    @Test
    fun emptyKeyListReturnsSafeJsonError() {
        val translator = GeminiTranslator()
        val result = translator.translate(emptyList(), "English", "", "", "")
        assertTrue(result.contains("Add a Gemini API key"))
    }

    @Test
    fun domainHierarchyLogicMatchesSubdomainsOnly() {
        val blocked = setOf("doubleclick.net", "popads.net")
        fun matches(host: String): Boolean {
            var cur = host.lowercase()
            while (true) {
                if (blocked.contains(cur)) return true
                val dot = cur.indexOf('.')
                if (dot < 0) return false
                cur = cur.substring(dot + 1)
            }
        }
        assertTrue(matches("doubleclick.net"))
        assertTrue(matches("securepubads.g.doubleclick.net"))
        assertFalse(matches("notdoubleclick.net"))
        assertFalse(matches("manga.example.com"))
    }
}
