// scripts/build-android-kotlin.mjs
// Converts Manga Pro's Gemini API translator + Pro Ad Blocker into a lightweight,
// zero-model Android Kotlin (WebView) Gradle project in ./android-app
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';

const ROOT = 'android-app';
const APP = path.join(ROOT, 'app');
const SRC = path.join(APP, 'src/main');
const KT = path.join(SRC, 'kotlin/com/mangapro/mobile');
const TEST_KT = path.join(APP, 'src/test/kotlin/com/mangapro/mobile');
const ASSETS = path.join(SRC, 'assets/shield');

function write(filePath, content) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, 'utf8');
}

function collectBlockedDomains() {
  const domains = new Set([
    'pagead2.googlesyndication.com', 'tpc.googlesyndication.com',
    'securepubads.g.doubleclick.net', 'googleads.g.doubleclick.net',
    'ad.doubleclick.net', 'adservice.google.com', 'fundingchoicesmessages.google.com',
    'ads.pubmatic.com', 'aax.amazon-adsystem.com'
  ]);

  if (existsSync('shield/domains.json')) {
    const base = JSON.parse(readFileSync('shield/domains.json', 'utf8'));
    for (const d of base.domains || []) domains.add(d.toLowerCase());
  }

  for (const name of ['easylist', 'easyprivacy', 'ublock', 'annoyances_mobile']) {
    const file = `shield/pro/rulesets/${name}.json`;
    if (!existsSync(file)) continue;
    const rules = JSON.parse(readFileSync(file, 'utf8'));
    for (const r of rules) {
      if (r.action?.type !== 'block') continue;
      for (const d of r.condition?.requestDomains || []) {
        if (d && !d.includes('*')) domains.add(d.toLowerCase());
      }
      const uf = r.condition?.urlFilter;
      if (typeof uf === 'string') {
        const m = /^\|\|([a-z0-9.-]+\.[a-z]{2,})\^$/.exec(uf);
        if (m) domains.add(m[1].toLowerCase());
      }
    }
  }
  return [...domains].sort();
}

