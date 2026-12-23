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
        if(nativeEnabled && ShieldIndex.available()) native else kotlin
    }
    fun matches(host: String, useNative: Boolean): Boolean {
        if (useNative && ShieldIndex.available()) ShieldIndex.matches(native,host)?.let { return it }
        var part=host
        while(part.contains('.')){
            if(part in kotlin)return true
            part=part.substringAfter('.')
        }
        return false
    }
}
