package app.zer0.ripple

import app.zer0.ripple.RippleRouter.Launch
import app.zer0.ripple.RippleRouter.Mode
import app.zer0.ripple.RippleRouter.Route
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RippleRouterTest {

    @Test fun bundledUrlsUseAssetRoot() {
        assertEquals("https://appassets.androidplatform.net/index.html", RippleRouter.urlFor(Route(Mode.ROOM)))
        assertEquals("https://appassets.androidplatform.net/index.html?mode=desk&theme=taku", RippleRouter.urlFor(Route(Mode.DESK)))
        assertEquals("https://appassets.androidplatform.net/index.html?mode=desk&board=hq&theme=taku", RippleRouter.urlFor(Route(Mode.DESK, board = "hq")))
        assertEquals("https://appassets.androidplatform.net/index.html?mode=desk&board=taku&widget=1&theme=taku", RippleRouter.urlFor(Route(Mode.WIDGET)))
        assertEquals("https://appassets.androidplatform.net/index.html?mode=dock", RippleRouter.urlFor(Route(Mode.DOCK)))
    }

    @Test fun roomSecretGoesInFragment() {
        assertEquals("https://appassets.androidplatform.net/index.html#abc_DEF-123", RippleRouter.urlFor(Route(Mode.ROOM, secret = "abc_DEF-123")))
        // an invalid secret is dropped from the URL rather than injected
        assertEquals("https://appassets.androidplatform.net/index.html", RippleRouter.urlFor(Route(Mode.ROOM, secret = "a b#c")))
    }

    @Test fun serverUrlsUseServerRoot() {
        assertEquals("https://ripple.example.com/", RippleRouter.urlFor(Route(Mode.ROOM), "https://ripple.example.com"))
        assertEquals("http://100.64.1.2:4173/?mode=desk&board=hq&theme=taku", RippleRouter.urlFor(Route(Mode.DESK, board = "hq"), "http://100.64.1.2:4173"))
    }

    @Test fun deepLinks() {
        assertEquals(Launch.Open(Route(Mode.ROOM)), RippleRouter.parseDeepLink("ripple://room"))
        assertEquals(Launch.Open(Route(Mode.ROOM, secret = "s3cret")), RippleRouter.parseDeepLink("ripple://room#s3cret"))
        assertEquals(Launch.Open(Route(Mode.DESK)), RippleRouter.parseDeepLink("ripple://desk"))
        assertEquals(Launch.Open(Route(Mode.DESK, board = "hq")), RippleRouter.parseDeepLink("ripple://desk/hq"))
        assertEquals(Launch.Open(Route(Mode.WIDGET)), RippleRouter.parseDeepLink("ripple://widget"))
        assertEquals(Launch.Open(Route(Mode.ROOM)), RippleRouter.parseDeepLink("RIPPLE://ROOM"))
    }

    @Test fun malformedDeepLinksAreRejected() {
        assertNull(RippleRouter.parseDeepLink(null))
        assertNull(RippleRouter.parseDeepLink(""))
        assertNull(RippleRouter.parseDeepLink("https://room"))
        assertNull(RippleRouter.parseDeepLink("ripple://unknown"))
        assertNull(RippleRouter.parseDeepLink("ripple://desk/../etc"))
        assertNull(RippleRouter.parseDeepLink("ripple://desk/a/b"))
        assertNull(RippleRouter.parseDeepLink("ripple://room#bad secret"))
    }

    @Test fun connectDeepLink() {
        assertEquals(Launch.Connect(null), RippleRouter.parseDeepLink("ripple://connect"))
        assertEquals(Launch.Connect("https://ripple.example.com"), RippleRouter.parseDeepLink("ripple://connect?url=https%3A%2F%2Fripple.example.com%2Fx"))
        assertEquals(Launch.Connect("http://192.168.1.5:5173"), RippleRouter.parseDeepLink("ripple://connect?url=http%3A%2F%2F192.168.1.5%3A5173"))
        assertNull(RippleRouter.parseDeepLink("ripple://connect?url=javascript%3Aalert(1)"))
        assertNull(RippleRouter.parseDeepLink("ripple://connect?url=http%3A%2F%2Fevil.example.com"))
    }

    @Test fun serverUrlAllowlist() {
        assertEquals("https://ripple.example.com", RippleRouter.validateServerUrl("https://Ripple.Example.com/"))
        assertEquals("https://ripple.example.com:8443", RippleRouter.validateServerUrl("https://ripple.example.com:8443/a?b=1#c"))
        assertEquals("https://ripple.example.com", RippleRouter.validateServerUrl("https://ripple.example.com:443"))
        assertEquals("http://localhost:5173", RippleRouter.validateServerUrl("http://localhost:5173"))
        assertEquals("http://127.0.0.1:4173", RippleRouter.validateServerUrl("http://127.0.0.1:4173"))
        assertEquals("http://10.0.0.7:5173", RippleRouter.validateServerUrl("http://10.0.0.7:5173"))
        assertEquals("http://172.20.1.1", RippleRouter.validateServerUrl("http://172.20.1.1"))
        assertEquals("http://192.168.0.9:5173", RippleRouter.validateServerUrl("http://192.168.0.9:5173"))
        assertEquals("http://100.100.7.7:5173", RippleRouter.validateServerUrl("http://100.100.7.7:5173"))
        assertEquals("http://mac-studio.tail1234.ts.net:5173", RippleRouter.validateServerUrl("http://mac-studio.tail1234.ts.net:5173"))
    }

    @Test fun serverUrlRejections() {
        for (bad in listOf(
            "javascript:alert(1)", "JaVaScRiPt:alert(1)", "file:///sdcard/x.html", "data:text/html,<script>1</script>",
            "content://app.zer0.ripple/x", "ftp://ripple.example.com", "ws://ripple.example.com", "//ripple.example.com",
            "ripple.example.com", "", "   ", "https://", "https://user:pw@ripple.example.com",
            "http://example.com", "http://8.8.8.8", "http://172.32.0.1", "http://100.128.0.1", "http://localhost.evil.com",
            "http://192.168.0.256", "https://ripple.example.com/ x", "https://appassets.androidplatform.net",
        )) {
            assertNull("should reject: $bad", RippleRouter.validateServerUrl(bad))
        }
        assertNull(RippleRouter.validateServerUrl(null))
    }

    @Test fun trustedOrigins() {
        assertTrue(RippleRouter.isTrustedOrigin("https://appassets.androidplatform.net/", null))
        assertTrue(RippleRouter.isTrustedOrigin("https://appassets.androidplatform.net:443", null))
        assertFalse(RippleRouter.isTrustedOrigin("http://appassets.androidplatform.net", null))
        assertFalse(RippleRouter.isTrustedOrigin("https://evil.example.com", null))
        assertTrue(RippleRouter.isTrustedOrigin("https://ripple.example.com/room", "https://ripple.example.com"))
        assertFalse(RippleRouter.isTrustedOrigin("https://other.example.com", "https://ripple.example.com"))
        assertFalse(RippleRouter.isTrustedOrigin(null, null))
        assertFalse(RippleRouter.isTrustedOrigin("about:blank", null))
    }

    @Test fun sharePayloads() {
        val s = RippleRouter.parseShare("Look at this https://example.com/a?b=1, nice", "A title")!!
        assertEquals("https://example.com/a?b=1", s.url)
        assertEquals("A title", s.title)
        assertEquals("Look at this https://example.com/a?b=1, nice", s.text)

        val note = RippleRouter.parseShare("  just a note  ", null)!!
        assertEquals("just a note", note.text)
        assertNull(note.url)
        assertNull(note.title)

        assertNull(RippleRouter.parseShare("   ", null))
        assertNull(RippleRouter.parseShare(null, "x"))
        assertNull(RippleRouter.parseShare("javascript:alert(1)", null)!!.url)
        assertEquals(RippleRouter.MAX_SHARE_CHARS, RippleRouter.parseShare("x".repeat(20000), null)!!.text.length)
    }

    @Test fun shareScriptEscapesPayload() {
        val s = RippleRouter.parseShare("""say "hi" </script> \ and a line
break https://example.com/x""", null)!!
        val script = RippleRouter.shareScript(s)
        assertTrue(script.contains("__rippleIncomingShare"))
        assertTrue(script.contains("__rippleShareQueue"))
        // the JSON literal inside (...)(<json>); parses back to the original text
        val json = script.substringAfter("})(").removeSuffix(");")
        assertEquals(s.text, JSONObject(json).getString("text"))
        assertFalse(json.contains("\n"))
    }

    @Test fun insetsScript() {
        val js = RippleRouter.insetsScript(24f, 16.25f, 0f, -3f, 300f)
        assertTrue(js.contains("'--ripple-safe-top','24.0px'"))
        assertTrue(js.contains("'--ripple-safe-bottom','16.2px'") || js.contains("'--ripple-safe-bottom','16.3px'"))
        assertTrue(js.contains("'--ripple-safe-right','0.0px'"))
        assertTrue(js.contains("'--ripple-ime-bottom','300.0px'"))
        assertTrue(RippleRouter.insetsScript(Float.NaN, 0f, 0f, 0f, 0f).contains("'--ripple-safe-top','0.0px'"))
    }

    @Test fun assetPaths() {
        assertEquals("index.html", RippleRouter.safeAssetPath(""))
        assertEquals("index.html", RippleRouter.safeAssetPath("/"))
        assertEquals("index.html", RippleRouter.safeAssetPath("index.html"))
        assertEquals("assets/index-abc.js", RippleRouter.safeAssetPath("assets/index-abc.js"))
        assertEquals("assets/x/index.html", RippleRouter.safeAssetPath("assets/x/"))
        assertNull(RippleRouter.safeAssetPath("../secret"))
        assertNull(RippleRouter.safeAssetPath("assets/../../secret"))
        assertNull(RippleRouter.safeAssetPath("a//b"))
        assertNull(RippleRouter.safeAssetPath("a\\b"))
    }

    @Test fun mimeTypes() {
        assertEquals("application/wasm", RippleRouter.mimeFor("assets/loro_wasm_bg-1.wasm"))
        assertEquals("text/javascript", RippleRouter.mimeFor("assets/index-1.js"))
        assertEquals("text/javascript", RippleRouter.mimeFor("assets/x.mjs"))
        assertEquals("text/css", RippleRouter.mimeFor("assets/index.css"))
        assertEquals("text/html", RippleRouter.mimeFor("app.html"))
        assertEquals("font/woff2", RippleRouter.mimeFor("assets/f.woff2"))
        assertEquals("application/octet-stream", RippleRouter.mimeFor("assets/blob"))
        assertTrue(RippleRouter.isTextMime("text/css"))
        assertFalse(RippleRouter.isTextMime("application/wasm"))
    }

    @Test fun modes() {
        assertEquals(Mode.DESK, Mode.parse(" Desk "))
        assertNull(Mode.parse("nope"))
        assertNull(Mode.parse(null))
        assertNotNull(Mode.parse("dock"))
    }
}
