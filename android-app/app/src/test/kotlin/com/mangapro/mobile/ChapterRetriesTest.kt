package com.mangapro.mobile

import org.json.JSONObject
import org.json.JSONArray
import org.junit.Assert.*
import org.junit.Test

class ChapterRetriesTest {
    @Test fun onlyEmptyTransientFailuresConsumeTheSharedBudget() {
        val budget = ChapterRetries()
        fun error(message: String = "2 × HTTP 503 service unavailable") = JSONObject().put("error",message)
        for (flag in listOf("partial", "daily", "rateLimited", "keysFailed"))
            assertFalse(budget.take(error().put(flag, true)))
        assertFalse(budget.take(error().put("translations",JSONArray().put("result"))))
        for (message in listOf("HTTP 503, HTTP 403", "HTTP 429", "network failed", "HTTP 400"))
            assertFalse(budget.take(error(message)))
        assertTrue(budget.take(error()))
        assertTrue(budget.take(error("HTTP 502, HTTP 504")))
        assertFalse(budget.take(error()))
    }
}
