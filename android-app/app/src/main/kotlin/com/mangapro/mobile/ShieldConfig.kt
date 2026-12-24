package com.mangapro.mobile

import android.content.SharedPreferences
import org.json.JSONObject
import org.json.JSONArray
import java.net.URL
import javax.net.ssl.HttpsURLConnection

internal class ShieldConfig(val data: JSONObject) {
    val prefs = data.optJSONObject("prefs") ?: JSONObject("""{"legacy":false,"memory":"balanced","native":true,"sites":{},"custom":"","feed":"","pin":"","region":"","auto":false}""")
    val legacy = prefs.optBoolean("legacy")
    val memory = if (legacy) "performance" else prefs.optString("memory","balanced")
    val native = BuildConfig.BENCHMARK_SHIELD_JNI && !legacy && prefs.optBoolean("native",true)
    val pack = data.optJSONObject("pack") ?: JSONObject("""{"version":0,"hosts":[]}""")
    private fun set(arr: JSONArray?) = (0 until (arr?.length() ?: 0)).map { arr!!.getString(it) }.toSet()
    private val allow = set(data.optJSONArray("allow"))
    private val block = set(data.optJSONArray("hosts"))
    private val disabled = prefs.optJSONObject("sites")?.let { sites ->
        sites.keys().asSequence().associateWith { set(sites.getJSONObject(it).optJSONArray("disabled")) }
    }.orEmpty()
    fun off(host:String?,feature:String) = !legacy && !host.isNullOrEmpty() && disabled.any { (h,s) ->
        feature in s && (host==h || host.endsWith("."+h))
    }
    fun exceptions(key:String) = JSONArray(if(legacy) emptyList<String>() else disabled.filterValues { key in it }.keys.toList())
    fun decision(host:String):Int {
        if(legacy || (allow.isEmpty() && block.isEmpty()))return 0
        var h=host
        var action=0
        while(h.contains('.')){
            if(h in allow)return -1
            if(h in block)action=1
            h=h.substringAfter('.')
        }
        return action
    }
    companion object {
        fun read(storage:SharedPreferences): ShieldConfig {
            for(key in listOf("shield31","shield31Backup")){
                val raw=storage.getString(key,null) ?: continue
                runCatching { return ShieldConfig(JSONObject(raw)) }
            }
            return ShieldConfig(JSONObject())
        }
        fun download(endpoint:String):String {
            val url=URL(endpoint)
            require(url.protocol=="https" && url.userInfo==null && url.query==null && url.ref==null)
            val conn=url.openConnection() as HttpsURLConnection
            try {
                conn.connectTimeout=8000
                conn.readTimeout=10000
                conn.instanceFollowRedirects=false
                conn.useCaches=false
                check(conn.responseCode==200 && conn.contentLength<=420000)
                return conn.inputStream.bufferedReader().use { input ->
                    val buffer=CharArray(8192)
                    val out=StringBuilder()
                    while(true){
                        val n=input.read(buffer)
                        if(n<0)break
                        require(out.length+n<=420000)
                        out.append(buffer,0,n)
                    }
                    out.toString()
                }
            } finally { conn.disconnect() }
        }
    }
}
