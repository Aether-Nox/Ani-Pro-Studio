package com.mangapro.mobile

/** Match complete hostname labels and path tokens, never an incidental substring of the page URL. */
internal object PlayerNetwork {
    const val VAST = """<?xml version="1.0" encoding="UTF-8"?><VAST version="3.0"/>"""
    private val hostPattern = Regex(
        """(?:^|\.)(?:proxy\.cdn\.yandex\.net|an\.yandex\.ru|mc\.yandex\.ru|adfox\.(?:ru|net)|imasdk\.googleapis\.com|doubleclick\.net|googlesyndication\.com|popads\.net|popcash\.net|adsterra\.com|exoclick\.com|exosrv\.com|realsrv\.com|exdynsrv\.com|magsrv\.com|juicyads\.com|trafficjunky\.net|hilltopads\.net|clickadu\.com|propellerads\.com|monetag\.com|acscdn\.com|adsco\.re|adspyglass\.com|tsyndicate\.com|adtng\.com|onclkds\.com|profitablegatecpm\.com|highperformanceformat\.com|effectivegatecpm\.com|springserve\.com|spotxchange\.com|fwmrm\.net|innovid\.com|aniview\.com|vidazoo\.com|vidoomy\.com|connatix\.com|lkqd\.net|2mdn\.net|adsrvr\.org|pubmatic\.com|rubiconproject\.com|openx\.net|smartadserver\.com|mgid\.com)$""",
        RegexOption.IGNORE_CASE
    )
    private val tag = Regex(
        """(?:^|[/?&._=-])(?:vast\d*|vmap|adtag|adfox|preroll|midroll|postroll|vpaid|adbreak|adpod|adschedule|outstream|gampad|pubads|ima3|ssai|adunit)(?:$|[/?&._=-])""",
        RegexOption.IGNORE_CASE
    )
    private val adPath = Regex(
        """/(ads?|adfox|adserver|pagead|popunder|adclick|clickunder|adredirect)(?:[./_-]|$)""",
        RegexOption.IGNORE_CASE
    )
    private val sdk = Regex("""\.m?js$""", RegexOption.IGNORE_CASE)
    private val media = Regex("""\.(aac|ts|mp4|webm|m3u8|m4s)$""", RegexOption.IGNORE_CASE)

    fun isImaSdk(host: String, path: String): Boolean {
        val clean = host.trimEnd('.').lowercase()
        return clean == "imasdk.googleapis.com" && (sdk.containsMatchIn(path) || path.contains("ima3", ignoreCase = true))
    }

    fun isAdHost(host: String, path: String): Boolean {
        val clean = host.trimEnd('.').lowercase()
        return hostPattern.containsMatchIn(clean) ||
            ((clean == "yandex.ru" || clean.endsWith(".yandex.ru") || clean == "yastatic.net" || clean.endsWith(".yastatic.net")) &&
                adPath.containsMatchIn(path))
    }

    fun mime(host: String, path: String, query: String?, dest: String): String? {
    if (dest == "image" || dest == "stylesheet" || dest == "font") return null

    val clean = host.trimEnd('.').lowercase()
    val known = isAdHost(clean, path)
    val tagged = tag.containsMatchIn(path) ||
        (!query.isNullOrEmpty() && tag.containsMatchIn(query))

    if (!known && (!tagged || media.containsMatchIn(path))) return null

    // Actual IMA JavaScript SDK resources.
    if (isImaSdk(clean, path)) {
        return "application/javascript"
    }

    // Other script requests.
    if (dest == "script" || sdk.containsMatchIn(path)) {
        return "application/javascript"
    }

    // VAST and other XML ad responses.
    if (
        !media.containsMatchIn(path) &&
        (
            tagged ||
            path.endsWith(".xml", ignoreCase = true) ||
            adPath.containsMatchIn(path)
        )
    ) {
        return "application/xml"
    }

    return "text/plain"
}
}