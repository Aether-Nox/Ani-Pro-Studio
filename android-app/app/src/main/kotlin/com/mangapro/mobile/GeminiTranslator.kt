package com.mangapro.mobile

import org.json.JSONArray
import org.json.JSONObject
class GeminiTranslator {
    private val keyFormat = Regex("""(?:[A-Za-z0-9_-]{20,512}|AQ\.[A-Za-z0-9_-]{17,509})""")
    internal fun validKey(value: String) = keyFormat.matches(value)
    private val maxImageBytes = 4 * 1024 * 1024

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
                require(n in 0.0..1000.0)
                n
            }
            require(coords[0] < coords[2] && coords[1] < coords[3])
            require((item.get("translated") as String).trim().length in 1..3000)
        }
        obj.toString()
    }.getOrNull()
}
