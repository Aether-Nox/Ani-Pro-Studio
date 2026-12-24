package com.mangapro.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.webkit.*
import android.widget.LinearLayout
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeout
import org.json.JSONObject

// Only the bundled Ink document gets a port. The browsing WebView has no native bridge.
@SuppressLint("SetJavaScriptEnabled")
class InkEngine(context: Context, chrome: WebChromeClient, val handle: (JSONObject) -> Unit, profile:String? = null) {
    companion object {
        const val HOST = "ink.mangapro.invalid"
        private const val ORIGIN = "https://ink.mangapro.invalid"
        private const val START = "$ORIGIN/index.html"
        private const val POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; " +
            "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; " +
            "worker-src 'self'; media-src 'self' blob:; connect-src 'self' data: blob: https://generativelanguage.googleapis.com; " +
            "frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"
    }
    private var channel: WebMessagePort? = null
    private val waiting = mutableMapOf<Int, CompletableDeferred<JSONObject>>()
    private var serial = 0
    private var disposed = false
    var ready = false
        private set

    val view = WebView(context).apply {
        if(profile!=null) androidx.webkit.WebViewCompat.setProfile(this,profile)
        layoutParams = LinearLayout.LayoutParams(-1,0,1f)
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(true)
        }
        webChromeClient = chrome
        webViewClient = object: WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest) = true
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? {
                val uri = request.url
                fun denied() = WebResourceResponse("text/plain","UTF-8",403,"Forbidden",emptyMap(),null)
                if (uri.scheme != "https") return denied()
                if (!request.isForMainFrame && uri.authority == "generativelanguage.googleapis.com" &&
                    ((uri.path == "/v1beta/models" && request.method in listOf("OPTIONS","GET")) ||
                     (uri.path?.startsWith("/v1beta/models/") == true && request.method in listOf("OPTIONS","POST")))) return null
                val name = uri.path?.removePrefix("/") ?: return denied()
                if (uri.authority != HOST || request.method != "GET" || name.contains("..") ||
                    !name.matches(Regex("[a-zA-Z0-9_./-]+")) || (request.isForMainFrame && uri.toString()!=START)) return denied()
                val type = when (name.substringAfterLast('.')) {
                    "html" -> "text/html"
                    "js" -> "application/javascript"
                    "css" -> "text/css"
                    "webp" -> "image/webp"
                    "png" -> "image/png"
                    "wasm" -> "application/wasm"
                    "ttf" -> "font/ttf"
                    else -> return denied()
                }
                val input = runCatching { context.assets.open(if(name in setOf("type/comicneue.ttf","type/nunito.ttf"))name else "ink/$name") }.getOrNull() ?: return denied()
                return WebResourceResponse(type, if (type.startsWith("text/") || name.endsWith(".js")) "UTF-8" else null,
                    200,"OK",mapOf("Content-Security-Policy" to POLICY,"X-Content-Type-Options" to "nosniff",
                        "Referrer-Policy" to "no-referrer","Cache-Control" to "no-store"),input)
            }
            override fun onPageFinished(v: WebView, url: String?) {
                if (disposed || url != START || v.url != START || channel != null) return
                val pair = v.createWebMessageChannel()
                channel = pair[0]
                pair[0].setWebMessageCallback(object: WebMessagePort.WebMessageCallback(){
                    override fun onMessage(port: WebMessagePort?, message: WebMessage?) {
                        if (disposed || v.url != START) return
                        val data = runCatching { JSONObject(message?.data ?: return) }.getOrNull() ?: return
                        when (data.optString("action")) {
                            "ready" -> ready = true
                            "failed" -> ready = false
                            "result", "added", "skipped" -> {
                                waiting.remove(data.optInt("id"))?.complete(data.optJSONObject("result") ?: data)
                                return
                            }
                        }
                        handle(data)
                    }
                })
                v.postWebMessage(WebMessage("ink-private",arrayOf(pair[1])),Uri.parse(ORIGIN))
            }
            override fun onRenderProcessGone(v: WebView?, detail: RenderProcessGoneDetail?): Boolean {
                ready = false
                runCatching { channel?.close() }
                channel = null
                waiting.values.toList().forEach { it.cancel() }
                waiting.clear()
                if (!disposed) handle(JSONObject().put("action", "rendererGone"))
                return true
            }
        }
        loadUrl(START)
    }

    fun send(data: JSONObject) {
        if (data.optString("action") == "boot") ready = false
        channel?.postMessage(WebMessage(data.toString()))
    }
    suspend fun call(data: JSONObject): JSONObject {
        check(ready)
        val id = ++serial
        val answer = CompletableDeferred<JSONObject>()
        waiting[id] = answer
        return try {
            send(data.put("id",id))
            withTimeout(180000) { answer.await() }
        } finally { waiting.remove(id) }
    }

    fun destroy(dead:Boolean=false) {
        if(disposed)return
        disposed = true
        runCatching { channel?.close() }
        channel = null
        waiting.values.toList().forEach { it.cancel() }
        waiting.clear()
        view.disposeBrowser(dead)
    }
}
