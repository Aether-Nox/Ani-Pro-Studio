package com.mangapro.mobile

import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView

/** Chrome-style bottom grouped tab switcher. Zero external dependencies. */
internal class BottomTabStrip(
    context: Context,
    private val onGroupClick: () -> Unit,
    private val onSelectTab: (TabSession) -> Unit,
    private val onCloseTab: (TabSession) -> Unit,
    private val onTabLongPress: (TabSession) -> Unit,
    private val onNewTab: () -> Unit,
    private val onOverviewClick: () -> Unit
) : LinearLayout(context) {

    private val dp = resources.displayMetrics.density
    private fun px(v: Int) = (v * dp).toInt()

    private var rendered: List<Any?>? = null
    private var dark = false
    private val divider = View(context)
    private val row = LinearLayout(context)
    private val groupChip = LinearLayout(context)
    private val groupDot = View(context)
    private val groupText = TextView(context)
    private val scrollView = HorizontalScrollView(context)
    private val tabsContainer = LinearLayout(context)
    private val addBtn = Button(context)
    private val countBtn = Button(context)

    init {
        orientation = VERTICAL
        visibility = View.GONE

        divider.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, px(1).coerceAtLeast(1))
        addView(divider)

        row.apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(px(8), px(6), px(8), px(6))
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)
        }

        // Left: active group chip
        groupDot.layoutParams = LayoutParams(px(9), px(9)).apply { marginEnd = px(6) }
        groupText.apply {
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            maxWidth = px(78)
        }
        groupChip.apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(px(10), px(8), px(10), px(8))
            minimumHeight = px(38)
            contentDescription = "Switch or manage tab groups"
            layoutParams = LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                marginEnd = px(6)
            }
            addView(groupDot)
            addView(groupText)
            setOnClickListener { onGroupClick() }
        }
        row.addView(groupChip)

        // Center: horizontal scrollable tab chips in active group
        tabsContainer.apply {
            orientation = HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        scrollView.apply {
            isHorizontalScrollBarEnabled = false
            isFillViewport = false
            layoutParams = LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f)
            addView(tabsContainer)
        }
        row.addView(scrollView)

        // Right: "+" new tab in group & "[N]" tab count badge
        addBtn.apply {
            text = "+"
            textSize = 20f
            isAllCaps = false
            stateListAnimator = null
            elevation = 0f
            minWidth = px(40)
            minimumWidth = px(40)
            minHeight = px(38)
            minimumHeight = px(38)
            setPadding(px(8), 0, px(8), 0)
            contentDescription = "New tab in group"
            layoutParams = LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                marginStart = px(4)
            }
            setOnClickListener { onNewTab() }
        }
        countBtn.apply {
            text = "1"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            isAllCaps = false
            stateListAnimator = null
            elevation = 0f
            minWidth = px(34)
            minimumWidth = px(34)
            minHeight = px(34)
            minimumHeight = px(34)
            setPadding(px(6), 0, px(6), 0)
            contentDescription = "All tab groups"
            layoutParams = LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                marginStart = px(4)
            }
            setOnClickListener { onOverviewClick() }
        }
        row.addView(addBtn)
        row.addView(countBtn)
        addView(row)
        applyTheme(false)
    }

    private fun roundedRect(fill: Int, stroke: Int = Color.TRANSPARENT, strokePx: Int = 0, radiusDp: Int = 14) =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusDp * dp
            setColor(fill)
            if (strokePx > 0) setStroke(strokePx, stroke)
        }

    private fun circle(fill: Int) = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(fill)
    }

    fun applyTheme(isDark: Boolean) {
        dark = isDark
        rendered = null
        val bg = if (dark) Color.parseColor("#141820") else Color.parseColor("#FCFAF6")
        val line = if (dark) Color.parseColor("#2D374B") else Color.parseColor("#E7E2DA")
        val text = if (dark) Color.parseColor("#F4F6FA") else Color.parseColor("#172033")
        val accent = if (dark) Color.parseColor("#FF8968") else Color.parseColor("#B53720")
        val chipBg = if (dark) Color.parseColor("#20283A") else Color.WHITE

        setBackgroundColor(bg)
        divider.setBackgroundColor(line)
        groupChip.background = ReaderChrome(context,dark).touch(chipBg,13)
        groupText.setTextColor(text)
        addBtn.background = ReaderChrome(context,dark).touch(chipBg,12)
        addBtn.setTextColor(accent)
        countBtn.background = ReaderChrome(context,dark).touch(text,11)
        countBtn.setTextColor(bg)
    }

    fun render(group: TabGroup?, activeTab: TabSession?, totalTabs: Int) {
        if (group == null) {
            rendered=null
            groupText.text=""
            countBtn.text="0"
            tabsContainer.removeAllViews()
            return
        }
        val state = buildList<Any?> {
            add(group.id); add(group.name); add(group.color); add(activeTab?.id); add(totalTabs)
            for(t in group.tabs) { add(t.id); add(t.isLive); add(t.shortLabel()) }
        }
        if (rendered == state) return
        rendered = state
        groupDot.background = circle(group.color)
        groupText.text = group.name
        countBtn.text = totalTabs.coerceAtMost(99).toString()

        tabsContainer.removeAllViews()
        val activeBg = if (dark) Color.parseColor("#30292C") else Color.parseColor("#FFF6EF")
        val idleBg = if (dark) Color.parseColor("#1A2030") else Color.parseColor("#F0EDE8")
        val activeInk = if (dark) Color.parseColor("#F7F9FC") else Color.parseColor("#141B29")
        val idleInk = if (dark) Color.parseColor("#A7B4CA") else Color.parseColor("#546074")

        var activeChipView: View? = null

        for (tab in group.tabs) {
            val isActive = tab.id == activeTab?.id
            val chip = LinearLayout(context).apply {
                orientation = HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(px(10), px(6), if (isActive) px(4) else px(10), px(6))
                minimumHeight = px(38)
                background = roundedRect(
                    fill = if (isActive) activeBg else idleBg,
                    stroke = if (isActive) group.color else Color.TRANSPARENT,
                    strokePx = if (isActive) px(1) else 0,
                    radiusDp = 15
                )
                layoutParams = LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT).apply {
                    marginEnd = px(6)
                }
                setOnClickListener { onSelectTab(tab) }
                setOnLongClickListener {
                    onTabLongPress(tab)
                    true
                }
            }

            // Filled dot = live WebView in RAM; hollow dot = hibernated (0 MB WebView RAM)
            val stateDot = TextView(context).apply {
                text = if (tab.isLive) "●" else "○"
                textSize = 9f
                setTextColor(if (tab.isLive) group.color else idleInk)
                setPadding(0, 0, px(5), 0)
            }
            val label = TextView(context).apply {
                text = tab.shortLabel()
                textSize = 12.5f
                typeface = if (isActive) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                setTextColor(if (isActive) activeInk else idleInk)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                maxWidth = px(112)
            }
            chip.addView(stateDot)
            chip.addView(label)

            if (isActive) {
                val close = TextView(context).apply {
                    text = "×"
                    textSize = 16f
                    gravity = Gravity.CENTER
                    setTextColor(idleInk)
                    minWidth = px(36)
                    minHeight = px(32)
                    setPadding(px(4), 0, px(4), 0)
                    contentDescription = "Close tab"
                    setOnClickListener { onCloseTab(tab) }
                }
                chip.addView(close)
                activeChipView = chip
            }

            tabsContainer.addView(chip)
        }

        // Keep the active tab chip smoothly scrolled into view
        activeChipView?.let { target ->
            scrollView.post {
                if(target.parent !== tabsContainer) return@post
                val desiredX = (target.left - (scrollView.width - target.width) / 2).coerceAtLeast(0)
                if (scrollView.scrollX != desiredX) scrollView.scrollTo(desiredX, 0)
            }
        }
    }
}