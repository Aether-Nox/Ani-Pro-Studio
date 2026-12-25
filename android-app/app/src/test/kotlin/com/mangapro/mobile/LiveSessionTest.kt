package com.mangapro.mobile

import org.junit.Assert.*
import org.junit.Test

class LiveSessionTest {
    @Test fun subframeReservationsAreBoundedAndReusable() {
        val pending = SubframeQueue()
        repeat(8) { assertTrue(pending.reserve("frame$it.test")) }
        assertFalse(pending.reserve("extra.test"))
        pending.remove("frame1.test")
        assertFalse(pending.reserve("frame2.test"))
        assertTrue(pending.reserve("frame1.test"))
    }
    @Test fun externalInputs() {
        for (raw in listOf(
            "javascript:alert(1)", "data:text/plain,test", "file:///a", "intent://a", "content://x",
            "blob:https://site.test/1", "https://user@site.test", "https://site.test:65536",
            "https://ink.mangapro.invalid./", "https://site.test\\@other.test", "https://a.test/\nx"
        )) {
            assertNull(raw, NavigationPolicy.externalUrl(raw))
        }
        for (url in listOf("https://reader.test/chapter/1?title=one", "http://reader.test/", "HTTPS://example.org:443/")) {
            assertEquals(url, NavigationPolicy.externalUrl(url))
        }
    }

    @Test fun endpoints() {
        assertEquals("application/xml", PlayerNetwork.mime("ads.test", "/vmap.xml", null, "empty"))
        assertEquals("application/xml", PlayerNetwork.mime("ads.test", "/VMAP.XML", null, "empty"))
        assertEquals("application/xml", PlayerNetwork.mime("ads.test", "/get", "output=vast", ""))
        assertEquals("application/xml", PlayerNetwork.mime("ads.test", "/get", "slot=PostRoll", ""))
        assertEquals("application/xml", PlayerNetwork.mime("ads.test", "/gampad/ads", null, "empty"))
        assertEquals("application/javascript", PlayerNetwork.mime("imasdk.googleapis.com", "/js/sdkloader/ima3.js", null, "script"))
        assertEquals("application/javascript", PlayerNetwork.mime("IMASDK.GOOGLEAPIS.COM", "/JS/SDKLOADER/IMA3.JS", null, "script"))
        assertEquals("text/plain", PlayerNetwork.mime("proxy.cdn.yandex.net", "/clip.mp4", null, "video"))
        assertEquals("text/plain", PlayerNetwork.mime("cdn.hilltopads.net", "/clip.MP4", null, "video"))
        assertEquals("application/xml", PlayerNetwork.mime("s.exosrv.com", "/vast.xml", null, "empty"))
        assertEquals("application/xml", PlayerNetwork.mime("YANDEX.RU", "/ADS/banner", null, "empty"))

        assertTrue(PlayerNetwork.isImaSdk("imasdk.googleapis.com", "/js/sdkloader/ima3.js"))
        assertTrue(PlayerNetwork.isImaSdk("IMASDK.GOOGLEAPIS.COM.", "/js/sdkloader/IMA3.MJS"))
        assertFalse(PlayerNetwork.isImaSdk("imasdk.googleapis.com.good.org", "/js/sdkloader/ima3.js"))
        assertFalse(PlayerNetwork.isImaSdk("media.cloudfront.net", "/player.js"))

        assertTrue(PlayerNetwork.isAdHost("cdn.exoclick.com", "/tag"))
        assertTrue(PlayerNetwork.isAdHost("sub.springserve.com", "/vast"))
        assertTrue(PlayerNetwork.isAdHost("YANDEX.RU", "/ADS/promo"))
        assertFalse(PlayerNetwork.isAdHost("proxy.cdn.yandex.net.good.org", "/movie"))
        assertFalse(PlayerNetwork.isAdHost("notexoclick.com", "/video.mp4"))

        assertNull(PlayerNetwork.mime("media.cloudfront.net", "/movie.m3u8", null, "empty"))
        assertNull(PlayerNetwork.mime("media.cloudfront.net", "/preroll.mp4", null, "video"))
        assertNull(PlayerNetwork.mime("notyandex.ru", "/ads", null, "empty"))
        assertNull(PlayerNetwork.mime("cdn.test", "/vast-landscape.jpg", null, "image"))
    }

    @Test fun suffixParity() {
        val index = FilterIndex("a.test\nabc.test\nfoo.example.org\nzzz.example.com\n".toByteArray())
        for (h in listOf("a.test", "abc.test", "child.abc.test", "cdn.foo.example.org", "zzz.example.com")) {
            assertTrue(index.matchesSuffix(h))
        }
        for (h in listOf("notabc.test", "abc.test.com", "example.org", "localhost", "a.test.")) {
            assertFalse(index.matchesSuffix(h))
        }
    }
}