package com.mangapro.mobile

import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

class GeminiTranslator {
    private val models = listOf("gemini-flash-lite-latest", "gemini-flash-latest")
    private val maxImageBytes = 12 * 1024 * 1024

    fun translate(keys: List<String>, targetLang: String, base64Jpeg: String, imageUrl: String, referer: String): String {
        if (keys.isEmpty()) return JSONObject().put("error", "Add a Gemini API key in Settings.").toString()
        val imgB64 = if (base64Jpeg.isNotBlank()) base64Jpeg else downloadBase64(imageUrl, referer)
            ?: return JSONObject().put("error", "Could not read panel image.").toString()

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
                val conn = (URL("https://generativelanguage.googleapis.com/v1beta/models/$model:generateContent").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 15000
                    readTimeout = 45000
                    doOutput = true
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
                        if (cleaned.startsWith("{")) return cleaned
                        lastError = "Malformed model output ($model)"
                    } else {
                        lastError = "HTTP $code ($model)"
                    }
                } catch (e: Exception) {
                    lastError = e.message ?: "Network error"
                } finally {
                    conn.disconnect()
                }
            }
        }
        return JSONObject().put("error", lastError).toString()
    }

    private fun downloadBase64(imageUrl: String, referer: String): String? {
        if (!imageUrl.startsWith("http://") && !imageUrl.startsWith("https://")) return null
        val conn = (URL(imageUrl).openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000
            readTimeout = 20000
            instanceFollowRedirects = false
            if (referer.startsWith("http")) setRequestProperty("Referer", referer)
        }
        return try {
            if (conn.responseCode !in 200..299) return null
            if (conn.contentLength > maxImageBytes) return null
            val out = ByteArrayOutputStream()
            val buf = ByteArray(16384)
            var total = 0
            conn.inputStream.use { input ->
                while (true) {
                    val n = input.read(buf)
                    if (n <= 0) break
                    total += n
                    if (total > maxImageBytes) return null
                    out.write(buf, 0, n)
                }
            }
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) {
            null
        } finally {
            conn.disconnect()
        }
    }
}
