package app.zer0.ripple

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject

/** What [TakuBridge] needs from the activity. Implemented by MainActivity; every method is safe to call from any thread. */
interface BridgeHost {
    /** True only while the top-level page is the bundled origin or the configured server. */
    fun isTrustedCaller(): Boolean
    fun serverUrl(): String
    fun applyServerUrl(origin: String)
    fun openMode(mode: RippleRouter.Mode)
    fun openSettings()
    fun startShare(chooser: Intent)
}

/**
 * Exposed to the page as `window.__rippleAndroid`. JavascriptInterface methods run on a WebView background
 * thread; every call returns a JSON string and never throws into the page.
 */
class TakuBridge(private val context: Context, private val host: BridgeHost) {

    @JavascriptInterface
    fun isTakuAvailable(): String = guarded {
        val feed = providerPresent(TakuGuard.FEED_AUTHORITY)
        val open = providerPresent(TakuGuard.WORKSPACE_AUTHORITY)
        JSONObject().put("available", feed || open).put("homeFeed", feed).put("openAccess", open).toString()
    }

    @JavascriptInterface
    fun callFeed(method: String?, payloadJson: String?): String = guarded {
        val v = TakuGuard.checkFeed(method, payloadJson)
        if (!v.ok) TakuGuard.errorJson(v.error ?: "rejected")
        else call(TakuGuard.FEED_AUTHORITY, method!!, payloadJson)
    }

    @JavascriptInterface
    fun callWorkspace(method: String?, payloadJson: String?): String = guarded {
        val v = TakuGuard.checkWorkspace(method, payloadJson)
        if (!v.ok) TakuGuard.errorJson(v.error ?: "rejected")
        else call(TakuGuard.WORKSPACE_AUTHORITY, method!!, payloadJson)
    }

    @JavascriptInterface
    fun shareRoomLink(url: String?, title: String?): String = guarded {
        val safe = RippleRouter.validateShareUrl(url) ?: return@guarded TakuGuard.errorJson("invalid_url")
        val label = title?.take(200)?.takeIf { it.isNotBlank() } ?: context.getString(R.string.share_title)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, safe)
            putExtra(Intent.EXTRA_SUBJECT, label)
        }
        host.startShare(Intent.createChooser(send, label))
        TakuGuard.okJson(JSONObject().put("url", safe))
    }

    @JavascriptInterface
    fun setServerUrl(url: String?): String = guarded {
        val trimmed = url?.trim().orEmpty()
        if (trimmed.isEmpty()) {
            host.applyServerUrl("")
            return@guarded TakuGuard.okJson(JSONObject().put("serverUrl", ""))
        }
        val origin = RippleRouter.validateServerUrl(trimmed) ?: return@guarded TakuGuard.errorJson("invalid_server_url")
        host.applyServerUrl(origin)
        TakuGuard.okJson(JSONObject().put("serverUrl", origin))
    }

    @JavascriptInterface
    fun getServerUrl(): String = if (host.isTrustedCaller()) host.serverUrl() else ""

    @JavascriptInterface
    fun openMode(mode: String?): String = guarded {
        val m = RippleRouter.Mode.parse(mode) ?: return@guarded TakuGuard.errorJson("unknown_mode")
        host.openMode(m)
        TakuGuard.okJson(JSONObject().put("mode", m.key))
    }

    @JavascriptInterface
    fun openSettings(): String = guarded {
        host.openSettings()
        TakuGuard.okJson(null)
    }

    @JavascriptInterface
    fun getHostInfo(): String = guarded {
        JSONObject()
            .put("platform", "android")
            .put("appId", BuildConfig.APPLICATION_ID)
            .put("versionName", BuildConfig.VERSION_NAME)
            .put("sdkInt", Build.VERSION.SDK_INT)
            .put("takuAvailable", providerPresent(TakuGuard.FEED_AUTHORITY) || providerPresent(TakuGuard.WORKSPACE_AUTHORITY))
            .put("serverUrl", host.serverUrl())
            .toString()
    }

    private inline fun guarded(block: () -> String): String {
        if (!host.isTrustedCaller()) return TakuGuard.errorJson("untrusted_origin")
        return try {
            block()
        } catch (e: SecurityException) {
            TakuGuard.errorJson("permission_denied")
        } catch (e: Exception) {
            TakuGuard.errorJson("bridge_error:" + e.javaClass.simpleName)
        }
    }

    private fun providerPresent(authority: String): Boolean =
        context.packageManager.resolveContentProvider(authority, 0) != null

    private fun call(authority: String, method: String, payloadJson: String?): String {
        val result: Bundle? = context.contentResolver.call(Uri.parse("content://$authority"), method, payloadJson, null)
        return TakuGuard.okJson(result?.let { bundleToJson(it, 0) })
    }

    @Suppress("DEPRECATION")
    private fun bundleToJson(b: Bundle, depth: Int): JSONObject {
        val o = JSONObject()
        if (depth > 4) return o
        for (key in b.keySet()) {
            val v: Any? = b.get(key)
            o.put(key, valueToJson(v, depth))
        }
        return o
    }

    private fun valueToJson(v: Any?, depth: Int): Any = when (v) {
        null -> JSONObject.NULL
        is Boolean, is Int, is Long -> v
        is Double -> if (v.isFinite()) v else JSONObject.NULL
        is Float -> if (v.isFinite()) v.toDouble() else JSONObject.NULL
        is String -> parseJsonText(v) ?: v
        is Bundle -> bundleToJson(v, depth + 1)
        is Array<*> -> JSONArray().also { a -> v.forEach { a.put(valueToJson(it, depth + 1)) } }
        is List<*> -> JSONArray().also { a -> v.forEach { a.put(valueToJson(it, depth + 1)) } }
        else -> v.toString()
    }

    /** Taku providers commonly return JSON text in a Bundle string; surface it as structured JSON when it parses. */
    private fun parseJsonText(s: String): Any? {
        val t = s.trim()
        return try {
            when {
                t.startsWith("{") -> JSONObject(t)
                t.startsWith("[") -> JSONArray(t)
                else -> null
            }
        } catch (e: JSONException) {
            null
        }
    }
}
