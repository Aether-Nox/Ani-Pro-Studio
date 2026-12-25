package com.mangapro.mobile

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream

class AdBlockEngine(private val context: Context) {
    @Volatile var fortress = false
    @Volatile var compatible = false
    fun strict(host: String?) = active(host) && fortress && !compatible
    val blocked = java.util.concurrent.atomic.AtomicLong()
    val trackers = java.util.concurrent.atomic.AtomicLong()
    val paths = java.util.concurrent.atomic.AtomicLong()
    val substitutions = java.util.concurrent.atomic.AtomicLong()

    // Drop the owner, never mutate data that interceptors are still reading.
    private inner class HostBuckets(private val name: String) {
        // At most two recently used shards per category. Parsed rows stay local to a page.
        private val cache = object : android.util.LruCache<Int, FilterIndex>(2) {
            override fun create(key: Int) = FilterIndex(readAssetBytes("shield/$name-$key.idx"), true)
        }
        fun values(host: String) = cache.get(host.hashCode() and 31).values(host)
    }

    private inner class PageData {
        val trackerIndex by lazy { FilterIndex(readAssetBytes("shield/trackers.txt")) }
        val scoped by lazy { NetworkFilters(FilterIndex(byteArrayOf()), FilterIndex(readAssetBytes("shield/scoped.tsv"))) }
        val scriptletTemplate by lazy { readAssetText("shield/scriptlets.js") }
        val scriptletArgs by lazy { HostBuckets("scriptlet-args") }
        val cosmeticIndex by lazy { HostBuckets("cosmetics") }
        val proceduralByDomain by lazy { FilterIndex(readAssetBytes("shield/procedural.json"), true) }
    }

    @Volatile private var pageData = PageData()
    fun dropPageData() {
        pageData = PageData()
        trim()
    }

    private val trackerIndex get() = pageData.trackerIndex
    private val recentSites = LinkedHashMap<String, Long>(32, 0.75f, true)
    fun siteBlocks(site: String?) = synchronized(recentSites) { recentSites[site] ?: 0L }
    @Volatile var lastRule = ""

    private fun record(host: String, page: String, firstParty: Boolean = false) {
        synchronized(recentSites) {
            recentSites[page] = (recentSites[page] ?: 0L) + 1
            if (recentSites.size > 64) recentSites.remove(recentSites.keys.first())
        }
        blocked.incrementAndGet()
        if (!firstParty && ShieldIndex.fallback(trackerIndex, host)) trackers.incrementAndGet()
    }

    val fortressJs by lazy { readAssetText("shield/sites.js") + "\n" + readAssetText("shield/fortress.js") }
    @Volatile internal var config = ShieldConfig(JSONObject())
    @Volatile var temporary: String? = null
    private val brave by lazy { DomainMatcher { readAssetBytes("shield/brave.txt") } }
    val modernJs by lazy { readAssetText("shield/sites.js") + "\n" + readAssetText("shield/fortress31.js") }
    val navJs by lazy { readAssetText("shield/sites.js") + "\n" + readAssetText("shield/navigation.js") }
    private val decisions = object : LinkedHashMap<String, Int>(128, 0.75f, true) {}
    fun trim() { synchronized(decisions) { decisions.clear() } }
    val cacheSize get() = synchronized(decisions) { decisions.size }
    val hits = java.util.concurrent.atomic.AtomicLong()

    private fun match(host: String, cfg: ShieldConfig): Int {
        val pro = proMode
        val key = pro.toString() + ":" + host
        if (!cfg.legacy) synchronized(decisions) {
            decisions[key]?.let { hits.incrementAndGet(); return it }
        }
        var result = cfg.decision(host)
        if (result == 0 && (if (pro) filters else standard).matches(host, cfg.native)) result = 1
        if (!cfg.legacy) synchronized(decisions) {
            if (config === cfg) {
                decisions[key] = result
                val max = when (cfg.memory) {
                    "eco" -> 128
                    "performance" -> 2048
                    else -> 512
                }
                if (decisions.size > max) decisions.remove(decisions.keys.first())
            }
        }
        return result
    }

    @Volatile var enabled: Boolean = true
    @Volatile var proMode: Boolean = true
    @Volatile var pausedHost: String? = null
    @Volatile var ready = false
        private set

    private val filters by lazy { DomainMatcher { readAssetBytes("shield/domains.txt").also { check(it.size > 50000) } } }
    private val standard by lazy { DomainMatcher { readAssetBytes("shield/standard.txt").also { check(it.size > 50000) } } }
    private val scoped get() = pageData.scoped

