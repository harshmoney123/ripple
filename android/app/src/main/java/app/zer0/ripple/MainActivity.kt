package app.zer0.ripple

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.DialogInterface
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.util.UUID
import org.json.JSONObject

class MainActivity : AppCompatActivity(), BridgeHost {

    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private val prefs by lazy { getSharedPreferences("ripple", Context.MODE_PRIVATE) }

    private var route = RippleRouter.Route(RippleRouter.Mode.ROOM)
    private var pageLoaded = false
    private var pendingShare: RippleRouter.SharedContent? = null
    private var pendingPermission: PermissionRequest? = null
    private var insetsScript = ""
    private val sessionNonce: String = UUID.randomUUID().toString()
    private var bridgeScriptHandler: ScriptHandler? = null

    /** Origin of the top-level page; written on the UI thread, read by the bridge's background thread. */
    @Volatile private var currentOrigin: String? = null

    private val permissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { settlePermission() }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(RippleRouter.ASSET_HOST)
            .addPathHandler("/", WwwPathHandler(this))
            .build()

        root = FrameLayout(this).apply { setBackgroundColor(BACKGROUND) }
        setContentView(root)
        attachWebView()

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            // Keep top/bottom system bars, camera cutout, and IME clear of the web canvas on Android 15+ edge-to-edge.
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            val d = resources.displayMetrics.density
            insetsScript = RippleRouter.insetsScript(bars.top / d, bars.bottom / d, bars.left / d, bars.right / d, ime.bottom / d)
            pushInsets()
            insets
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        handleIntent(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIntent(intent)
    }

    override fun onDestroy() {
        root.removeAllViews()
        webView.destroy()
        super.onDestroy()
    }

    // ---- WebView -------------------------------------------------------------------------------------------

