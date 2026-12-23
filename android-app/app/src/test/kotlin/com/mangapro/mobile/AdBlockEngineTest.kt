package com.mangapro.mobile

import org.junit.Assert.*
import org.junit.Test

class AdBlockEngineTest {
    @Test
    fun malformedPanelIsRejected() {
        val translator = GeminiTranslator()
        assertFalse(translator.validImage(""))
        assertNull(translator.validated("{}"))
    }

    @Test fun fortressRedirectChainsAndPopunders() {
        val n = NavigationPolicy()
        assertFalse(n.hold("read.test","other.test","/",true,false,0))
        assertFalse(n.hold("other.test","hop.test","/",false,true,40))
        assertFalse(n.hold("hop.test","two.test","/",false,true,50))
        assertTrue(n.hold("two.test","three.test","/",false,true,80))
        assertTrue(n.hold("read.test","read.test","/adclick/1",true,false,120))
        n.child(300)
        assertTrue(n.hold("read.test","sale.test","/",true,false,400))
        assertFalse(n.hold("read.test","read.test","/chapter/2",true,false,450))
        assertFalse(n.hold("read.test","pay.test","/",true,false,9000))
    }

    @Test fun matchingRespectsHostBoundariesAndScope() {
        val net = NetworkFilters(FilterIndex("ads.example".toByteArray()), FilterIndex(
            listOf("shared.test", "/ads/", "script", "", "reader.test", "safe.reader.test", "", "").joinToString("\t").toByteArray()
        ))
        assertTrue(net.matches("img.ads.example","reader.test","/file","image"))
        assertFalse(net.matches("notads.example","reader.test","/file","image"))
        assertTrue(net.matches("shared.test","reader.test","/ads/tag.js","script"))
        assertFalse(net.matches("shared.test","safe.reader.test","/ads/tag.js","script"))
        assertFalse(net.matches("shared.test","reader.test","/comic","script"))
        assertFalse(net.matches("shared.test","reader.test","/ads/tag.js","image"))
        assertFalse(net.matches("shared.test","reader.test","/ads/tag.js",""))
    }

    @Test fun actualAndroidDomainListsKeepSharedHostingAvailable() {
        for (name in listOf("domains.txt", "standard.txt")) {
            val net = NetworkFilters(FilterIndex(java.io.File("src/main/assets/shield/$name").readBytes()))
            for (cdn in listOf("cdn.cloudfront.net", "s3.amazonaws.com", "site.github.io", "cdn.akamaihd.net")) {
                assertFalse(net.matches(cdn,"reader.test","/chapter.jpg","image"))
            }
        }
    }

    @Test fun androidIndexRoundTripsEveryHostAndCosmeticRecord() {
        val root = java.io.File("src/main/assets/shield")
        for (name in listOf("domains.txt","standard.txt","hosts.txt","scoped.tsv")) {
            val file = root.resolve(name)
            val index = FilterIndex(file.readBytes())
            file.forEachLine { row -> assertTrue(row.substringBefore('\t') in index) }
        }
        val file = root.resolve("cosmetics.json")
        val index = FilterIndex(file.readBytes(),true)
        val data = org.json.JSONObject(file.readText())
        assertEquals(data.length(),index.size)
        for (key in data.keys()) {
            val actual = org.json.JSONArray(index.values(key).single())
            assertEquals(data.getJSONArray(key).toString(),actual.toString())
        }
    }

    @Test fun malformedAndInvertedBoxesAreRejected() {
        val tr = GeminiTranslator()
        val ok = """{"translations":[{"box_2d":[0,5,20,30],"translated":"Hello"}]}"""
        assertNotNull(tr.validated(ok))
        assertNotNull(tr.validated(ok.replace("20,30","20.125,30.5")))
        assertNull(tr.validated(ok.replace("20,30","20,3")))
        assertNull(tr.validated(ok.replace("20,30","20,3000")))
        assertNull(tr.validated("{"))
        assertFalse(tr.validImage("/9j/" + "A".repeat(4200000)))
    }
}