    fun filterCount(): Int {
        if (!enabled || !ready) return 0
        (if (proMode) filters else standard).warm(config.native)
        if (fortress) brave.warm(config.native)
        return (if (proMode) filters else standard).count + if (fortress && !compatible) brave.count else 0
    }

    private lateinit var hosts: FilterIndex

    fun hostMatches(host: String?, domain: String?): Boolean {
        if (host.isNullOrBlank() || domain.isNullOrBlank()) return false
        val h = host.lowercase()
        val d = domain.lowercase()
        return h == d || h.endsWith(".$d")
    }

    fun active(page: String?) = ready && enabled && !page.isNullOrBlank() && !hostMatches(page, pausedHost)

    fun hasScriptlets(host: String): Boolean {
        var h = host.lowercase()
        while (h.contains('.')) {
            if (h in hosts) return true
            h = h.substringAfter('.')
        }
        return false
    }

    fun hasCosmeticsOrProcedural(host: String): Boolean {
        if (!enabled || !proMode || host.isBlank()) return false
        val cssEnabled = !config.off(host, "cosmetic")
        val procEnabled = !config.off(host, "procedural")
        if (!cssEnabled && !procEnabled) return false
        val pageRules = pageData
        var h = host.lowercase()
        while (h.contains('.')) {
            if (cssEnabled && pageRules.cosmeticIndex.values(h).isNotEmpty()) return true
            if (procEnabled && pageRules.proceduralByDomain.values(h).isNotEmpty()) return true
            h = h.substringAfter('.')
        }
        return false
    }

    private val noopBytes: ByteArray by lazy { readAssetBytes("shield/noop.js") }
    private val ima3Bytes: ByteArray by lazy {
        readAssetBytes("shield/ima3.js").takeIf { it.isNotEmpty() } ?: noopBytes
    }
    val playerJs by lazy { readAssetText("shield/player-shield.js") }
    val defuseJs: String by lazy { readAssetText("shield/defuse.js") }
    val pageJs: String by lazy { readAssetText("shield/page.js") }
    private val scriptletTemplate get() = pageData.scriptletTemplate
    private val scriptletArgs get() = pageData.scriptletArgs

    fun scriptletsFor(host: String): String {
        val clean = host.lowercase()
        if (!proMode || config.off(clean, "scriptlets") || !hasScriptlets(clean)) return ""
        val entries = JSONObject()
        var h = clean
        while (h.contains('.')) {
            scriptletArgs.values(h).firstOrNull()?.let { entries.put(h, JSONArray(it)) }
            h = h.substringAfter('.')
        }
        return scriptletTemplate.replace("/*host-table*/{}", entries.toString())
    }

    private val cosmeticIndex get() = pageData.cosmeticIndex
    private val proceduralByDomain get() = pageData.proceduralByDomain

    private val firstPartyAdPaths = listOf(
        "/popunder", "/popads", "/adserver/", "/pagead/", "/doubleclick/", "/adsystem/"
    )
    private val firstPartyBaitExact = setOf(
        "/ads.js", "/advert.js", "/adframe.js", "/prebid.js"
    )
    private val firstPartyBaitContains = listOf(
        "/fuckadblock", "/blockadblock"
    )

    fun loadDomains() {
        hosts = FilterIndex(readAssetBytes("shield/hosts.txt"))
        check(hosts.size > 0)
        if (enabled && config.memory != "eco") warmProfile()
        ready = true
    }

    fun warmProfile() {
        if (!enabled) return
        if (config.native && !ShieldIndex.qualified) ShieldIndex.qualify(readAssetBytes("shield/standard.txt"))
        if (config.memory == "performance") {
            filters.warm(config.native)
            standard.warm(config.native)
            brave.warm(config.native)
            scoped
            cosmeticIndex
            proceduralByDomain
            scriptletArgs
            trackerIndex
        } else if (config.memory != "eco") {
            (if (proMode) filters else standard).warm(config.native)
            if (fortress) brave.warm(config.native)
        }
    }

