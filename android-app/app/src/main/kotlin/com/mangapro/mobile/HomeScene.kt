package com.mangapro.mobile

/** Choose one local print when opening Home. No timer or preloaded image collection. */
internal object HomeScene {
    fun artwork(scene:String?, dark:Boolean, month:Int):String {
        if (scene=="seasons") return when(month) {
            12,1,2 -> "winter"
            3,4,5 -> "spring"
            6,7,8 -> "day"
            else -> "night"
        }
        return if (dark) "night" else "day"
    }
}
