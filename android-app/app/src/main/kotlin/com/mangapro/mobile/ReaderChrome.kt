package com.mangapro.mobile

import android.animation.ValueAnimator
import androidx.activity.ComponentDialog
import androidx.activity.OnBackPressedCallback
import android.app.Dialog
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.*
import android.graphics.drawable.*
import android.view.*
import android.widget.*
import androidx.core.graphics.PathParser

/** Native reader controls. No additional WebView or icon font. */
internal class ReaderChrome(private val ctx: Context, val dark: Boolean) {
    fun dp(value: Int) = (value * ctx.resources.displayMetrics.density + .5f).toInt()
    private fun shade(day: String, night: String) = Color.parseColor(if (dark) night else day)
    private val scene = ctx.getSharedPreferences("mp_prefs", Context.MODE_PRIVATE).getString("scene","classic")
    val paper = when(scene){
        "midnight" -> shade("#F4F7FE","#000000")
        "sakura" -> shade("#FFF6F8","#23171F")
        "forest" -> shade("#F2F8F1","#11201E")
        "mono" -> shade("#F7F7F7","#151515")
        else -> shade("#FCFAF6","#141820")
    }
    val card = androidx.core.graphics.ColorUtils.blendARGB(paper,shade("#5A4035","#CCD9FF"),if(dark).09f else .052f)
    val accent = when(scene){
        "midnight" -> shade("#354BAB","#A6BDFF")
        "sakura" -> shade("#AE345F","#FFA3C5")
        "forest" -> shade("#176249","#91D9AE")
        "mono" -> shade("#353535","#E4E4E4")
        else -> shade("#B7361C","#FF967A")
    }
    val tint = androidx.core.graphics.ColorUtils.blendARGB(paper,accent,.12f)
    val ink = shade("#222329","#F7F3ED")
    val muted = shade("#696861","#B1B6C0")
    val border = androidx.core.graphics.ColorUtils.blendARGB(paper,ink,.13f)
    fun tile(fill: Int, radius: Int, edge: Int = Color.TRANSPARENT) = GradientDrawable().apply {
        setColor(fill)
        cornerRadius = dp(radius).toFloat()
        if (edge != Color.TRANSPARENT) setStroke(dp(1),edge)
    }
    fun touch(fill: Int, radius: Int) = RippleDrawable(ColorStateList.valueOf(accent and 0x00ffffff or 0x24000000),
        tile(fill,radius),tile(Color.WHITE,radius))

    enum class Glyph(val path: String) {
        SEARCH("M18 10A8 8 0 1 1 2 10A8 8 0 1 1 18 10M16 16L22 22"),
        BACK("M15 5 L8 12 L15 19"), NEXT("M9 5 L16 12 L9 19"),
        HISTORY("M3 12 A9 9 0 1 0 6 5 L3 8 M3 3V8H8 M12 7V12L16 14"),
        SHARE("M12 15V3M7 8L12 3L17 8M5 12V21H19V12"),
        BOOK("M12 6 Q8 3 2 4 L2 18 Q8 17 12 20 Q16 17 22 18 L22 4 Q16 3 12 6 V20 M6 9 L9 10 M15 10 L18 9"),
        TRANSLATE("M2 5 H15 M8 2 V5 M12 5 Q11 13 3 17 M5 9 Q7 13 11 15 M12 21 L17 9 L22 21 M14 17 H20"),
        STOP("M6 6 H18 V18 H6 Z"),
        MENU("M4 6 H20 M4 12 H20 M10 18 H20"),
        PLUS("M5 12 H19 M12 5 V19"),
        TABS("M8 3 H21 V16 H18 M3 8 H16 V21 H3 Z"),
        PAGES("M4 3 H20 V21 H4 Z M4 11 H20 M11 11 V21"),
        MARK("M6 3 H18 V21 L12 17 L6 21 Z"),
        RELOAD("M20 10 A8 8 0 1 0 19 16 M15 10 H21 V4"),
        SETTINGS("M3 7 H8 M12 7 H21 M3 17 H13 M17 17 H21 M8 7 A2 2 0 1 0 12 7 A2 2 0 1 0 8 7 M13 17 A2 2 0 1 0 17 17 A2 2 0 1 0 13 17"),
        CAPTIONS("M2 5 H22 V19 H2 Z M10 10 Q6 8 6 12 Q6 16 10 14 M18 10 Q14 8 14 12 Q14 16 18 14"),
        AREA("M4 9 V4 H9 M15 4 H20 V9 M4 15 V20 H9 M15 20 H20 V15 M8 12 H16"),
        SLEEP("M20 15 A9 9 0 0 1 9 4 A9 9 0 1 0 20 15"),
        CLOSE("M6 6 L18 18 M6 18 L18 6"),
        CLEAR("M4 6 H20 M9 6 V3 H15 V6 M6 6 L7 21 H17 L18 6 M10 10 V17 M14 10 V17"),
        SHIELD("M12 2 L20 5 V11 Q20 17 12 22 Q4 17 4 11 V5 Z M8 11 L11 14 L16 9")
    }