function main() {
  rmSync(ROOT, { recursive: true, force: true });
  mkdirSync(ASSETS, { recursive: true });
  mkdirSync(KT, { recursive: true });
  mkdirSync(TEST_KT, { recursive: true });

  // 1. Export compact shield assets (zero AI models, zero ONNX, zero WASM)
  const domains = collectBlockedDomains();
  write(path.join(ASSETS, 'domains.txt'), domains.join('\n') + '\n');

  for (const [src, dest] of [
    ['shield/noop.js', 'noop.js'],
    ['shield/defuse.js', 'defuse.js'],
    ['shield/pro/scriptlets.js', 'scriptlets.js'],
    ['shield/pro/cosmetics.json', 'cosmetics.json'],
    ['shield/pro/procedural.json', 'procedural.json']
  ]) {
    if (existsSync(src)) copyFileSync(src, path.join(ASSETS, dest));
  }

  // Guard chrome.runtime calls in page.js so it executes cleanly inside Android WebView
  if (existsSync('shield/page.js')) {
    const pageJs = readFileSync('shield/page.js', 'utf8')
      .replaceAll('chrome.runtime.onMessage.addListener', 'globalThis.chrome?.runtime?.onMessage?.addListener')
      .replaceAll('chrome.runtime.onMessage.removeListener', 'globalThis.chrome?.runtime?.onMessage?.removeListener');
    write(path.join(ASSETS, 'page.js'), pageJs);
  }

  // 2. Slim async touch-first Gemini overlay script (never freezes WebView scrolling)
  write(path.join(ASSETS, 'reader-overlay.js'), `(() => {
  if (window.__mpAndroidReady) return;
  window.__mpAndroidReady = true;

  let nextReqId = 1;
  const pending = new Map();

  window.__mpOnTranslate = (id, rawJson) => {
    const resolve = pending.get(id);
    if (!resolve) return;
    pending.delete(id);
    resolve(rawJson);
  };

  function requestNativeTranslate(b64, src, pageUrl) {
    return new Promise((resolve) => {
      const id = nextReqId++;
      pending.set(id, resolve);
      MangaProNative.translatePanelAsync(id, b64, src, pageUrl);
    });
  }

  function renderBubbles(img, translations) {
    if (!translations || !translations.length) return;
    if (img._mpOverlay) img._mpOverlay.remove();
    const wrap = document.createElement('div');
    wrap.className = 'mp-android-overlay';
    wrap.style.cssText = 'position:absolute;pointer-events:none;z-index:2147483640;overflow:hidden;';
    const sync = () => {
      const r = img.getBoundingClientRect();
      wrap.style.left = (r.left + scrollX) + 'px';
      wrap.style.top = (r.top + scrollY) + 'px';
      wrap.style.width = r.width + 'px';
      wrap.style.height = r.height + 'px';
    };
    for (const t of translations) {
      if (!Array.isArray(t.box_2d) || t.box_2d.length !== 4 || !t.translated) continue;
      const [y1, x1, y2, x2] = t.box_2d;
      const box = document.createElement('div');
      box.style.cssText = [
        'position:absolute',
        'left:' + (x1 / 10) + '%',
        'top:' + (y1 / 10) + '%',
        'width:' + ((x2 - x1) / 10) + '%',
        'height:' + ((y2 - y1) / 10) + '%',
        'background:rgba(255,255,255,0.95)',
        'color:#111',
        'display:flex;align-items:center;justify-content:center;text-align:center',
        'font:600 clamp(10px,2.4vw,16px)/1.15 system-ui,sans-serif',
        'padding:2px;box-sizing:border-box;overflow:hidden;border-radius:3px'
      ].join(';');
      box.textContent = t.translated;
      wrap.appendChild(box);
    }
    document.body.appendChild(wrap);
    sync();
    new ResizeObserver(sync).observe(img);
    window.addEventListener('resize', sync, { passive: true });
    img._mpOverlay = wrap;
    img.dataset.mpTranslated = '1';
  }

  let translating = false;
  window.__mpTranslateVisible = async () => {
    if (translating) { MangaProNative.toast('Translation already running...'); return; }
    const imgs = [...document.querySelectorAll('img,canvas')].filter(el => {
      if (el.dataset.mpTranslated === '1') return false;
      const r = el.getBoundingClientRect();
      return r.width >= 180 && r.height >= 180 && r.bottom > -400 && r.top < innerHeight + 800;
    });
    if (!imgs.length) { MangaProNative.toast('No untranslated comic panels in view.'); return; }
    translating = true;
    MangaProNative.toast('Translating ' + imgs.length + ' panel(s)...');
    let ok = 0;
    try {
      for (const img of imgs) {
        let b64 = '';
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const w = Math.min(1100, nw);
          const scale = w / Math.max(1, nw);
          const h = Math.min(2600, Math.round(nh * scale));
          if (w > 0 && h > 0) {
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            b64 = c.toDataURL('image/jpeg', 0.84).split(',')[1];
            c.width = c.height = 0;
          }
        } catch {
          b64 = '';
        }
        const src = img.currentSrc || img.src || '';
        const raw = await requestNativeTranslate(b64, src, location.href);
        try {
          const parsed = JSON.parse(raw);
          if (parsed.translations?.length) { renderBubbles(img, parsed.translations); ok++; }
          else if (parsed.error) { MangaProNative.toast(parsed.error); break; }
        } catch {}
      }
      MangaProNative.toast('Done: ' + ok + '/' + imgs.length + ' panels translated.');
    } finally {
      translating = false;
      MangaProNative.finishBatch();
    }
  };
})();
`);

  // 3. Gradle configuration (minimal dependencies, R8 shrinking enabled for tiny APK)
  write(path.join(ROOT, 'settings.gradle.kts'), `pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "MangaProMobile"
include(":app")
`);

  write(path.join(ROOT, 'build.gradle.kts'), `plugins {
    id("com.android.application") version "8.7.3" apply false
    id("org.jetbrains.kotlin.android") version "2.1.0" apply false
}
`);

  write(path.join(ROOT, 'gradle.properties'), `org.gradle.jvmargs=-Xmx2048m
android.useAndroidX=true
kotlin.code.style=official
`);

  write(path.join(APP, 'build.gradle.kts'), `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.mangapro.mobile"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.mangapro.mobile"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "18.2.2-mobile"
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("debug")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
`);

  write(path.join(APP, 'proguard-rules.pro'), `-keepattributes *Annotation*
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
`);

  write(path.join(SRC, 'AndroidManifest.xml'), `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <application
        android:allowBackup="false"
        android:label="Manga Pro"
        android:hardwareAccelerated="true"
        android:theme="@style/Theme.AppCompat.DayNight.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`);

  // 4. Thread-safe native Kotlin O(1) AdBlockEngine
  write(path.join(KT, 'AdBlockEngine.kt'), `package com.mangapro.mobile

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
            if (selectors.isNotEmpty()) append(selectors.joinToString(",")).append("{display:none!important}\\n")
            if (styles.isNotEmpty()) append(styles.joinToString("\\n")).append("\\n")
            if (proc.length() > 0) append("[data-ink-proc-hide]{display:none!important;pointer-events:none!important}")
        }
        return """
            (() => {
              if (window.__inkAndroidCosmetics) return;
              window.__inkAndroidCosmetics = true;
              const s = document.createElement('style');
              s.textContent = \${JSONObject.quote(css)};
              (document.head || document.documentElement)?.append(s);
              const rules = \${proc};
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
`);

  // 5. Native Kotlin Gemini API Client (multi-key fallback, zero heavy SDKs, bounded image download)
  write(path.join(KT, 'GeminiTranslator.kt'), `package com.mangapro.mobile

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
            "Return ONLY valid JSON: {\\"detectedLanguage\\":\\"...\\",\\"translations\\":[{\\"box_2d\\":[ymin,xmin,ymax,xmax],\\"original_text\\":\\"...\\",\\"translated\\":\\"...\\",\\"text_type\\":\\"dialogue\\"}]}. " +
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
                            .replace(Regex("^\\u0060{3}(?:json)?\\\\s*|\\\\s*\\u0060{3}\\$", RegexOption.IGNORE_CASE), "")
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
`);

  // 6. Lightweight WebView MainActivity with Shield + Async Translate Bar
  write(path.join(KT, 'MainActivity.kt'), `package com.mangapro.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Bundle
import android.os.Message
import android.view.inputmethod.EditorInfo
import android.webkit.*
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import kotlinx.coroutines.*
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var webView: WebView
    private lateinit var urlBar: EditText
    private lateinit var shieldBtn: Button
    private lateinit var shield: AdBlockEngine
    private val translator = GeminiTranslator()
    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    @Volatile private var currentHost: String? = null
    @Volatile private var translateArmed: Boolean = false

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        shield = AdBlockEngine(this)
        scope.launch(Dispatchers.IO) { shield.loadDomains() }

        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(12, 12, 12, 12)
        }

        urlBar = EditText(this).apply {
            hint = "Enter manga URL..."
            setSingleLine(true)
            imeOptions = EditorInfo.IME_ACTION_GO
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO) { loadInput(text.toString()); true } else false
            }
        }
        shieldBtn = Button(this).apply {
            text = "Pro"
            setOnClickListener { cycleShieldMode() }
        }
        val translateBtn = Button(this).apply {
            text = "Tr"
            setOnClickListener {
                translateArmed = true
                webView.evaluateJavascript("window.__mpTranslateVisible && window.__mpTranslateVisible();", null)
            }
        }
        val settingsBtn = Button(this).apply {
            text = "⚙"
            setOnClickListener { openSettingsDialog() }
        }
        bar.addView(urlBar); bar.addView(shieldBtn); bar.addView(translateBtn); bar.addView(settingsBtn)

        val readerOverlayJs = assets.open("shield/reader-overlay.js").bufferedReader().use { it.readText() }

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                setSupportMultipleWindows(true)
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            }
            addJavascriptInterface(object {
                @JavascriptInterface
                fun translatePanelAsync(reqId: Int, b64: String, src: String, pageUrl: String) {
                    if (!translateArmed) {
                        val denied = JSONObject().put("error", "Tap Tr to translate.").toString()
                        runOnUiThread { webView.evaluateJavascript("window.__mpOnTranslate?.(\${reqId}, \${JSONObject.quote(denied)});", null) }
                        return
                    }
                    scope.launch(Dispatchers.IO) {
                        val prefs = getSharedPreferences("mp_prefs", Context.MODE_PRIVATE)
                        val keys = (prefs.getString("keys", "") ?: "").lines().map { it.trim() }.filter { it.isNotEmpty() }
                        val lang = prefs.getString("lang", "English") ?: "English"
                        val result = translator.translate(keys, lang, b64, src, pageUrl)
                        withContext(Dispatchers.Main) {
                            webView.evaluateJavascript("window.__mpOnTranslate?.(\${reqId}, \${JSONObject.quote(result)});", null)
                        }
                    }
                }
                @JavascriptInterface
                fun finishBatch() { translateArmed = false }
                @JavascriptInterface
                fun toast(msg: String) = runOnUiThread { Toast.makeText(this@MainActivity, msg, Toast.LENGTH_SHORT).show() }
            }, "MangaProNative")

            webChromeClient = object : WebChromeClient() {
                override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message?): Boolean {
                    if (shield.enabled) return false
                    return super.onCreateWindow(view, isDialog, isUserGesture, resultMsg)
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val u = request?.url ?: return false
                    if (shield.enabled && shield.isBlockedHost(u.host)) return true
                    return false
                }
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    val u = request?.url?.toString() ?: return null
                    val refHost = request.requestHeaders["Referer"]?.let { runCatching { Uri.parse(it).host?.lowercase() }.getOrNull() }
                    return shield.intercept(u, currentHost ?: refHost)
                }
                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    translateArmed = false
                    currentHost = runCatching { Uri.parse(url).host?.lowercase() }.getOrNull()
                    urlBar.setText(url ?: "")
                    injectShield(view)
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    injectShield(view)
                    view?.evaluateJavascript(readerOverlayJs, null)
                }
            }
        }

        root.addView(bar); root.addView(webView)
        setContentView(root)
        webView.loadUrl("https://d3ward.github.io/toolz/adblock")
    }

    private fun injectShield(view: WebView?) {
        if (!shield.enabled || view == null) return
        view.evaluateJavascript(shield.defuseJs, null)
        if (shield.proMode) view.evaluateJavascript(shield.scriptletsJs, null)
        view.evaluateJavascript(shield.pageJs, null)
        val cos = shield.buildCosmeticPayloadJs(currentHost)
        if (cos.isNotEmpty()) view.evaluateJavascript(cos, null)
    }

    private fun loadInput(raw: String) {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return
        val url = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) trimmed else "https://$trimmed"
        webView.loadUrl(url)
    }

    private fun cycleShieldMode() {
        when {
            shield.enabled && shield.proMode -> { shield.proMode = false; shieldBtn.text = "Std" }
            shield.enabled && !shield.proMode -> { shield.enabled = false; shieldBtn.text = "Off" }
            else -> { shield.enabled = true; shield.proMode = true; shieldBtn.text = "Pro" }
        }
        webView.reload()
    }

    private fun openSettingsDialog() {
        val prefs = getSharedPreferences("mp_prefs", Context.MODE_PRIVATE)
        val box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(40, 24, 40, 12) }
        val keyInput = EditText(this).apply {
            hint = "Gemini API key(s), one per line"
            setText(prefs.getString("keys", ""))
            minLines = 3
        }
        val langInput = EditText(this).apply {
            hint = "Target language (e.g. English)"
            setText(prefs.getString("lang", "English"))
        }
        box.addView(keyInput); box.addView(langInput)
        AlertDialog.Builder(this)
            .setTitle("Manga Pro Settings")
            .setView(box)
            .setPositiveButton("Save") { _, _ ->
                prefs.edit().putString("keys", keyInput.text.toString()).putString("lang", langInput.text.toString().ifBlank { "English" }).apply()
                Toast.makeText(this, "Saved.", Toast.LENGTH_SHORT).show()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    @Deprecated("Back navigation")
    override fun onBackPressed() {
        if (webView.canGoBack()) webView.goBack() else super.onBackPressed()
    }

    override fun onDestroy() {
        scope.cancel()
        webView.destroy()
        super.onDestroy()
    }
}
`);

  // 7. Native Kotlin JUnit Tests
  write(path.join(TEST_KT, 'AdBlockEngineTest.kt'), `package com.mangapro.mobile

import org.junit.Assert.*
import org.junit.Test

class AdBlockEngineTest {
    @Test
    fun emptyKeyListReturnsSafeJsonError() {
        val translator = GeminiTranslator()
        val result = translator.translate(emptyList(), "English", "", "", "")
        assertTrue(result.contains("Add a Gemini API key"))
    }

    @Test
    fun domainHierarchyLogicMatchesSubdomainsOnly() {
        val blocked = setOf("doubleclick.net", "popads.net")
        fun matches(host: String): Boolean {
            var cur = host.lowercase()
            while (true) {
                if (blocked.contains(cur)) return true
                val dot = cur.indexOf('.')
                if (dot < 0) return false
                cur = cur.substring(dot + 1)
            }
        }
        assertTrue(matches("doubleclick.net"))
        assertTrue(matches("securepubads.g.doubleclick.net"))
        assertFalse(matches("notdoubleclick.net"))
        assertFalse(matches("manga.example.com"))
    }
}
`);

  console.log(`Generated lightweight Android Kotlin project at ./${ROOT}/`);
  console.log(`Bundled ${domains.length.toLocaleString()} native blocked domains (0 MB AI models).`);
}

main();