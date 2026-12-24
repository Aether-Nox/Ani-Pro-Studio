package com.mangapro.mobile

import android.content.Context
import android.database.sqlite.*
import android.net.Uri
import java.security.MessageDigest
import org.json.JSONArray

internal data class Visit(val url:String,val title:String,val scroll:Int,val time:Long=System.currentTimeMillis())
internal class ReadingLog(ctx:Context): SQLiteOpenHelper(ctx.applicationContext,"ink-history.db",null,1){
    private val prefs=ctx.getSharedPreferences("mp_prefs",Context.MODE_PRIVATE)
    private val vault=KeyVault(prefs,"mp-history-1")
    override fun onCreate(db:SQLiteDatabase){
        db.execSQL("CREATE TABLE visits(id TEXT PRIMARY KEY, stamp INTEGER, data TEXT)")
        db.execSQL("CREATE INDEX recent ON visits(stamp DESC)")
    }
    override fun onUpgrade(db:SQLiteDatabase,a:Int,b:Int){}
    private fun id(value:String)=android.util.Base64.encodeToString(MessageDigest.getInstance("SHA-256").digest(value.toByteArray()),2)
    private fun prune(){
        val days=prefs.getInt("retainDays",30)
        if(days>0)writableDatabase.delete("visits","stamp<?",arrayOf((System.currentTimeMillis()-86400000L*days).toString()))
    }
    @Synchronized fun record(v:Visit){
        if(!prefs.getBoolean("history",false)||!v.url.startsWith("https://")||v.url.length>4096)return
        val uri=Uri.parse(v.url)
        if(uri.userInfo!=null||prefs.getStringSet("excluded",emptySet())!!.contains(uri.host))return
        if(uri.queryParameterNames.any{it.contains(Regex("token|auth|pass|secret|code|signature|session",RegexOption.IGNORE_CASE))})return
        val data=vault.seal(JSONArray().put(v.url).put(v.title.take(180)).put(v.scroll).toString())
        writableDatabase.execSQL("INSERT OR REPLACE INTO visits VALUES(?,?,?)",arrayOf(id(v.url),v.time,data))
        prune()
    }
    @Synchronized fun clear(since:Long){writableDatabase.delete("visits","stamp>=?",arrayOf(since.toString()))}
    @Synchronized fun forget(url:String){writableDatabase.delete("visits","id=?",arrayOf(id(url)))}
    @Synchronized fun load(query:String,offset:Int,limit:Int=25):List<Visit>{
        prune()
        val result=mutableListOf<Visit>()
        var skip=if(query.isEmpty())0 else offset
        readableDatabase.rawQuery("SELECT stamp,data FROM visits ORDER BY stamp DESC LIMIT ? OFFSET ?",arrayOf(if(query.isEmpty())limit.toString() else "-1",if(query.isEmpty())offset.toString() else "0")).use{ c->
            while(result.size<limit&&c.moveToNext()){
                val row=JSONArray(vault.unseal(c.getString(1)))
                if(query.isNotEmpty()&&!row.getString(0).contains(query,true)&&!row.getString(1).contains(query,true))continue
                if(skip-->0)continue
                result.add(Visit(row.getString(0),row.getString(1),row.getInt(2),c.getLong(0)))
            }
        }
        return result
    }
}