    fun icon(glyph: Glyph, color: Int, size: Int = 21): Drawable {
        val path = PathParser.createPathFromPathData(glyph.path)
        val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.color = color
            style = Paint.Style.STROKE
            strokeWidth = 1.85f
            strokeJoin = Paint.Join.ROUND
            strokeCap = Paint.Cap.ROUND
        }
        return object : Drawable() {
            override fun draw(c: Canvas) {
                val save = c.save()
                c.translate(bounds.left.toFloat(),bounds.top.toFloat())
                c.scale(bounds.width()/24f,bounds.height()/24f)
                c.drawPath(path,pen)
                c.restoreToCount(save)
            }
            override fun setAlpha(alpha: Int) { pen.alpha = alpha }
            override fun setColorFilter(filter: ColorFilter?) { pen.colorFilter = filter }
            @Deprecated("Android drawable compatibility")
            override fun getOpacity() = PixelFormat.TRANSLUCENT
            override fun getIntrinsicWidth() = dp(size)
            override fun getIntrinsicHeight() = dp(size)
        }.apply { setBounds(0,0,dp(size),dp(size)) }
    }

    fun command(button: Button, glyph: Glyph, primary: Boolean = false) {
        button.text = ""
        button.background = InsetDrawable(touch(if(primary) accent else Color.TRANSPARENT,14),dp(3))
        button.setCompoundDrawables(icon(glyph,if(primary) paper else ink,22), null,null,null)
        button.setPadding(dp(13),0,0,0)
        button.elevation = 0f
        button.stateListAnimator = android.animation.StateListAnimator().apply {
            fun scale(v:Float)=android.animation.ObjectAnimator.ofPropertyValuesHolder(button,
                android.animation.PropertyValuesHolder.ofFloat("scaleX",v),
                android.animation.PropertyValuesHolder.ofFloat("scaleY",v)).apply{duration=110}
            addState(intArrayOf(android.R.attr.state_pressed),scale(.91f))
            addState(intArrayOf(),scale(1f))
        }
        button.layoutParams = LinearLayout.LayoutParams(dp(48),dp(48))
    }

    fun sheet(
        title: String,
        subtitle: String,
        rows: List<Pair<String, Glyph>>,
        onDismiss: (() -> Unit)? = null,
        chosen: (Int) -> Unit
    ) {
        var exiting = false
        var leaveAction: (Int) -> Unit = {}
        val dialog = object : ComponentDialog(ctx) {
            override fun cancel() = leaveAction(-1)
        }
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        val body = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(12), dp(14), dp(14))
        }
        body.addView(View(ctx).apply{background=tile(border,3)},LinearLayout.LayoutParams(dp(38),dp(4)).apply{gravity=Gravity.CENTER_HORIZONTAL;bottomMargin=dp(12)})
        val top = LinearLayout(ctx).apply { gravity = Gravity.CENTER_VERTICAL }
        val headings = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12),dp(5),0,dp(8))
            addView(TextView(ctx).apply {
                text = subtitle
                setTextColor(accent)
                textSize = 11f
                letterSpacing = .06f
                typeface = InkFonts.meta(ctx)
                maxLines=1
                ellipsize=android.text.TextUtils.TruncateAt.END
            })
            addView(TextView(ctx).apply {
                text = title
                setTextColor(ink)
                typeface = InkFonts.heading(ctx)
                textSize = 28f
            })
        }
        top.addView(headings,LinearLayout.LayoutParams(0,-2,1f))
        top.addView(Button(ctx).apply {
            contentDescription = "Dismiss"
            command(this, Glyph.CLOSE)
            setOnClickListener { leaveAction(-1) }
        })
        body.addView(top)
        val list = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL }
        fun leave(i: Int) {
            if (exiting) return
            exiting = true
            fun done() {
                if (dialog.isShowing) dialog.dismiss()
                if (i >= 0) chosen(i) else onDismiss?.invoke()
            }
            if (!ValueAnimator.areAnimatorsEnabled()) {
                done()
            } else {
                body.animate().alpha(0f).translationY(dp(36).toFloat()).setDuration(155)
                    .withEndAction { done() }.start()
            }
        }
        leaveAction = ::leave
        dialog.onBackPressedDispatcher.addCallback(dialog, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() = leave(-1)
        })
        if(title=="Reader"){
            val quick=LinearLayout(ctx)
            for((i,name) in listOf(17 to "Shield",3 to "Save",15 to "Share",4 to "Reload")){
                quick.addView(TextView(ctx).apply{
                    text=name;typeface=InkFonts.strong(ctx);textSize=13f;gravity=Gravity.CENTER;setTextColor(ink);setPadding(0,dp(14),0,dp(12))
                    setCompoundDrawables(null,icon(rows[i].second,accent,21),null,null)
                    compoundDrawablePadding=dp(9);background=touch(Color.TRANSPARENT,16);minHeight=dp(72)
                    setOnClickListener{haptic(HapticKind.TAP); leave(i)}
                },LinearLayout.LayoutParams(0,-2,1f).apply{setMargins(dp(2),dp(5),dp(2),dp(8))})
            }
            quick.background=tile(card,22)
            list.addView(quick,LinearLayout.LayoutParams(-1,-2).apply{setMargins(dp(6),dp(8),dp(6),dp(12))})
        }
        val order=if(title=="Reader")listOf(18,19,6,2,7,11,12,20,13,21,14,0,1,8,9,10,5,16) else rows.indices.toList()
        for(i in order){
            val (label,glyph)=rows[i]
            val warning = glyph==Glyph.CLEAR || glyph==Glyph.CLOSE
            if(if(title=="Reader")i in setOf(11,0,5) else i>0 && glyph in setOf(Glyph.PAGES,Glyph.SLEEP,Glyph.CLOSE)){
                list.addView(View(ctx).apply {setBackgroundColor(border)},LinearLayout.LayoutParams(-1,dp(1)).apply {
                    setMargins(dp(10),dp(4),dp(10),dp(4))
                })
            }
            list.addView(TextView(ctx).apply {
                text = label
                textSize = 16f
                typeface = InkFonts.ui(ctx)
                setTextColor(if(warning) accent else ink)
                setCompoundDrawables(icon(glyph,if(warning) accent else ink,21),null,null,null)
                compoundDrawablePadding = dp(15)
                setPadding(dp(12),dp(8),dp(8),dp(8))
                background = touch(if(i==0 && glyph==Glyph.TRANSLATE) tint else Color.TRANSPARENT,12)
                minHeight = dp(54)
                gravity = Gravity.CENTER_VERTICAL
                isFocusable = true
                setOnClickListener {haptic(HapticKind.SHEET_ITEM); leave(i)}
            })
        }
        body.addView(ScrollView(ctx).apply {addView(list)}, LinearLayout.LayoutParams(-1,-2))
        dialog.setContentView(body)
        dialog.window?.apply {
            setBackgroundDrawable(tile(paper,24))
            setGravity(Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL)
            setDimAmount(.38f)
            setWindowAnimations(0)
        }
        if(ctx is PrivateReader)dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        if (ctx is MainActivity) ctx.trackDialog(dialog)
        dialog.show()
        if (ValueAnimator.areAnimatorsEnabled()) {
            body.translationY = dp(32).toFloat()
            body.animate().translationY(0f).setDuration(170).start()
        }
        
        var down=0f
        headings.setOnTouchListener { _,e ->
            when(e.actionMasked){
                MotionEvent.ACTION_DOWN -> down=e.rawY
                MotionEvent.ACTION_MOVE -> body.translationY=maxOf(0f,e.rawY-down)
                else -> if(body.translationY>dp(52))leave(-1) else body.animate().translationY(0f).setDuration(130).start()
            };true
        }
        dialog.window?.apply {
            val screen = ctx.resources.displayMetrics
            attributes = attributes.apply { y = dp(10) }
            setLayout(minOf(screen.widthPixels-dp(20),dp(480)),WindowManager.LayoutParams.WRAP_CONTENT)
        }
    }
}

internal object InkFonts {
    private val fonts=mutableMapOf<String,Typeface>()
    private fun font(ctx:Context,n:String)=fonts.getOrPut(n){Typeface.createFromAsset(ctx.assets,"type/"+n+".ttf")}
    fun meta(ctx:Context)=font(ctx,"ibmplexmono")
    fun ui(ctx:Context)=fonts.getOrPut("body"){
        Typeface.Builder(ctx.assets,"type/nunito.ttf").setFontVariationSettings("'wght' 550").setWeight(550).build()?:font(ctx,"nunito")
    }
    fun strong(ctx:Context)=fonts.getOrPut("strong"){
        Typeface.Builder(ctx.assets,"type/nunito.ttf").setFontVariationSettings("'wght' 750").setWeight(750).build()?:ui(ctx)
    }
    fun heading(ctx:Context)=font(ctx,"comicneue")
}
