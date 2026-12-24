package com.mangapro.mobile

/** Session-only inverted index. Unknown rows always fall back to the encrypted store.
 * Each page uses at most 128 distinct trigram postings and at most 512 pages
 * are indexed. No title, URL, or search terms are written to a secondary file.
 */
internal class VisitIndex {
    private val ids = HashMap<Long, Int>()
    private val postings = HashMap<Int,java.util.BitSet>()
    private val salt = java.security.SecureRandom().nextInt()
    private fun token(s:String,i:Int):Int{
        var h=salt
        for(n in i..i+2)h=(h xor s[n].uppercaseChar().lowercaseChar().code)*16777619
        return (h ushr 16) xor (h and 65535)
    }
    fun add(id:Long,value:String){
        if(id in ids||ids.size>=512||value.length>130)return
        val bit=ids.size
        ids[id]=bit
        for(i in 0 until value.length-2)postings.getOrPut(token(value,i)){java.util.BitSet()}.set(bit)
    }
    fun candidate(id:Long,query:String):Boolean{
        val bit=ids[id]?:return true
        for(i in 0 until query.length-2)if(postings[token(query,i)]?.get(bit)!=true)return false
        return true
    }
    fun reset(){ids.clear();postings.clear()}
}
