package com.mangapro.mobile

/** Match complete hostname labels and path tokens, never an incidental substring of the page URL. */
internal object PlayerNetwork {
    const val VAST = """<?xml version="1.0" encoding="UTF-8"?><VAST version="3.0"/>"""
    private val hostPattern=Regex("""(?:^|\.)(?:proxy\.cdn\.yandex\.net|an\.yandex\.ru|mc\.yandex\.ru|adfox\.(?:ru|net)|imasdk\.googleapis\.com|doubleclick\.net|googlesyndication\.com|popads\.net|popcash\.net|adsterra\.com)$""")
    private val tag=Regex("""(?:^|[/?&._=-])(?:vast\d*|vmap|adtag|adfox|preroll|midroll)(?:$|[/?&._=-])""",RegexOption.IGNORE_CASE)
    private val adPath=Regex("""/(ads?|adfox|adserver|pagead)([./_-]|$)""")
    private val sdk=Regex("""\.m?js$""")
    private val media=Regex("""\.(aac|ts|mp4|webm|m3u8|m4s)$""")
    fun isAdHost(host:String,path:String):Boolean = hostPattern.containsMatchIn(host.trimEnd('.')) ||
        ((host=="yandex.ru"||host.endsWith(".yandex.ru")||host=="yastatic.net"||host.endsWith(".yastatic.net")) && adPath.containsMatchIn(path))
    fun mime(host:String,path:String,query:String?,dest:String):String? {
        if (dest=="image"||dest=="stylesheet"||dest=="font")return null
        val known=isAdHost(host,path)
        val tagged=tag.containsMatchIn(path)||(!query.isNullOrEmpty()&&tag.containsMatchIn(query))
        if(!known&&(!tagged||media.containsMatchIn(path)))return null
        if(dest=="script"||sdk.containsMatchIn(path)||host=="imasdk.googleapis.com")return "application/javascript"
        if(!media.containsMatchIn(path)&&(tagged||path.endsWith(".xml")||adPath.containsMatchIn(path)))return "application/xml"
        return "text/plain"
    }
}
