package com.mangapro.mobile

import android.content.Context
import android.view.*
import android.widget.*
import com.mangapro.mobile.ReaderChrome.Glyph
import kotlin.math.abs

internal class BottomTabStrip(context:Context,
    val onGroupClick:()->Unit,val onSelectTab:(TabSession)->Unit,val onCloseTab:(TabSession)->Unit,
    val onTabLongPress:(TabSession)->Unit,val onNewTab:()->Unit,val onOverviewClick:()->Unit,
    val back:()->Unit,val forward:()->Unit,val recent:()->Unit):LinearLayout(context){
    private val count=Button(context)
    private var tabs=listOf<TabSession>()
    private var active:TabSession?=null
    private var x=0f
    private var y=0f
    private var swipe=false
    private val threshold=resources.displayMetrics.density*42
    init{visibility=GONE;gravity=Gravity.CENTER_VERTICAL;applyTheme(false)}
    fun applyTheme(dark:Boolean){
        removeAllViews()
        val c=ReaderChrome(context,dark)
        background=c.tile(c.card,24,c.border)
        elevation=c.dp(4).toFloat()
        val entries=listOf(
            Triple("Back",Glyph.BACK,back),
            Triple("Forward",Glyph.NEXT,forward),
            Triple("New tab",Glyph.PLUS,onNewTab),
            Triple("Switch or manage tab groups",Glyph.TABS,onGroupClick),
            Triple("Close tab",Glyph.CLOSE,{active?.let(onCloseTab);Unit})
        )
        for((label,glyph,tap) in entries){
            addView(ImageButton(context).apply{
                contentDescription=label
                setImageDrawable(c.icon(glyph,if(glyph==Glyph.PLUS)c.accent else c.ink))
                background=c.touch(if(glyph==Glyph.PLUS)c.tint else c.paper,16)
                setOnClickListener{tap()}
                if(glyph==Glyph.TABS)setOnLongClickListener{active?.let(onTabLongPress);true}
            },LayoutParams(0,c.dp(48),1f))
        }
        count.apply{
            typeface=InkFonts.meta(context);fontFeatureSettings="tnum"
            contentDescription="All tab groups"
            background=c.touch(c.ink,14)
            setTextColor(c.paper);textSize=14f;setPadding(0,0,0,0)
            setOnClickListener{onOverviewClick()}
            setOnLongClickListener{recent();true}
        }
        addView(count,LayoutParams(0,c.dp(40),1f).apply{setMargins(c.dp(4),0,c.dp(6),0)})
    }
    fun render(group:TabGroup?,tab:TabSession?,total:Int){
        tabs=group?.tabs?.toList().orEmpty()
        active=tab
        count.text=total.toString()
    }
    override fun onInterceptTouchEvent(e:MotionEvent):Boolean{
        if(e.actionMasked==MotionEvent.ACTION_DOWN){x=e.x;y=e.y;swipe=false}
        if(e.actionMasked==MotionEvent.ACTION_MOVE&&abs(e.x-x)>threshold&&abs(e.y-y)<threshold)swipe=true
        return swipe
    }
    override fun onTouchEvent(e:MotionEvent):Boolean{
        if(swipe&&e.actionMasked==MotionEvent.ACTION_UP){
            val i=tabs.indexOf(active)
            if(i>=0&&tabs.size>1)onSelectTab(tabs[(i+(if(e.x<x)1 else tabs.size-1))%tabs.size])
        }
        return true
    }
}
