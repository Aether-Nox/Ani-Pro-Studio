package com.mangapro.mobile

import java.nio.ByteBuffer

/** Native exact/suffix matching only. Scoped rules and exceptions stay in Kotlin. */
internal object ShieldIndex {
    private external fun lookup(table: ByteBuffer, key: ByteBuffer, length: Int): Int
    private val scratch = object : ThreadLocal<ByteBuffer>() {
        override fun initialValue(): ByteBuffer = ByteBuffer.allocateDirect(254)
    }
    private fun find(table: ByteBuffer, host: String): Boolean {
        require(host.length in 1..253)
        val key = checkNotNull(scratch.get())
        key.clear()
        for (c in host) { require(c.code < 128); key.put(c.code.toByte()) }
        return when (lookup(table,key,host.length)) {
            1 -> true
            0 -> false
            else -> error("Native filter unavailable")
        }
    }
    fun table(data: ByteArray): ByteBuffer = ByteBuffer.allocateDirect(data.size).apply { put(data); flip() }
    @Volatile private var failed = false
    private val ready by lazy {
        runCatching {
            System.loadLibrary("shieldindex")
            val data = "a.test\nad.example\nfoo.test\nz.test\n".toByteArray()
            val bytes = table(data)
            listOf("a.test","cdn.ad.example","ad.example","foo.test","z.test").all { find(bytes,it) } &&
                listOf("before.example","bad.example","x.test","zz.test").none { find(bytes,it) }
        }.getOrDefault(false)
    }
    fun available() = !failed && ready
    @Volatile private var passed = false
    @Volatile var report = "Kotlin active"
        private set
    val qualified get() = report != "Kotlin active"
    fun approved() = passed && available()

    // Time the complete JNI path (including encoding), once per process off the UI thread.
    @Synchronized fun qualify(data: ByteArray) {
        if (qualified) return
        report = "Rust unavailable"
        if (!available()) return
        runCatching {
            val index = FilterIndex(data)
            val direct = table(data)
            val cases = ArrayList<String>()
            data.inputStream().bufferedReader().useLines { rows ->
                rows.filterIndexed { i,_ -> i % 199 == 0 }.take(256).forEach { h ->
                    if (h.length in 3..249) {
                        cases.add(h)
                        cases.add("cdn.$h")
                        cases.add("missing-${cases.size}.invalid")
                    }
                }
            }
            check(cases.size >= 300)
            check(cases.all { find(direct,it) == fallback(index,it) })
            val kt = ArrayList<Long>()
            val rs = ArrayList<Long>()
            fun run(native:Boolean) {
                val start = System.nanoTime()
                var hits = 0
                for(h in cases) if(if(native) find(direct,h) else fallback(index,h)) hits++
                val elapsed = System.nanoTime() - start
                check(hits == cases.size * 2 / 3)
                (if(native) rs else kt).add(elapsed / cases.size)
            }
            run(false); run(true); kt.clear(); rs.clear()
            repeat(7) { run(it%2==0); run(it%2!=0) }
            val rust = rs.sorted()[3]
            val kotlin = kt.sorted()[3]
            passed = rust < kotlin
            report = "${cases.size} matched · Rust $rust vs Kotlin $kotlin ns/lookup"
        }.onFailure { failed=true; report="Rust verification failed" }
        android.util.Log.i("ShieldBench",report)
    }

    fun fallback(index: FilterIndex, host: String): Boolean {
        var part=host
        while (part.contains('.')) {
            if(part in index)return true
            part=part.substringAfter('.')
        }
        return false
    }
    fun matches(table: ByteBuffer, host: String): Boolean? {
        if (!available() || host.length !in 1..253 || host.any { it.code >= 128 }) return null
        return runCatching { find(table,host) }.getOrElse { failed=true; null }
    }
}

internal class DomainMatcher(private val load: () -> ByteArray) {
    @Volatile private var rows=0
    val count:Int get() = rows
    private fun data():ByteArray = load().also { rows=it.count { c -> c==10.toByte() } }
    private val kotlin by lazy { FilterIndex(data()) }
    private val native by lazy { ShieldIndex.table(data()) }
    fun warm(nativeEnabled:Boolean) {
        if(nativeEnabled && ShieldIndex.approved()) native else kotlin
    }
    fun matches(host: String, useNative: Boolean): Boolean {
        if (useNative && ShieldIndex.approved()) ShieldIndex.matches(native,host)?.let { return it }
        return ShieldIndex.fallback(kotlin,host)
    }
}