    @SuppressLint("SetJavaScriptEnabled")
    private fun attachWebView() {
        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
            setBackgroundColor(BACKGROUND)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false // realtime voice starts without a second tap
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.setSupportMultipleWindows(false)
            webViewClient = RippleClient()
            webChromeClient = RippleChrome()
            addJavascriptInterface(TakuBridge(this@MainActivity, this@MainActivity), "__rippleNative")
        }
        installBridgeWrapper()
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        root.addView(webView)
    }

    /** Exposes a frozen top-frame-only `window.__rippleAndroid` wrapper closed over [sessionNonce] on trusted origins. */
    private fun installBridgeWrapper() {
        bridgeScriptHandler?.remove()
        bridgeScriptHandler = null
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return
        val origins = buildSet {
            add(RippleRouter.ASSET_ORIGIN)
            serverOrigin()?.let { add(it) }
        }
        bridgeScriptHandler = WebViewCompat.addDocumentStartJavaScript(webView, bridgeBootstrapScript(), origins)
    }

    private fun bridgeBootstrapScript(): String {
        val quoted = JSONObject.quote(sessionNonce)
        return "(function(n){" +
            "if(window!==window.top)return;" +
            "var r=window.__rippleNative;" +
            "if(!r||window.__rippleAndroid)return;" +
            "var a=Object.freeze({" +
            "isTakuAvailable:function(){return r.isTakuAvailable(n);}," +
            "callFeed:function(m,p){return r.callFeed(n,m,p);}," +
            "callWorkspace:function(m,p){return r.callWorkspace(n,m,p);}," +
            "shareRoomLink:function(u,t){return r.shareRoomLink(n,u,t);}," +
            "setServerUrl:function(u){return r.setServerUrl(n,u);}," +
            "getServerUrl:function(){return r.getServerUrl(n);}," +
            "openMode:function(m){return r.openMode(n,m);}," +
            "openSettings:function(){return r.openSettings(n);}," +
            "getHostInfo:function(){return r.getHostInfo(n);}" +
            "});" +
            "Object.defineProperty(window,'__rippleAndroid',{value:a,configurable:false,writable:false});" +
            "if(typeof window.__rippleStylus!=='function'){" +
            "window.__rippleStylus=function(s){if(s&&typeof s.kind==='string')window.dispatchEvent(new CustomEvent('ripple:android-stylus',{detail:s}));};" +
            "}" +
            "if(typeof window.__rippleIncomingShare!=='function'){" +
            "window.__rippleIncomingShare=function(p){if(p&&typeof p.text==='string')window.dispatchEvent(new CustomEvent('ripple:android-share',{detail:p}));};" +
            "}" +
            "})($quoted);"
    }

    private inner class RippleClient : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? =
            request?.url?.let { assetLoader.shouldInterceptRequest(it) }

        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
            if (request == null) return true
            if (!request.isForMainFrame) return false
            return routeNavigation(request.url)
        }

        override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
            pageLoaded = false
            currentOrigin = RippleRouter.originOf(url)
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT) && isTrustedCaller()) {
                webView.evaluateJavascript(bridgeBootstrapScript(), null)
            }
        }

        override fun onPageFinished(view: WebView?, url: String?) {
            pageLoaded = true
            currentOrigin = RippleRouter.originOf(url)
            pushInsets()
            flushShare()
        }

        override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
            // WebGL / WASM memory pressure can kill the renderer; rebuild the view instead of crashing the app.
            root.removeAllViews()
            webView.destroy()
            attachWebView()
            Toast.makeText(this@MainActivity, R.string.renderer_restarted, Toast.LENGTH_SHORT).show()
            loadRoute()
            return true
        }
    }

    private inner class RippleChrome : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest) {
            val origin = RippleRouter.originOf(request.origin.toString())
            if (!RippleRouter.isTrustedOrigin(origin, serverOrigin())) {
                request.deny()
                return
            }
            pendingPermission?.deny()
            pendingPermission = request
            val needed = androidPermissionsFor(request).filter {
                ContextCompat.checkSelfPermission(this@MainActivity, it) != PackageManager.PERMISSION_GRANTED
            }
            if (needed.isEmpty()) settlePermission() else permissionLauncher.launch(needed.toTypedArray())
        }

        override fun onPermissionRequestCanceled(request: PermissionRequest) {
            if (pendingPermission === request) pendingPermission = null
        }
    }

    private fun androidPermissionsFor(request: PermissionRequest): List<String> = request.resources.mapNotNull {
        when (it) {
            PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
            PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
            else -> null
        }
    }

    /** Grants exactly the audio/video resources whose Android runtime permission is now held. */
    private fun settlePermission() {
        val req = pendingPermission ?: return
        pendingPermission = null
        val granted = req.resources.filter {
            val perm = when (it) {
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                else -> return@filter false
            }
            ContextCompat.checkSelfPermission(this, perm) == PackageManager.PERMISSION_GRANTED
        }
        if (granted.isEmpty()) req.deny() else req.grant(granted.toTypedArray())
    }

    /** Blocks everything except the trusted origins; external http(s) links go to the browser, `ripple://` is handled in-app. */
    private fun routeNavigation(uri: Uri): Boolean {
        val s = uri.toString()
        if (s.startsWith("ripple:", ignoreCase = true)) {
            dispatchLaunch(RippleRouter.parseDeepLink(s))
            return true
        }
        if (RippleRouter.isTrustedOrigin(s, serverOrigin())) return false
        if (RippleRouter.originOf(s) != null) {
            try { startActivity(Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)) } catch (_: Exception) { /* no browser */ }
        }
        return true
    }

    // ---- routing -------------------------------------------------------------------------------------------

    private fun serverOrigin(): String? = RippleRouter.validateServerUrl(prefs.getString(KEY_SERVER, null))

    private fun loadRoute() {
        pageLoaded = false
        webView.loadUrl(RippleRouter.urlFor(route, serverOrigin()))
    }

    private fun handleIntent(intent: Intent) {
        when (intent.action) {
            Intent.ACTION_SEND -> {
                val shared = RippleRouter.parseShare(
                    intent.getStringExtra(Intent.EXTRA_TEXT),
                    intent.getStringExtra(Intent.EXTRA_SUBJECT),
                )
                if (shared != null) {
                    pendingShare = shared
                    if (webView.url == null) loadRoute() else flushShare()
                } else if (webView.url == null) loadRoute()
            }
            Intent.ACTION_VIEW -> {
                val data = intent.dataString
                val launch = RippleRouter.parseDeepLink(data)
                if (launch == null) Toast.makeText(this, R.string.link_invalid, Toast.LENGTH_SHORT).show()
                if (launch != null) dispatchLaunch(launch) else if (webView.url == null) loadRoute()
            }
            else -> if (webView.url == null) loadRoute()
        }
    }

    private fun dispatchLaunch(launch: RippleRouter.Launch?) {
        when (launch) {
            null -> Toast.makeText(this, R.string.link_invalid, Toast.LENGTH_SHORT).show()
            is RippleRouter.Launch.Open -> {
                route = launch.route
                loadRoute()
            }
            is RippleRouter.Launch.Connect ->
                if (launch.serverUrl == null) showSettings() else confirmConnect(launch.serverUrl)
        }
    }

    private fun flushShare() {
        val shared = pendingShare ?: return
        if (!pageLoaded) return
        pendingShare = null
        webView.evaluateJavascript(RippleRouter.shareScript(shared), null)
    }

    private fun pushInsets() {
        if (insetsScript.isNotEmpty() && webView.url != null) webView.evaluateJavascript(insetsScript, null)
    }

    // ---- dialogs -------------------------------------------------------------------------------------------

    private fun confirmConnect(origin: String) {
        AlertDialog.Builder(this)
            .setTitle(R.string.connect_title)
            .setMessage(origin)
            .setPositiveButton(R.string.connect_confirm) { _, _ -> applyServerUrl(origin) }
            .setNegativeButton(R.string.settings_cancel, null)
            .show()
    }

    private fun showSettings() {
        val input = EditText(this).apply {
            setHint(R.string.settings_hint)
            setSingleLine()
            setText(prefs.getString(KEY_SERVER, ""))
        }
        val pad = (20 * resources.displayMetrics.density).toInt()
        val frame = FrameLayout(this).apply { setPadding(pad, pad / 2, pad, 0); addView(input) }
        AlertDialog.Builder(this)
            .setTitle(R.string.settings_title)
            .setView(frame)
            .setPositiveButton(R.string.settings_save, null)
            .setNeutralButton(R.string.settings_reset) { _, _ -> applyServerUrl("") }
            .setNegativeButton(R.string.settings_cancel, null)
            .create()
            .also { dialog ->
                dialog.setOnShowListener {
                    dialog.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener {
                        val raw = input.text.toString().trim()
                        val origin = if (raw.isEmpty()) "" else RippleRouter.validateServerUrl(raw)
                        if (origin == null) {
                            Toast.makeText(this, R.string.settings_invalid, Toast.LENGTH_SHORT).show()
                        } else {
                            applyServerUrl(origin)
                            dialog.dismiss()
                        }
                    }
                }
            }
            .show()
    }

    // ---- BridgeHost ----------------------------------------------------------------------------------------

    override fun isTrustedCaller(): Boolean = RippleRouter.isTrustedOrigin(currentOrigin, serverOrigin())

    override fun bridgeNonce(): String = sessionNonce

    override fun serverUrl(): String = prefs.getString(KEY_SERVER, "").orEmpty()

    override fun applyServerUrl(origin: String) {
        runOnUiThread {
            prefs.edit().putString(KEY_SERVER, origin).apply()
            installBridgeWrapper()
            loadRoute()
        }
    }

    override fun openMode(mode: RippleRouter.Mode) {
        runOnUiThread {
            route = RippleRouter.Route(mode)
            loadRoute()
        }
    }

    override fun openSettings() {
        runOnUiThread { showSettings() }
    }

    override fun startShare(chooser: Intent) {
        runOnUiThread { startActivity(chooser) }
    }

    // ---- stylus --------------------------------------------------------------------------------------------

    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        forwardStylus(ev)
        return super.dispatchTouchEvent(ev)
    }

    override fun dispatchGenericMotionEvent(ev: MotionEvent): Boolean {
        forwardStylus(ev)
        return super.dispatchGenericMotionEvent(ev)
    }

    /** Observes (never consumes) stylus/eraser events and mirrors them to `window.__rippleStylus` as CSS-px samples. */
    private fun forwardStylus(ev: MotionEvent) {
        if (!pageLoaded || !isTrustedCaller()) return
        val masked = ev.actionMasked
        val samples = ArrayList<StylusSerializer.Sample>()
        val density = resources.displayMetrics.density
        for (i in 0 until ev.pointerCount) {
            val tool = ev.getToolType(i)
            val eraser = tool == MotionEvent.TOOL_TYPE_ERASER
            if (tool != MotionEvent.TOOL_TYPE_STYLUS && !eraser) continue
            val acting = i == ev.actionIndex
            val base = when (masked) {
                MotionEvent.ACTION_HOVER_ENTER, MotionEvent.ACTION_HOVER_MOVE -> StylusSerializer.Kind.HOVER
                MotionEvent.ACTION_DOWN -> StylusSerializer.Kind.DOWN
                MotionEvent.ACTION_POINTER_DOWN -> if (acting) StylusSerializer.Kind.DOWN else StylusSerializer.Kind.MOVE
                MotionEvent.ACTION_MOVE -> StylusSerializer.Kind.MOVE
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> StylusSerializer.Kind.UP
                MotionEvent.ACTION_POINTER_UP -> if (acting) StylusSerializer.Kind.UP else StylusSerializer.Kind.MOVE
                else -> continue
            }
            val kind = if (eraser && (base == StylusSerializer.Kind.DOWN || base == StylusSerializer.Kind.MOVE)) StylusSerializer.Kind.ERASE else base
            val id = ev.getPointerId(i)
            val button = (ev.buttonState and MotionEvent.BUTTON_STYLUS_PRIMARY) != 0
            if (masked == MotionEvent.ACTION_MOVE) {
                for (h in 0 until ev.historySize) {
                    samples.add(
                        sample(
                            kind, ev.getHistoricalX(i, h), ev.getHistoricalY(i, h), ev.getHistoricalPressure(i, h),
                            ev.getHistoricalAxisValue(MotionEvent.AXIS_TILT, i, h), ev.getHistoricalAxisValue(MotionEvent.AXIS_ORIENTATION, i, h),
                            button, id, ev.getHistoricalEventTime(h), density,
                        ),
                    )
                }
            }
            samples.add(
                sample(
                    kind, ev.getX(i), ev.getY(i), ev.getPressure(i),
                    ev.getAxisValue(MotionEvent.AXIS_TILT, i), ev.getAxisValue(MotionEvent.AXIS_ORIENTATION, i),
                    button, id, ev.eventTime, density,
                ),
            )
        }
        if (samples.isNotEmpty()) webView.evaluateJavascript(StylusSerializer.dispatchScript(samples), null)
    }

    private fun sample(
        kind: StylusSerializer.Kind, x: Float, y: Float, pressure: Float, tilt: Float, orientation: Float,
        button: Boolean, id: Int, time: Long, density: Float,
    ): StylusSerializer.Sample {
        val (tx, ty) = StylusSerializer.tiltDegrees(tilt.toDouble(), orientation.toDouble())
        return StylusSerializer.Sample(kind, (x / density).toDouble(), (y / density).toDouble(), pressure.toDouble(), tx, ty, button, id, time)
    }

    private companion object {
        const val KEY_SERVER = "server_url"
        val BACKGROUND: Int = Color.parseColor("#0B0D12")
    }
}
