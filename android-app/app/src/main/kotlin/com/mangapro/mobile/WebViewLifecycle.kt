package com.mangapro.mobile

import android.view.ViewGroup
import android.webkit.WebView
import android.webkit.WebViewClient

/** Renderer-gone views must never receive normal browser commands. */
internal fun WebView.disposeBrowser(dead:Boolean = false) {
    if (!dead) {
        stopLoading()
        onPause()
        webChromeClient = null
        webViewClient = WebViewClient()
        setOnScrollChangeListener(null)
    }
    (parent as? ViewGroup)?.removeView(this)
    removeAllViews()
    destroy()
}
