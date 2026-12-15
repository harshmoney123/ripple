package app.zer0.ripple

import kotlin.math.floor
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/**
 * Fail-closed policy for what the Ripple web page may ask of Taku OS through [TakuBridge].
 * Pure Kotlin + org.json: unit-tested on the JVM.
 */
object TakuGuard {
    const val FEED_AUTHORITY = "org.agentos.agent.home-feed"
    const val WORKSPACE_AUTHORITY = "org.agentos.assistant.open-access"
    const val RIPPLE_ID_PREFIX = "ripple."

    val FEED_METHODS = setOf("feed/publish", "feed/generate", "feed/get", "feed/list", "feed/retract")
    val WORKSPACE_METHODS = setOf(
        "workspaces/list", "workspaces/apps", "workspaces/preview", "workspaces/pause", "workspaces/takeControl",
        "workspaces/input", "workspaces/returnAndResume", "workspaces/executionStatus", "request_apps", "release_apps",
    )

    data class Verdict(val ok: Boolean, val error: String? = null)

    private val ALLOW = Verdict(true)
    private fun deny(code: String) = Verdict(false, code)

    // displayId, display_id, display, displayIds, targetDisplayId ...
    private val DISPLAY_KEY = Regex("^(target|source)?display(id|ids|s)?$")
    private const val MAX_DEPTH = 32

    fun checkFeed(method: String?, payloadJson: String?): Verdict {
        if (method == null || method !in FEED_METHODS) return deny("method_not_allowed")
        val obj = parseObject(payloadJson) ?: return deny("invalid_payload")
        // Ripple only ever touches its own cards in the shared Home Feed.
        if (method == "feed/publish" || method == "feed/retract") {
            val ids = mutableListOf<String>()
            for (scope in listOf(obj, obj.optJSONObject("card"))) {
                if (scope == null) continue
                for (key in listOf("id", "cardId", "card_id")) {
                    if (!scope.has(key)) continue
                    val v = scope.get(key)
                    if (v !is String) return deny("ripple_id_required")
                    ids.add(v)
                }
            }
            if (ids.isEmpty()) return deny("ripple_id_required")
            if (ids.any { !it.startsWith(RIPPLE_ID_PREFIX) || it.length == RIPPLE_ID_PREFIX.length }) return deny("ripple_id_prefix_required")
        }
        return ALLOW
    }

    fun checkWorkspace(method: String?, payloadJson: String?): Verdict {
        if (method == null || method !in WORKSPACE_METHODS) return deny("method_not_allowed")
        val obj = parseObject(payloadJson) ?: return deny("invalid_payload")
        // Display 0 is the phone's own screen: Ripple never drives it. Any display field that is not a whole number >= 1 is refused.
        if (violatesDisplayGuard(obj, 0)) return deny("display_0_forbidden")
        return ALLOW
    }

    fun errorJson(code: String): String = JSONObject().put("ok", false).put("error", code).toString()

    fun okJson(result: Any?): String = JSONObject().put("ok", true).put("result", result ?: JSONObject.NULL).toString()

    private fun parseObject(payloadJson: String?): JSONObject? {
        val s = payloadJson?.trim().orEmpty()
        if (s.isEmpty()) return JSONObject()
        return try { JSONObject(s) } catch (e: JSONException) { null }
    }

    private fun violatesDisplayGuard(node: Any?, depth: Int): Boolean {
        if (depth > MAX_DEPTH) return true
        when (node) {
            is JSONObject -> {
                for (key in node.keys()) {
                    val v = node.opt(key)
                    if (DISPLAY_KEY.matches(key.lowercase().replace("_", ""))) {
                        if (!displayValueOk(v)) return true
                    } else if (violatesDisplayGuard(v, depth + 1)) return true
                }
            }
            is JSONArray -> for (i in 0 until node.length()) if (violatesDisplayGuard(node.opt(i), depth + 1)) return true
        }
        return false
    }

    private fun displayValueOk(v: Any?): Boolean = when (v) {
        is Number -> wholeAtLeastOne(v.toDouble())
        is String -> v.trim().toDoubleOrNull()?.let { wholeAtLeastOne(it) } ?: false
        is JSONArray -> v.length() > 0 && (0 until v.length()).all { displayValueOk(v.opt(it)) }
        else -> false
    }

    private fun wholeAtLeastOne(d: Double) = d.isFinite() && d >= 1.0 && d == floor(d)
}
