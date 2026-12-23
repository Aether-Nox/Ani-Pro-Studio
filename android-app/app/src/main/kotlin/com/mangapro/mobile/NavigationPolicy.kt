package com.mangapro.mobile

/** Only main-frame GET navigations enter this policy. No browsing history is stored. */
internal class NavigationPolicy {
    private var windowStart = -10000L
    private var hops = 0
    private var childAt = -10000L
    var popups = 0
        private set
    var held = 0
        private set
    private val suspicious = Regex("""(?:^|[./_-])(?:popunder|popads?|adclick|clickunder|adserver|adredirect|doubleclick|go2offer)(?:[./_-]|$)""",RegexOption.IGNORE_CASE)
    fun child(now: Long) { childAt=now; popups++ }
    fun hold(from:String?, to:String, path:String, gesture:Boolean, redirect:Boolean, now:Long):Boolean {
        if (from==null) return false
        if (gesture || now-windowStart>6000) { windowStart=now; hops=0 }
        val external = from!=to && !to.endsWith(".$from") && !from.endsWith(".$to")
        if (external && redirect) hops++
        val result = suspicious.containsMatchIn(to+path) ||
            external && (now-childAt in 0..5000 || (!gesture && !redirect) || hops>=3)
        if (result) held++
        return result
    }
}