    private fun inferType(destination: String, path: String, acceptHeader: String): String {
        val mapped = when (destination.lowercase()) {
            "iframe", "frame" -> "sub_frame"
            "style" -> "stylesheet"
            "video", "audio" -> "media"
            "empty" -> "xmlhttprequest"
            "script", "image", "font", "ping" -> destination.lowercase()
            else -> ""
        }
        if (mapped.isNotEmpty()) return mapped
        return when {
            path.endsWith(".js") || path.endsWith(".mjs") -> "script"
            path.endsWith(".css") -> "stylesheet"
            path.endsWith(".jpg") || path.endsWith(".jpeg") || path.endsWith(".png") ||
                path.endsWith(".webp") || path.endsWith(".gif") || path.endsWith(".svg") ||
                path.endsWith(".ico") || path.endsWith(".avif") -> "image"
            path.endsWith(".woff") || path.endsWith(".woff2") || path.endsWith(".ttf") || path.endsWith(".otf") -> "font"
            path.endsWith(".mp4") || path.endsWith(".m3u8") || path.endsWith(".ts") ||
                path.endsWith(".webm") || path.endsWith(".m4s") || path.endsWith(".mpd") || path.endsWith(".aac") -> "media"
            path.endsWith(".xml") || path.endsWith(".json") -> "xmlhttprequest"
            acceptHeader.contains("text/css", ignoreCase = true) -> "stylesheet"
            acceptHeader.contains("image/", ignoreCase = true) -> "image"
            acceptHeader.contains("application/xml", ignoreCase = true) ||
                acceptHeader.contains("application/json", ignoreCase = true) -> "xmlhttprequest"
            else -> ""
        }
    }

    // Worker requests have no reliable tab ID. Prefer their own initiator, never a
    // different foreground tab. A missing initiator still permits host-based rules.
    fun workerRequest(request: android.webkit.WebResourceRequest): WebResourceResponse? {
        if (!ready || !enabled || request.isForMainFrame) return null
        val headers = request.requestHeaders
        val origin = headers.entries.firstOrNull { it.key.equals("Origin", true) || it.key.equals("Referer", true) }?.value
        val page = origin?.let { runCatching { Uri.parse(it).host }.getOrNull() }?.lowercase()
        if (page == InkEngine.HOST) return null
        val dest = headers.entries.firstOrNull { it.key.equals("Sec-Fetch-Dest", true) }?.value.orEmpty()
        val accept = headers.entries.firstOrNull { it.key.equals("Accept", true) }?.value.orEmpty()
        return interceptForTab(
            url = request.url.toString(),
            pageHost = page ?: "worker.invalid",
            destination = dest,
            isPaused = hostMatches(page, pausedHost) || workerPaused.any { hostMatches(page, it) },
            isStrict = fortress && !compatible,
            isTempAllow = hostMatches(page, temporary),
            method = request.method,
            frameHost = page,
            acceptHeader = accept
        )
    }

    @Volatile var workerPaused: Set<String> = emptySet()

    fun intercept(url: String, pageHost: String?, destination: String): WebResourceResponse? =
        interceptForTab(
            url = url,
            pageHost = pageHost,
            destination = destination,
            isPaused = hostMatches(pageHost, pausedHost),
            isStrict = strict(pageHost),
            isTempAllow = hostMatches(pageHost, temporary)
        )

