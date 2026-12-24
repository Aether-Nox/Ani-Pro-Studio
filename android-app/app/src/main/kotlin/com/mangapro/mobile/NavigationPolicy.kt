package com.mangapro.mobile

/** Only main-frame GET navigations enter this policy. No browsing history is stored. */
internal class NavigationPolicy(private val suffix: (String) -> Boolean) {
    companion object {
        fun externalUrl(raw:String?):String? {
            val s=raw?.trim()?:return null
            if(s.length !in 1..4096 || s.any { it.isISOControl() || it=='\\' })return null
            val uri=runCatching { java.net.URI(s) }.getOrNull()?:return null
            if(uri.scheme?.lowercase() !in setOf("http","https") || uri.isOpaque ||
                uri.rawUserInfo!=null || uri.host.isNullOrBlank() || uri.port>65535 || uri.port==0 ||
                uri.host.trimEnd('.').equals("ink.mangapro.invalid",true))return null
            return s
        }
    }

    private var windowStart = -10000L
    private var hops = 0
    private var childAt = -10000L
    var popups = 0
        private set
    var held = 0
        private set

    private val suspicious = Regex(
        """(?:^|[./_-])(?:popunder|popads?|adclick|clickunder|adserver|adredirect|adsterra|doubleclick|go2offer)(?:[./_-]|$)""",
        RegexOption.IGNORE_CASE
    )
    private fun siteRoot(input: String): String {
        val host = input.lowercase().trimEnd('.')
        if (':' in host || host.all { it.isDigit() || it == '.' }) return host
        val parts = host.split('.')
        for (i in 0 until parts.lastIndex) {
            val tail = parts.drop(i).joinToString(".")
            if (suffix("!" + tail)) return tail
            if (suffix(tail) || suffix("*." + tail.substringAfter('.')))
                return parts.drop((i - 1).coerceAtLeast(0)).joinToString(".")
        }
        return parts.takeLast(2).joinToString(".")
    }

    fun child(now: Long) {
        if (now - childAt >= 200) popups++
        childAt = now
    }

    fun reset() {
        childAt = -10000L
        windowStart = -10000L
        hops = 0
    }

    fun isExternal(from: String?, to: String): Boolean {
        if (from.isNullOrBlank() || to.isBlank()) return false
        return siteRoot(from) != siteRoot(to)
    }

    fun hold(from: String?, to: String, path: String, gesture: Boolean, redirect: Boolean, now: Long): Boolean {
        if (from.isNullOrBlank()) return false
        val fromHost = from.lowercase()
        val toHost = to.lowercase()
        val decodedPath = runCatching { java.net.URLDecoder.decode(path, "UTF-8") }.getOrDefault(path)

        if (gesture || now - windowStart > 6000) {
            windowStart = now
            hops = 0
        }
        val external = siteRoot(fromHost) != siteRoot(toHost)
        if (external && redirect) hops++

        val delta = now - childAt
        val postPopupSwap = !gesture && delta in 0..5000
        val result = suspicious.containsMatchIn(toHost + path) ||
            suspicious.containsMatchIn(toHost + decodedPath) ||
            (external && (postPopupSwap || (!gesture && !redirect) || hops >= 3))
        if (result) held++
        return result
    }
}