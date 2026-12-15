package app.zer0.ripple

import java.net.URI
import java.net.URLDecoder
import java.util.Locale
import org.json.JSONObject

/**
 * Pure routing helpers: no Android framework types, so the JVM unit tests exercise every rule.
 *
 * Bundled web assets are served at the ROOT of https://appassets.androidplatform.net/ (see [WwwPathHandler]),
 * so Vite's default `base: "/"` output (`/assets/index-xxx.js`, `.wasm`, `app.html`) resolves exactly as it does on the web.
 */
object RippleRouter {
    const val ASSET_HOST = "appassets.androidplatform.net"
    const val ASSET_ORIGIN = "https://$ASSET_HOST"
    const val ASSET_DIR = "www"
    const val MAX_SHARE_CHARS = 8000

    enum class Mode(val key: String) {
        ROOM("room"), DESK("desk"), WIDGET("widget"), DOCK("dock");

        companion object {
            fun parse(raw: String?): Mode? {
                val k = raw?.trim()?.lowercase(Locale.ROOT) ?: return null
                return Mode.entries.firstOrNull { it.key == k }
            }
        }
    }

    data class Route(val mode: Mode, val board: String? = null, val secret: String? = null)

    sealed class Launch {
        data class Open(val route: Route) : Launch()

        /** `ripple://connect?url=...`; a null [serverUrl] just opens the settings dialog. */
        data class Connect(val serverUrl: String?) : Launch()
    }

    data class SharedContent(val text: String, val url: String?, val title: String?)

    private val ID_RE = Regex("^[A-Za-z0-9_-]{1,64}$")
    private val SECRET_RE = Regex("^[A-Za-z0-9_-]{1,128}$")
    private val URL_RE = Regex("""https?://[^\s<>"']+""", RegexOption.IGNORE_CASE)
    private val IPV4_RE = Regex("""^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$""")

    /**
     * The page URL for a route. [serverOrigin] null = the bundled offline assets.
     * Room: `/index.html#<secret>`; desk: `?mode=desk[&board=<id>]&theme=taku`;
     * widget: the Taku home widget board (`?mode=desk&board=taku&widget=1&theme=taku`); dock: `?mode=dock`.
     */
    fun urlFor(route: Route, serverOrigin: String? = null): String {
        val base = serverOrigin ?: ASSET_ORIGIN
        val path = if (serverOrigin == null) "/index.html" else "/"
        val query = when (route.mode) {
            Mode.ROOM -> ""
            Mode.DESK -> "mode=desk" + (route.board?.takeIf { ID_RE.matches(it) }?.let { "&board=$it" } ?: "") + "&theme=taku"
            Mode.WIDGET -> "mode=desk&board=taku&widget=1&theme=taku"
            Mode.DOCK -> "mode=dock"
        }
        val fragment = if (route.mode == Mode.ROOM || route.mode == Mode.DOCK) {
            route.secret?.takeIf { SECRET_RE.matches(it) }?.let { "#$it" } ?: ""
        } else ""
        return base + path + (if (query.isEmpty()) "" else "?$query") + fragment
    }

    /** Parses a `ripple://` link. Null = not a Ripple link or malformed (reject, never guess). */
    fun parseDeepLink(raw: String?): Launch? {
        val uri = try { URI((raw ?: return null).trim()) } catch (e: Exception) { return null }
        if (!"ripple".equals(uri.scheme, ignoreCase = true)) return null
        val host = (uri.host ?: uri.authority)?.lowercase(Locale.ROOT) ?: return null
        val secret = uri.rawFragment
        if (secret != null && !SECRET_RE.matches(secret)) return null
        return when (host) {
            "room" -> Launch.Open(Route(Mode.ROOM, secret = secret))
            "dock" -> Launch.Open(Route(Mode.DOCK, secret = secret))
            "widget" -> Launch.Open(Route(Mode.WIDGET))
            "desk" -> {
                val board = uri.rawPath?.trim('/')?.takeIf { it.isNotEmpty() }
                if (board != null && !ID_RE.matches(board)) null else Launch.Open(Route(Mode.DESK, board = board))
            }
            "connect" -> {
                val u = queryParam(uri.rawQuery, "url") ?: return Launch.Connect(null)
                validateServerUrl(u)?.let { Launch.Connect(it) }
            }
            else -> null
        }
    }

    /**
     * Custom Ripple server: https:// anywhere; http:// only for loopback, RFC1918 LAN, Tailscale (100.64/10, *.ts.net) and *.local.
     * Everything else (javascript:, file:, data:, content:, ftp:, ...) is rejected. Returns the normalised origin.
     */
    fun validateServerUrl(raw: String?): String? {
        val origin = originOf(raw, strict = true) ?: return null
        val uri = URI(origin)
        val host = uri.host?.lowercase(Locale.ROOT) ?: return null
        if (host == ASSET_HOST) return null
        if (uri.scheme == "http" && !isPrivateHost(host)) return null
        return origin
    }

    /** `scheme://host[:port]` (default ports dropped, lower-cased) for http(s) URLs; null otherwise. */
    fun originOf(raw: String?, strict: Boolean = false): String? {
        val s = raw?.trim() ?: return null
        if (s.isEmpty() || s.length > 2048) return null
        if (strict && s.any { it.isISOControl() || it.isWhitespace() }) return null
        val uri = try { URI(s) } catch (e: Exception) { return null }
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return null
        if (scheme != "https" && scheme != "http") return null
        if (uri.rawUserInfo != null) return null
        val host = uri.host?.lowercase(Locale.ROOT)?.takeIf { it.isNotEmpty() } ?: return null
        val defaultPort = if (scheme == "https") 443 else 80
        val port = uri.port
        return "$scheme://$host" + if (port == -1 || port == defaultPort) "" else ":$port"
    }

