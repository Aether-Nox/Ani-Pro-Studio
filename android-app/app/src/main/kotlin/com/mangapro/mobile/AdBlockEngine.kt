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
    val fortressJs by lazy { readAssetText("shield/sites.js") + "\n" + readAssetText("shield/fortress.js") }
    private val brave by lazy { FilterIndex(readAssetBytes("shield/brave.txt")) }
    private fun supplemental(domain: String): Boolean {
        var part = domain
        while (part.contains('.')) {
            if (part in brave) return true
            part = part.substringAfter('.')
        }
        return false
    }

    @Volatile var enabled: Boolean = true
    @Volatile var proMode: Boolean = true
    @Volatile var pausedHost: String? = null
    @Volatile var ready = false
        private set
    private val filters by lazy {
        val domains = FilterIndex(readAssetBytes("shield/domains.txt"))
        check(domains.size > 50000)
        NetworkFilters(domains, FilterIndex(readAssetBytes("shield/scoped.tsv")))
    }
    private val standard by lazy {
        val domains = FilterIndex(readAssetBytes("shield/standard.txt"))
        check(domains.size > 20000)
        NetworkFilters(domains)
    }
    private lateinit var hosts: FilterIndex
    fun active(page: String?) = ready && enabled && !page.isNullOrBlank() && page != pausedHost
    fun hasScriptlets(host: String): Boolean {
        var h = host
        while (h.contains('.')) {
            if (h in hosts) return true
            h = h.substringAfter('.')
        }
        return false
    }

    private val noopBytes: ByteArray by lazy { readAssetBytes("shield/noop.js") }
    val defuseJs: String by lazy { readAssetText("shield/defuse.js") }
    val pageJs: String by lazy { readAssetText("shield/page.js") }
    private val scriptletTemplate by lazy { readAssetText("shield/scriptlets.js") }
    private val scriptletArgs by lazy { FilterIndex(readAssetBytes("shield/scriptlet-args.json"), true) }
    fun scriptletsFor(host: String): String {
        if (!proMode || !hasScriptlets(host)) return ""
        val entries = JSONObject()
        var h = host
        while (h.contains('.')) {
            scriptletArgs.values(h).firstOrNull()?.let { entries.put(h, JSONArray(it)) }
            h = h.substringAfter('.')
        }
        return scriptletTemplate.replace("/*host-table*/{}", entries.toString())
    }

    private val cosmeticIndex by lazy { FilterIndex(readAssetBytes("shield/cosmetics.json"), true) }
    private val proceduralByDomain by lazy { FilterIndex(readAssetBytes("shield/procedural.json"), true) }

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
        if (enabled) {
            if (proMode) filters else standard
            if (fortress) brave
        }
        ready = true
    }

    fun intercept(url: String, pageHost: String?, destination: String): WebResourceResponse? {
        if (!active(pageHost)) return null
        val uri = Uri.parse(url)
        val host = uri.host?.lowercase() ?: return null
        val page = pageHost.orEmpty().lowercase()
        val path = uri.encodedPath.orEmpty().lowercase()
        val type = when (destination) {
            "iframe", "frame" -> "sub_frame"
            "style" -> "stylesheet"
            "video", "audio" -> "media"
            "empty" -> "xmlhttprequest"
            "script", "image", "font", "ping" -> destination
            else -> ""
        }
        val firstParty = host == page || host.endsWith(".$page") || page.endsWith(".$host")

        // 1. Bait stubs (priority over blocks): third-party Google/DoubleClick + first-party generic baits
        val thirdPartyBait = type == "script" && (
            (host == "pagead2.googlesyndication.com" && path.endsWith("/adsbygoogle.js")) ||
            (host == "securepubads.g.doubleclick.net" && path.endsWith("/gpt.js"))
        )
        val firstPartyBait = firstParty && (type == "script" || type == "xmlhttprequest") && (
            firstPartyBaitExact.any { path == it || path.endsWith(it) } ||
            firstPartyBaitContains.any { path.contains(it) }
        )
        if (thirdPartyBait || firstPartyBait) {
            return WebResourceResponse("application/javascript", "utf-8", ByteArrayInputStream(noopBytes))
        }

        // 2. First-party self-hosted ad paths (Standard, Pro & Fortress)
        val firstPartyAd = firstParty &&
            (type == "script" || type == "sub_frame" || type == "xmlhttprequest") &&
            firstPartyAdPaths.any { path.contains(it) }
        if (firstPartyAd) {
            blocked.incrementAndGet()
            return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
        }

        // 3. Third-party domain/scoped lists + Fortress Brave supplemental hosts
        val net = if (proMode) filters else standard
        val target = path + (uri.encodedQuery?.let { "?" + it.lowercase() } ?: "")
        if (!net.matches(host, page, target, type) &&
            !(strict(pageHost) && (type == "script" || type == "xmlhttprequest" || type == "ping") && supplemental(host))
        ) return null
        blocked.incrementAndGet()
        return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
    }

    fun buildCosmeticPayloadJs(host: String?): String {
        if (!enabled || !proMode || host.isNullOrBlank()) return ""
        val parts = host.lowercase().split('.')
        val selectors = mutableListOf<String>()
        val styles = mutableListOf<String>()
        val proc = JSONArray()
        for (i in 0..(parts.size - 2).coerceAtLeast(0)) {
            val d = parts.subList(i, parts.size).joinToString(".")
            val row = cosmeticIndex.values(d).firstOrNull()?.let { JSONArray(it) }
            row?.optJSONArray(0)?.let { arr ->
                for (j in 0 until arr.length()) selectors.add(arr.getString(j))
            }
            row?.optJSONArray(1)?.let { arr ->
                for (j in 0 until arr.length()) styles.add(arr.getString(j))
            }
            proceduralByDomain.values(d).firstOrNull()?.let { JSONArray(it) }?.let { arr ->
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
              run();
              const observer = new MutationObserver((records) => {
                if (records.some(r => r.addedNodes.length)) schedule();
              });
              const start = () => observer.observe(document.documentElement, { childList:true, subtree:true });
              start();
              addEventListener('pagehide', () => { observer.disconnect(); clearTimeout(timer); timer=0; });
              addEventListener('pageshow', e => { if (e.persisted) { start(); schedule(); } });
            })();
        """.trimIndent()
    }

    private fun readAssetText(p: String): String =
        runCatching { context.assets.open(p).bufferedReader().use { it.readText() } }.getOrDefault("")
    private fun readAssetBytes(p: String): ByteArray =
        runCatching { context.assets.open(p).use { it.readBytes() } }.getOrDefault(ByteArray(0))
}