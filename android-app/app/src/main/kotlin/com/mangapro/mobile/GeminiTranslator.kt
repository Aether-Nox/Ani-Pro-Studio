package com.mangapro.mobile

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class GeminiTranslator {
    private val models = listOf("gemini-flash-lite-latest", "gemini-flash-latest")
    private val maxImageBytes = 4 * 1024 * 1024

    fun translate(keys: List<String>, targetLang: String, base64Jpeg: String, active: () -> Boolean = { true }): String {
        if (keys.isEmpty()) return JSONObject().put("error", "Add a Gemini API key in Settings.").toString()
        if (!validImage(base64Jpeg)) return JSONObject().put("error", "Could not read this panel.").toString()
        val imgB64 = base64Jpeg
        val prompt = "Translate every visible speech bubble, caption, and sign in this comic image into natural $targetLang. " +
            "Return ONLY valid JSON: {\"detectedLanguage\":\"...\",\"translations\":[{\"box_2d\":[ymin,xmin,ymax,xmax],\"original_text\":\"...\",\"translated\":\"...\",\"text_type\":\"dialogue\"}]}. " +
            "Coordinates must be 0..1000 integers tightly enclosing the text."

        val body = JSONObject().apply {
            put("contents", JSONArray().put(JSONObject().apply {
                put("parts", JSONArray()
                    .put(JSONObject().put("text", prompt))
                    .put(JSONObject().put("inline_data", JSONObject()
                        .put("mime_type", "image/jpeg")
                        .put("data", imgB64))))
            }))
            put("generationConfig", JSONObject()
                .put("temperature", 0.1)
                .put("responseMimeType", "application/json"))
        }.toString()

        var lastError = "Translation failed."
        for (key in keys) {
            for (model in models) {
                if (!active()) return JSONObject().put("error", "Cancelled").toString()
                val conn = (URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15000
                    readTimeout = 45000
                    doOutput = true
                    instanceFollowRedirects = false
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("x-goog-api-key", key)
                }
                try {
                    conn.outputStream.use { it.write(body.toByteArray()) }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val raw = stream?.bufferedReader()?.use { it.readText() } ?: ""
                    if (code in 200..299) {
                        val parts = JSONObject(raw)
                            .getJSONArray("candidates").getJSONObject(0)
                            .getJSONObject("content").getJSONArray("parts")
                        val sb = StringBuilder()
                        for (i in 0 until parts.length()) {
                            val p = parts.getJSONObject(i)
                            if (!p.optBoolean("thought", false)) sb.append(p.optString("text", ""))
                        }
                        val cleaned = sb.toString().trim()
                            .replace(Regex("^\u0060{3}(?:json)?\\s*|\\s*\u0060{3}\$", RegexOption.IGNORE_CASE), "")
                            .trim()
                        validated(cleaned)?.let { return it }
                        lastError = "Malformed model output ($model)"
                    } else {
                        lastError = "HTTP $code ($model)"
                    }
                } catch (e: Exception) {
                    lastError = "Could not complete translation"
                } finally {
                    conn.disconnect()
                }
            }
        }
        return JSONObject().put("error", lastError).toString()
    }

    internal fun validImage(image: String): Boolean {
        if (image.length !in 12..maxImageBytes || image.length % 4 != 0 || !image.startsWith("/9j/")) return false
        return image.all { it in 'A'..'Z' || it in 'a'..'z' || it in '0'..'9' || it in "+/=" }
    }

    internal fun validated(text: String): String? = runCatching {
        require(text.length <= 512000 && text.endsWith("}"))
        val obj = JSONObject(text)
        val rows = obj.getJSONArray("translations")
        require(rows.length() <= 120)
        for (i in 0 until rows.length()) {
            val item = rows.getJSONObject(i)
            val box = item.getJSONArray("box_2d")
            require(box.length() == 4)
            val coords = (0..3).map { index ->
                val n = (box.get(index) as Number).toDouble()
                require(n in 0.0..1000.0 && n == n.toInt().toDouble())
                n.toInt()
            }
            require(coords[0] < coords[2] && coords[1] < coords[3])
            require((item.get("translated") as String).trim().length in 1..3000)
        }
        obj.toString()
    }.getOrNull()
}
