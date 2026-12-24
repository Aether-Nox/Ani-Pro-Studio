package com.mangapro.mobile

import android.content.Context
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.view.HapticFeedbackConstants
import android.view.View

internal enum class HapticMode(val key: String, val label: String) {
    OFF("off", "Off"),
    SUBTLE("subtle", "Subtle"),
    CRISP("crisp", "Crisp");

    companion object {
        fun fromKey(raw: String?): HapticMode =
            entries.firstOrNull { it.key == raw } ?: OFF
    }
}

internal enum class HapticKind {
    TAP,
    SHEET_ITEM,
    TOGGLE_ON,
    TOGGLE_OFF,
    CONFIRM,
    REJECT,
    TICK,
    GESTURE_END
}

internal object Haptics {
    private const val PREFS = "mp_prefs"
    private const val KEY_MODE = "haptics_mode"
    private const val COOLDOWN_MS = 28L

    @Volatile private var cachedMode: HapticMode? = null
    @Volatile private var lastFiredAt = 0L

    fun mode(context: Context): HapticMode {
        cachedMode?.let { return it }
        val loaded = HapticMode.fromKey(
            context.applicationContext
                .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getString(KEY_MODE, HapticMode.OFF.key)
        )
        cachedMode = loaded
        return loaded
    }

    fun isEnabled(context: Context): Boolean = mode(context) != HapticMode.OFF

    fun setMode(context: Context, mode: HapticMode) {
        cachedMode = mode
        context.applicationContext
            .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_MODE, mode.key)
            .apply()
    }

    fun setEnabled(context: Context, enabled: Boolean) {
        setMode(context, if (enabled) HapticMode.SUBTLE else HapticMode.OFF)
    }

    fun fire(view: View, kind: HapticKind = HapticKind.TAP, bypassCooldown: Boolean = false) {
        val current = mode(view.context)
        if (current == HapticMode.OFF) return

        val pm = view.context.getSystemService(PowerManager::class.java)
        if (pm?.isPowerSaveMode == true) return

        val now = SystemClock.elapsedRealtime()
        if (!bypassCooldown && now - lastFiredAt < COOLDOWN_MS) return
        lastFiredAt = now

        val constant = resolveConstant(current, kind)
        view.performHapticFeedback(constant)
    }

    private fun resolveConstant(mode: HapticMode, kind: HapticKind): Int = when (kind) {
        HapticKind.TAP ->
            if (mode == HapticMode.SUBTLE) HapticFeedbackConstants.CLOCK_TICK
            else HapticFeedbackConstants.KEYBOARD_TAP

        HapticKind.SHEET_ITEM ->
            if (mode == HapticMode.SUBTLE) HapticFeedbackConstants.CLOCK_TICK
            else HapticFeedbackConstants.VIRTUAL_KEY

        HapticKind.TOGGLE_ON ->
            if (Build.VERSION.SDK_INT >= 34) HapticFeedbackConstants.TOGGLE_ON
            else HapticFeedbackConstants.CLOCK_TICK

        HapticKind.TOGGLE_OFF ->
            if (Build.VERSION.SDK_INT >= 34) HapticFeedbackConstants.TOGGLE_OFF
            else HapticFeedbackConstants.CLOCK_TICK

        HapticKind.CONFIRM ->
            if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.CONFIRM
            else HapticFeedbackConstants.CONTEXT_CLICK

        HapticKind.REJECT ->
            if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.REJECT
            else HapticFeedbackConstants.LONG_PRESS

        HapticKind.TICK ->
            if (Build.VERSION.SDK_INT >= 34) HapticFeedbackConstants.SEGMENT_FREQUENT_TICK
            else HapticFeedbackConstants.CLOCK_TICK

        HapticKind.GESTURE_END ->
            if (Build.VERSION.SDK_INT >= 30) HapticFeedbackConstants.GESTURE_END
            else if (Build.VERSION.SDK_INT >= 27) HapticFeedbackConstants.VIRTUAL_KEY_RELEASE
            else HapticFeedbackConstants.VIRTUAL_KEY
    }
}

internal fun View.haptic(kind: HapticKind = HapticKind.TAP, bypassCooldown: Boolean = false) {
    Haptics.fire(this, kind, bypassCooldown)
}