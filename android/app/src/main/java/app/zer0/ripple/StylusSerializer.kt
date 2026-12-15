package app.zer0.ripple

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import org.json.JSONObject

/** Stylus samples -> JSON for `window.__rippleStylus` (kinds follow Ripple's S-Pen contract). Pure Kotlin. */
object StylusSerializer {
    enum class Kind(val wire: String) { HOVER("hover"), DOWN("down"), MOVE("move"), UP("up"), ERASE("erase") }

    data class Sample(
        val kind: Kind,
        val x: Double,
        val y: Double,
        val pressure: Double,
        val tiltX: Double,
        val tiltY: Double,
        val buttonPrimary: Boolean,
        val pointerId: Int,
        val timestampMs: Long,
    )

    fun toJson(s: Sample): String {
        val o = JSONObject()
        o.put("kind", s.kind.wire)
        o.put("x", finite(s.x))
        o.put("y", finite(s.y))
        o.put("pressure", finite(s.pressure).coerceIn(0.0, 1.0))
        o.put("tiltX", finite(s.tiltX))
        o.put("tiltY", finite(s.tiltY))
        o.put("buttonPrimary", s.buttonPrimary)
        o.put("pointerId", s.pointerId)
        o.put("timestampMs", s.timestampMs)
        return o.toString()
    }

    /** One evaluateJavascript call per MotionEvent batch; a no-op in the page when the bridge has not installed the hook. */
    fun dispatchScript(samples: List<Sample>): String =
        "(function(a){var f=window.__rippleStylus;if(typeof f!=='function')return;for(var i=0;i<a.length;i++)f(a[i])})" +
            "([${samples.joinToString(",") { toJson(it) }}]);"

    /**
     * Android reports tilt (0 = perpendicular) and orientation (0 = pen top toward screen top, clockwise) in radians;
     * the web contract wants tiltX/tiltY in degrees (positive X = top leans right, positive Y = top leans toward the user).
     */
    fun tiltDegrees(tiltRad: Double, orientationRad: Double): Pair<Double, Double> {
        if (!tiltRad.isFinite() || !orientationRad.isFinite()) return 0.0 to 0.0
        val st = sin(tiltRad)
        val x = Math.toDegrees(atan2(st * sin(orientationRad), cos(tiltRad)))
        val y = Math.toDegrees(atan2(-st * cos(orientationRad), cos(tiltRad)))
        return x to y
    }

    private fun finite(d: Double) = if (d.isFinite()) d else 0.0
}