    fun isTrustedOrigin(origin: String?, serverOrigin: String?): Boolean {
        val o = originOf(origin) ?: return false
        return o == ASSET_ORIGIN || (serverOrigin != null && o == originOf(serverOrigin))
    }

    fun isPrivateHost(host: String): Boolean {
        val h = host.lowercase(Locale.ROOT)
        if (h == "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".ts.net")) return true
        if (h == "[::1]" || h.startsWith("[fd7a:115c:a1e0:")) return true
        val m = IPV4_RE.matchEntire(h) ?: return false
        val o = m.groupValues.drop(1).map { it.toInt() }
        if (o.any { it > 255 }) return false
        return o[0] == 127 || o[0] == 10 ||
            (o[0] == 172 && o[1] in 16..31) ||
            (o[0] == 192 && o[1] == 168) ||
            (o[0] == 100 && o[1] in 64..127)
    }

    /** http(s) URL with a host and no credentials; null otherwise (never share javascript:/file:/content: ...). */
    fun validateShareUrl(raw: String?): String? {
        val s = raw?.trim() ?: return null
        if (originOf(s, strict = true) == null) return null
        return s
    }

    /** ACTION_SEND text/plain: the first http(s) URL in the text becomes `url`; the whole (capped) text is kept. */
    fun parseShare(text: String?, subject: String?): SharedContent? {
        val t = text?.trim().orEmpty()
        if (t.isEmpty()) return null
        val clipped = t.take(MAX_SHARE_CHARS)
        val candidate = URL_RE.find(clipped)?.value?.trimEnd('.', ',', ')', ';', '!', '?')
        val title = subject?.trim()?.take(200)?.takeIf { it.isNotEmpty() }
        return SharedContent(clipped, validateShareUrl(candidate), title)
    }

    /** JS run in the page: hands the share to `window.__rippleIncomingShare`, or queues it until the web bridge installs it. */
    fun shareScript(c: SharedContent): String {
        val o = JSONObject()
        o.put("text", c.text)
        o.put("url", c.url ?: JSONObject.NULL)
        o.put("title", c.title ?: JSONObject.NULL)
        return "(function(p){var f=window.__rippleIncomingShare;" +
            "if(typeof f==='function'){f(p)}else{(window.__rippleShareQueue=window.__rippleShareQueue||[]).push(p)}})(${o});"
    }

    /** CSS custom properties for edge-to-edge insets, in CSS px. */
    fun insetsScript(top: Float, bottom: Float, left: Float, right: Float, imeBottom: Float): String {
        fun px(v: Float) = String.format(Locale.ROOT, "%.1fpx", if (v.isFinite() && v > 0f) v else 0f)
        return "(function(s){" +
            "s.setProperty('--ripple-safe-top','${px(top)}');" +
            "s.setProperty('--ripple-safe-bottom','${px(bottom)}');" +
            "s.setProperty('--ripple-safe-left','${px(left)}');" +
            "s.setProperty('--ripple-safe-right','${px(right)}');" +
            "s.setProperty('--ripple-ime-bottom','${px(imeBottom)}');" +
            "})(document.documentElement.style);"
    }

    /** Maps a request path (the part after the `/` mount) to `assets/www/<file>`; null for traversal attempts. */
    fun safeAssetPath(path: String?): String? {
        var p = (path ?: "").trimStart('/')
        if (p.isEmpty() || p.endsWith("/")) p += "index.html"
        if (p.contains('\\') || p.contains('\u0000')) return null
        if (p.split('/').any { it.isEmpty() || it == "." || it == ".." }) return null
        return p
    }

    fun mimeFor(path: String): String {
        val ext = path.substringAfterLast('.', "").lowercase(Locale.ROOT)
        return when (ext) {
            "html", "htm" -> "text/html"
            "js", "mjs" -> "text/javascript"
            "css" -> "text/css"
            "wasm" -> "application/wasm"
            "json", "map", "webmanifest" -> "application/json"
            "svg" -> "image/svg+xml"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "gif" -> "image/gif"
            "ico" -> "image/x-icon"
            "woff2" -> "font/woff2"
            "woff" -> "font/woff"
            "ttf" -> "font/ttf"
            "txt" -> "text/plain"
            "mp3" -> "audio/mpeg"
            "ogg" -> "audio/ogg"
            "wav" -> "audio/wav"
            "mp4" -> "video/mp4"
            "webm" -> "video/webm"
            else -> "application/octet-stream"
        }
    }

    fun isTextMime(mime: String): Boolean =
        mime.startsWith("text/") || mime == "application/json" || mime == "image/svg+xml"

    private fun queryParam(rawQuery: String?, name: String): String? {
        if (rawQuery.isNullOrEmpty()) return null
        for (pair in rawQuery.split('&')) {
            val i = pair.indexOf('=')
            val k = if (i < 0) pair else pair.substring(0, i)
            if (k == name) {
                val v = if (i < 0) "" else pair.substring(i + 1)
                return try { URLDecoder.decode(v, "UTF-8") } catch (e: Exception) { null }
            }
        }
        return null
    }
}
