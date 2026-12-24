package com.mangapro.mobile

import android.webkit.*
import androidx.webkit.ServiceWorkerClientCompat
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebViewFeature
import java.lang.ref.WeakReference

/** A provider owns the callback longer than the Activity. Never retain its views or infer a
 * private worker's initiator from the currently focused regular tab. */
internal object WorkerShield {
    fun attach(engine:AdBlockEngine, profile:String?) {
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_SHOULD_INTERCEPT_REQUEST))return
        val ref=WeakReference(engine)
        if(profile==null) {
            ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(object:ServiceWorkerClientCompat(){
                override fun shouldInterceptRequest(request:WebResourceRequest)=ref.get()?.workerRequest(request)
            })
        } else if(WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)){
            androidx.webkit.ProfileStore.getInstance().getOrCreateProfile(profile).serviceWorkerController
                .setServiceWorkerClient(object:ServiceWorkerClient(){
                    override fun shouldInterceptRequest(request:WebResourceRequest)=ref.get()?.workerRequest(request)
                })
        }
    }
}