    /** Thread-safe per-tab request filter for multi-WebView grouped tabs and embedded player subframes. */
    fun interceptForTab(
        url: String,
        pageHost: String?,
        destination: String,
        isPaused: Boolean,
        isStrict: Boolean,
        isTempAllow: Boolean,
        method: String = "GET",
        frameHost: String? = null,
        acceptHeader: String = ""
    ): WebResourceResponse? {
        if (!ready || !enabled || pageHost.isNullOrBlank() || isPaused || isTempAllow) return null
        if (method.equals("OPTIONS", ignoreCase = true)) return null
        val cfg = config
        val uri = Uri.parse(url)
        val host = uri.host?.lowercase() ?: return null
        val page = pageHost.lowercase()
        val frame = frameHost?.takeIf { it.isNotBlank() }?.lowercase() ?: page
        val path = uri.encodedPath.orEmpty().lowercase()
        val type = inferType(destination, path, acceptHeader)
        val isFirstPartyToPage = host == page || host.endsWith(".$page") || page.endsWith(".$host")
        val isFirstPartyToFrame = host == frame || host.endsWith(".$frame") || frame.endsWith(".$host")
        val firstParty = isFirstPartyToPage || isFirstPartyToFrame

        if (!cfg.off(page, "player") && !cfg.off(frame, "player") && cfg.decision(host) >= 0) {
            val mime = PlayerNetwork.mime(host, path, uri.encodedQuery, type)
            if (mime != null) {
                val data = when {
                    PlayerNetwork.isImaSdk(host, path) -> ima3Bytes
                    mime == "application/xml" -> PlayerNetwork.VAST.toByteArray()
                    else -> byteArrayOf()
                }
                substitutions.incrementAndGet()
                lastRule = "Player · $host"
                record(host, page, isFirstPartyToPage)
                val headers = mapOf(
                    "Access-Control-Allow-Origin" to "*",
                    "Cache-Control" to "no-store",
                    "Access-Control-Allow-Methods" to "GET, POST, HEAD, OPTIONS",
                    "Access-Control-Allow-Headers" to "*"
                )
                return WebResourceResponse(mime, "utf-8", 200, "OK", headers, ByteArrayInputStream(data))
            }
        }

        // Never interfere with non-GET first-party API/form requests, while still filtering
        // third-party POST/HEAD VAST, bidding, popunder, and tracking endpoints.
        val isGet = method.equals("GET", ignoreCase = true)
        if (!isGet && firstParty) return null

        val action = if (isFirstPartyToPage) 0 else match(host, cfg)
        if (action < 0) return null

        // 1. Bait stubs (priority over blocks): third-party Google/DoubleClick + first-party generic baits
        if (isGet) {
            val thirdPartyBait = type == "script" && (
                (host == "pagead2.googlesyndication.com" && path.endsWith("/adsbygoogle.js")) ||
                    (host == "securepubads.g.doubleclick.net" && path.endsWith("/gpt.js"))
                )
            val firstPartyBait = firstParty && (type == "script" || type == "xmlhttprequest") && (
                firstPartyBaitExact.any { path == it || path.endsWith(it) } ||
                    firstPartyBaitContains.any { path.contains(it) }
                )
            if (thirdPartyBait || firstPartyBait) {
                substitutions.incrementAndGet()
                return WebResourceResponse("application/javascript", "utf-8", ByteArrayInputStream(noopBytes))
            }
        }

        // 2. First-party self-hosted ad paths (top frame + embedded player iframes)
        val firstPartyAd = firstParty &&
            (type == "script" || type == "sub_frame" || type == "xmlhttprequest") &&
            firstPartyAdPaths.any { path.contains(it) }
        if (firstPartyAd) {
            paths.incrementAndGet()
            lastRule = "First-party path · " + firstPartyAdPaths.first { path.contains(it) }
            record(host, page, true)
            return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
        }

        // 3. Third-party domain/scoped lists + Fortress Brave supplemental hosts
        val target = path + (uri.encodedQuery?.let { "?" + it.lowercase() } ?: "")
        val scopedHit = action == 0 && proMode && (
            scoped.matches(host, page, target, type) ||
                (frame != page && scoped.matches(host, frame, target, type))
            )
        val braveHit = action == 0 && !scopedHit && isStrict &&
            !cfg.off(page, "brave") && !cfg.off(frame, "brave") &&
            (type == "script" || type == "xmlhttprequest" || type == "ping") &&
            brave.matches(host, cfg.native)
        if (action == 0 && !scopedHit && !braveHit) return null

        lastRule = (if (scopedHit) "Scoped · $type" else if (braveHit) "Brave" else if (cfg.decision(host) > 0) "Custom" else if (proMode) "Pro" else "Standard") + " · " + host.take(100)
        record(host, page)
        return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
    }

    /** Checks whether a cross-site main-frame or subframe navigation targets a blocked ad/tracker domain. */
    fun isBlockedMainFrame(
        url: String,
        pageHost: String?,
        isPaused: Boolean,
        isStrict: Boolean,
        isTempAllow: Boolean
    ): Boolean {
        if (!ready || !enabled || isPaused || isTempAllow) return false
        val uri = Uri.parse(url)
        val host = uri.host?.lowercase() ?: return false
        val page = pageHost.orEmpty().lowercase()
        if (page.isNotEmpty() && (host == page || host.endsWith(".$page") || page.endsWith(".$host"))) {
            return false
        }
        val cfg = config
        val action = match(host, cfg)
        if (action < 0) return false
        if (action > 0 || (!cfg.off(page, "navigation") && !cfg.off(page, "player") && PlayerNetwork.isAdHost(host, uri.path.orEmpty().lowercase()))) {
            record(host, page)
            return true
        }
        if (isStrict && !cfg.off(page, "brave") && brave.matches(host, cfg.native)) {
            record(host, page)
            return true
        }
        return false
    }

