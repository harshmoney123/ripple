package app.zer0.ripple

import android.content.Context
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.IOException

/**
 * Serves `assets/www/<path>` at the ROOT of https://appassets.androidplatform.net/, so the Vite build
 * (default `base: "/"`: `/assets/index-xxx.js`, `*.wasm`, `app.html`) needs no config change and no relative-base rewrite.
 */
class WwwPathHandler(private val context: Context) : WebViewAssetLoader.PathHandler {
    override fun handle(path: String): WebResourceResponse? {
        val rel = RippleRouter.safeAssetPath(path) ?: return notFound()
        return try {
            val mime = RippleRouter.mimeFor(rel)
            val stream = context.assets.open("${RippleRouter.ASSET_DIR}/$rel")
            WebResourceResponse(mime, if (RippleRouter.isTextMime(mime)) "utf-8" else null, stream)
        } catch (e: IOException) {
            notFound()
        }
    }

    private fun notFound() = WebResourceResponse(
        "text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)),
    )
}
