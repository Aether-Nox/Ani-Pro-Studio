package com.mangapro.mobile

/** Sorted UTF-8 rows, one primitive offset per record. No per-host objects on the heap. */
internal class FilterIndex(private val bytes: ByteArray, private val json: Boolean = false) {
    private val offsets: IntArray
    val size get() = offsets.size

    init {
        val newline = '\n'.code.toByte()
        val count = bytes.count { it == newline } + if (bytes.isNotEmpty() && bytes.last() != newline) 1 else 0
        val index = IntArray(count)
        var n = 0
        for (i in bytes.indices) {
            if (i > 0 && bytes[i - 1] != newline) continue
            if (json && bytes[i].toInt() != '"'.code) continue
            if (bytes[i] != newline) index[n++] = i + if (json) 1 else 0
        }
        offsets = if (n == count) index else index.copyOf(n)
    }

    private fun compare(i: Int, key: String, offset:Int=0): Int {
        val start = offsets[i]
        var k = 0
        while (start + k < bytes.size) {
            val c = bytes[start + k].toInt() and 255
            if (c <= 32 || (json && c == 34)) break
            if (offset+k >= key.length) return 1
            val diff = c - key[offset+k].code
            if (diff != 0) return diff
            k++
        }
        return k + offset - key.length
    }

    private fun first(key: String, offset:Int=0): Int {
        var low = 0
        var high = size
        while (low < high) {
            val mid = (low + high) ushr 1
            if (compare(mid,key,offset) < 0) low = mid + 1 else high = mid
        }
        return low
    }

    fun matchesSuffix(host:String):Boolean {
        var start=0
        while(true){
            val dot=host.indexOf('.',start)
            if(dot<0)return false
            val i=first(host,start)
            if(i<size && compare(i,host,start)==0)return true
            start=dot+1
        }
    }

    operator fun contains(key: String): Boolean {
        val index = first(key)
        return index < size && compare(index,key) == 0
    }

    fun values(key: String): List<String> {
        var i = first(key)
        if (i == size || compare(i,key) != 0) return emptyList()
        val results = mutableListOf<String>()
        while (i < size && compare(i,key) == 0) {
            val from = offsets[i] + key.length + if (json) 2 else 1
            var end = from
            while (end < bytes.size && bytes[end].toInt() != 10) end++
            if (end >= from && from <= bytes.size) {
                val value = String(bytes,from,end-from,Charsets.UTF_8).trimEnd('\r')
                results.add(if (json) value.removeSuffix(",") else value)
            }
            i++
        }
        return results
    }
}