    fun buildCosmeticPayloadJs(host: String?): String {
        if (!enabled || !proMode || host.isNullOrBlank()) return ""
        val parts = host.lowercase().split('.')
        val selectors = mutableListOf<String>()
        val styles = mutableListOf<String>()
        val proc = JSONArray()
        val cssEnabled = !config.off(host, "cosmetic")
        val proceduresEnabled = !config.off(host, "procedural")
        if (!cssEnabled && !proceduresEnabled) return ""
        val pageRules = pageData
        for (i in 0..(parts.size - 2).coerceAtLeast(0)) {
            val d = parts.subList(i, parts.size).joinToString(".")
            val row = if (!cssEnabled) null else pageRules.cosmeticIndex.values(d).firstOrNull()?.let { JSONArray(it) }
            row?.optJSONArray(0)?.let { arr ->
                for (j in 0 until arr.length()) selectors.add(arr.getString(j))
            }
            row?.optJSONArray(1)?.let { arr ->
                for (j in 0 until arr.length()) styles.add(arr.getString(j))
            }
            if (proceduresEnabled) pageRules.proceduralByDomain.values(d).firstOrNull()?.let { JSONArray(it) }?.let { arr ->
                for (j in 0 until arr.length()) proc.put(arr.get(j))
            }
        }
        if (selectors.isEmpty() && styles.isEmpty() && proc.length() == 0) return ""
        val css = buildString {
            if (selectors.isNotEmpty()) append(selectors.joinToString("{display:none!important}\n")).append("{display:none!important}\n")
            if (styles.isNotEmpty()) append(styles.joinToString("\n")).append("\n")
            if (proc.length() > 0) append("[data-ink-proc-hide]{display:none!important;pointer-events:none!important}")
        }
        return """
            (() => {
              if (window.__inkAndroidCosmetics || !document.documentElement) return;
              window.__inkAndroidCosmetics = true;
              const s = document.createElement('style');
              s.textContent = ${JSONObject.quote(css)};
              (document.head || document.documentElement)?.append(s);
              const rules = ${proc};
              if (!rules.length) return;
              let timer = 0;
              const run = () => {
                timer = 0;
                for (const [base, ops] of rules) {
                  let nodes; try { nodes = document.querySelectorAll(base); } catch { continue; }
                  for (const n of nodes) {
                    if (n.closest('.mp-android-overlay')) continue;
                    let el = n, ok = true, act = 'hide', arg = '';
                    for (const op of ops) {
                      if (!el || el === document.body || el === document.documentElement) { ok = false; break; }
                      if (op[0] === 'text' && !(el.textContent || '').toLowerCase().includes(op[1])) { ok = false; break; }
                      else if (op[0] === 'textRe') {
                        let re = op._re;
                        if (!re) { try { re = op._re = new RegExp(op[1], op[2]); } catch { ok = false; break; } }
                        if (!re.test(el.textContent || '')) { ok = false; break; }
                      }
                      else if (op[0] === 'upN') { for (let k = 0; k < op[1] && el; k++) el = el.parentElement; }
                      else if (op[0] === 'upSel') { try { el = el.closest(op[1]); } catch { ok = false; break; } }
                      else if (op[0] === 'remove' || op[0] === 'rmAttr' || op[0] === 'rmClass') { act = op[0]; arg = op[1] || ''; }
                    }
                    if (!ok || !el || el === document.body || el === document.documentElement) continue;
                    if (el.closest('.mp-android-overlay') || el.querySelector('.mp-android-overlay')) continue;
                    if (act === 'remove') el.remove();
                    else if (act === 'rmAttr' && arg) el.removeAttribute(arg);
                    else if (act === 'rmClass' && arg) el.classList.remove(arg);
                    else el.setAttribute('data-ink-proc-hide', '');
                  }
                }
              };
              const schedule = () => { if (!timer && !document.hidden) timer = setTimeout(run, 180); };
              const observer = new MutationObserver((records) => {
                if (records.some(r => r.addedNodes.length)) schedule();
              });
              const start = () => observer.observe(document.documentElement, { childList:true, subtree:true });
              const stopObs = () => { observer.disconnect(); clearTimeout(timer); timer = 0; };
              if (!document.hidden) { run(); start(); }
              document.addEventListener('visibilitychange', () => {
                if (document.hidden) stopObs();
                else { start(); schedule(); }
              });
              addEventListener('pagehide', stopObs);
              addEventListener('pageshow', e => { if (e.persisted && !document.hidden) { start(); schedule(); } });
            })();
        """.trimIndent()
    }

    private fun readAssetText(p: String): String =
        runCatching { context.assets.open(p).bufferedReader().use { it.readText() } }.getOrDefault("")

    private fun readAssetBytes(p: String): ByteArray =
        runCatching { context.assets.open(p).use { it.readBytes() } }.getOrDefault(ByteArray(0))
}