package app.zer0.ripple

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TakuGuardTest {

    @Test fun feedMethodAllowlist() {
        for (m in listOf("feed/generate", "feed/get", "feed/list")) assertTrue(m, TakuGuard.checkFeed(m, "{}").ok)
        assertTrue(TakuGuard.checkFeed("feed/publish", """{"id":"ripple.room.1"}""").ok)
        assertTrue(TakuGuard.checkFeed("feed/retract", """{"id":"ripple.room.1"}""").ok)
        for (m in listOf("feed/delete", "feed/", "FEED/LIST", "workspaces/list", "", "feed/list ", "../feed/list")) {
            assertEquals(m, "method_not_allowed", TakuGuard.checkFeed(m, "{}").error)
        }
        assertEquals("method_not_allowed", TakuGuard.checkFeed(null, "{}").error)
    }

    @Test fun feedPublishNeedsRipplePrefix() {
        assertEquals("ripple_id_required", TakuGuard.checkFeed("feed/publish", "{}").error)
        assertEquals("ripple_id_required", TakuGuard.checkFeed("feed/publish", "").error)
        assertEquals("ripple_id_prefix_required", TakuGuard.checkFeed("feed/publish", """{"id":"weather.today"}""").error)
        assertEquals("ripple_id_prefix_required", TakuGuard.checkFeed("feed/retract", """{"id":"Ripple.x"}""").error)
        assertEquals("ripple_id_prefix_required", TakuGuard.checkFeed("feed/retract", """{"id":"ripple."}""").error)
        assertEquals("ripple_id_required", TakuGuard.checkFeed("feed/publish", """{"id":42}""").error)
        // a card nested under "card", and a second id key, are both checked
        assertTrue(TakuGuard.checkFeed("feed/publish", """{"card":{"id":"ripple.a","title":"t"}}""").ok)
        assertEquals("ripple_id_prefix_required", TakuGuard.checkFeed("feed/publish", """{"id":"ripple.a","card":{"id":"other.b"}}""").error)
        assertEquals("ripple_id_prefix_required", TakuGuard.checkFeed("feed/publish", """{"id":"ripple.a","cardId":"other.b"}""").error)
    }

    @Test fun readOnlyFeedCallsDoNotNeedAnId() {
        assertTrue(TakuGuard.checkFeed("feed/get", """{"id":"anything"}""").ok)
        assertTrue(TakuGuard.checkFeed("feed/list", "").ok)
    }

    @Test fun invalidPayloadIsRejected() {
        assertEquals("invalid_payload", TakuGuard.checkFeed("feed/list", "{not json").error)
        assertEquals("invalid_payload", TakuGuard.checkWorkspace("workspaces/list", "[1,2]").error)
        assertEquals("invalid_payload", TakuGuard.checkWorkspace("workspaces/list", "nope").error)
    }

    @Test fun workspaceMethodAllowlist() {
        for (m in TakuGuard.WORKSPACE_METHODS) assertTrue(m, TakuGuard.checkWorkspace(m, """{"displayId":1}""").ok)
        assertEquals(10, TakuGuard.WORKSPACE_METHODS.size)
        for (m in listOf("workspaces/delete", "workspaces", "shell/exec", "feed/list", "", "workspaces/list;rm")) {
            assertEquals(m, "method_not_allowed", TakuGuard.checkWorkspace(m, "{}").error)
        }
        assertEquals("method_not_allowed", TakuGuard.checkWorkspace(null, "{}").error)
    }

    @Test fun displayZeroIsForbidden() {
        for (payload in listOf(
            """{"displayId":0}""", """{"displayId":-1}""", """{"display":0}""", """{"display":-3}""", """{"display_id":0}""",
            """{"DisplayId":0}""", """{"displayId":"0"}""", """{"displayId":" 0 "}""", """{"displayId":0.0}""", """{"displayId":0.5}""",
            """{"displayId":1.5}""", """{"displayId":"abc"}""", """{"displayId":null}""", """{"displayId":false}""", """{"displayId":{}}""",
            """{"displayId":[]}""", """{"displayIds":[1,0]}""", """{"targetDisplayId":0}""",
            """{"input":{"displayId":0,"x":1}}""", """{"a":[{"b":{"display":0}}]}""",
        )) {
            val v = TakuGuard.checkWorkspace("workspaces/input", payload)
            assertFalse("should reject: $payload", v.ok)
            assertEquals(payload, "display_0_forbidden", v.error)
        }
    }

    @Test fun nonZeroDisplaysAndNoDisplayPass() {
        for (payload in listOf(
            """{"displayId":1}""", """{"displayId":2,"x":5}""", """{"display":3}""", """{"displayId":"2"}""", """{"displayId":1.0}""",
            """{"displayIds":[1,2]}""", """{"input":{"displayId":4}}""", """{"workspaceId":"w1"}""", "{}", "",
        )) {
            assertTrue("should pass: $payload", TakuGuard.checkWorkspace("workspaces/input", payload).ok)
        }
    }

    @Test fun displayGuardDoesNotApplyToFeedContent() {
        // feed card text may legitimately carry a "display" field; only workspace calls are display-guarded
        assertTrue(TakuGuard.checkFeed("feed/publish", """{"id":"ripple.a","display":"inline"}""").ok)
    }

    @Test fun deeplyNestedPayloadFailsClosed() {
        val deep = "{\"a\":".repeat(40) + "1" + "}".repeat(40)
        assertEquals("display_0_forbidden", TakuGuard.checkWorkspace("workspaces/list", deep).error)
    }

    @Test fun jsonEnvelopes() {
        val err = JSONObject(TakuGuard.errorJson("display_0_forbidden"))
        assertFalse(err.getBoolean("ok"))
        assertEquals("display_0_forbidden", err.getString("error"))
        val ok = JSONObject(TakuGuard.okJson(JSONObject().put("n", 1)))
        assertTrue(ok.getBoolean("ok"))
        assertEquals(1, ok.getJSONObject("result").getInt("n"))
        assertTrue(JSONObject(TakuGuard.okJson(null)).isNull("result"))
        // quotes in an error code cannot break out of the JSON
        assertEquals("a\"b", JSONObject(TakuGuard.errorJson("a\"b")).getString("error"))
    }
}
