package com.mangapro.mobile

import android.content.Context
import android.net.Uri
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream

class AdBlockEngine(private val context: Context) {
    @Volatile var enabled: Boolean = true
    @Volatile var proMode: Boolean = true
    @Volatile private var blockedDomains: Set<String> = emptySet()

    private val noopBytes: ByteArray by lazy { readAssetBytes("shield/noop.js") }
    val defuseJs: String by lazy { readAssetText("shield/defuse.js") }
    val pageJs: String by lazy { readAssetText("shield/page.js") }
    val scriptletsJs: String by lazy { readAssetText("shield/scriptlets.js") }

    private val cosmeticsRoot: JSONObject by lazy {
        runCatching { JSONObject(readAssetText("shield/cosmetics.json")) }.getOrDefault(JSONObject())
    }
    private val cosmeticsByDomain: JSONObject
        get() = cosmeticsRoot.optJSONObject("byDomain") ?: JSONObject()
    private val stylesByDomain: JSONObject
        get() = cosmeticsRoot.optJSONObject("styles") ?: JSONObject()
    private val proceduralByDomain: JSONObject by lazy {
        runCatching { JSONObject(readAssetText("shield/procedural.json")) }.getOrDefault(JSONObject())
    }

    private val baitPaths = listOf(
        "adsbygoogle.js", "tag/js/gpt.js", "ima3.js", "apstag.js",
        "/ads.js", "/advert.js", "/adframe.js", "/prebid.js", "/fuckadblock", "/blockadblock"
    )
    private val badPaths = listOf("/popunder", "/popads", "/adserver/", "/pagead/", "/doubleclick/", "/adsystem/")

    fun loadDomains() {
        val loaded = HashSet<String>(131072)
        context.assets.open("shield/domains.txt").bufferedReader().useLines { lines ->
            for (line in lines) if (line.isNotBlank()) loaded.add(line.trim())
        }
        blockedDomains = loaded
    }

    fun isBlockedHost(host: String?): Boolean {
        if (!enabled || host.isNullOrBlank()) return false
        val set = blockedDomains
        var current = host.lowercase()
        while (true) {
            if (set.contains(current)) return true
            val dot = current.indexOf('.')
            if (dot < 0) return false
            current = current.substring(dot + 1)
        }
    }

    fun intercept(url: String, pageHost: String?): WebResourceResponse? {
        if (!enabled) return null
        val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return null
        val host = uri.host?.lowercase() ?: return null
        val lowerUrl = url.lowercase()

        // Redirect anti-adblock bait scripts to harmless 200 OK stub
        if (baitPaths.any { lowerUrl.contains(it) }) {
            return WebResourceResponse("application/javascript", "utf-8", ByteArrayInputStream(noopBytes))
        }

        // Block third-party ad/tracker/mobile-ad domains or known ad script paths
        val thirdParty = pageHost != null && host != pageHost && !host.endsWith(".$pageHost")
        if ((thirdParty && isBlockedHost(host)) || badPaths.any { lowerUrl.contains(it) }) {
            return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
        }
        return null
    }

    fun buildCosmeticPayloadJs(host: String?): String {
        if (!enabled || !proMode || host.isNullOrBlank()) return ""
        val parts = host.lowercase().split('.')
        val selectors = mutableListOf<String>()
        val styles = mutableListOf<String>()
        val proc = JSONArray()
        for (i in 0..(parts.size - 2).coerceAtLeast(0)) {
            val d = parts.subList(i, parts.size).joinToString(".")
            cosmeticsByDomain.optJSONArray(d)?.let { arr ->
                for (j in 0 until arr.length()) selectors.add(arr.getString(j))
            }
            stylesByDomain.optJSONArray(d)?.let { arr ->
                for (j in 0 until arr.length()) styles.add(arr.getString(j))
            }
            proceduralByDomain.optJSONArray(d)?.let { arr ->
                for (j in 0 until arr.length()) proc.put(arr.get(j))
            }
        }
        if (selectors.isEmpty() && styles.isEmpty() && proc.length() == 0) return ""
        val css = buildString {
            if (selectors.isNotEmpty()) append(selectors.joinToString(",")).append("{display:none!important}\n")
            if (styles.isNotEmpty()) append(styles.joinToString("\n")).append("\n")
            if (proc.length() > 0) append("[data-ink-proc-hide]{display:none!important;pointer-events:none!important}")
        }
        return """
            (() => {
              if (window.__inkAndroidCosmetics) return;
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
                    if (act === 'remove') el.remove();
                    else if (act === 'rmAttr' && arg) el.removeAttribute(arg);
                    else if (act === 'rmClass' && arg) el.classList.remove(arg);
                    else el.setAttribute('data-ink-proc-hide', '');
                  }
                }
              };
              const schedule = () => { if (!timer && !document.hidden) timer = setTimeout(run, 180); };
              run();
              new MutationObserver((records) => {
                if (records.some(r => r.addedNodes.length)) schedule();
              }).observe(document.documentElement, { childList: true, subtree: true });
            })();
        """.trimIndent()
    }

    private fun readAssetText(p: String): String =
        runCatching { context.assets.open(p).bufferedReader().use { it.readText() } }.getOrDefault("")
    private fun readAssetBytes(p: String): ByteArray =
        runCatching { context.assets.open(p).use { it.readBytes() } }.getOrDefault(ByteArray(0))
}
