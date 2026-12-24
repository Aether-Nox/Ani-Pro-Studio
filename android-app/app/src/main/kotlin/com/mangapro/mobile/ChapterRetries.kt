package com.mangapro.mobile

import org.json.JSONObject

// A call can already try multiple keys. Bound additional chapter retries
// across both lanes, and never replay a partial translation or access denial.
internal class ChapterRetries {
    private var remaining = 2
    private val status = Regex("""\bHTTP\s+(\d{3})\b""", RegexOption.IGNORE_CASE)

    fun take(reply: JSONObject): Boolean {
        if (remaining == 0 || reply.optBoolean("keysFailed") || reply.optBoolean("rateLimited") ||
            reply.optBoolean("daily") || reply.optBoolean("partial") ||
            (reply.optJSONArray("translations")?.length() ?: 0) > 0) return false
        val codes = status.findAll(reply.optString("error")).map { it.groupValues[1] }.toList()
        if (codes.isEmpty() || codes.any { it !in listOf("502", "503", "504") }) return false
        remaining--
        return true
    }
}
