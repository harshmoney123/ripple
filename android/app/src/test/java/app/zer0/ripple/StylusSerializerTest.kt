package app.zer0.ripple

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StylusSerializerTest {

    private fun sample(kind: StylusSerializer.Kind = StylusSerializer.Kind.DOWN, pressure: Double = 0.5, x: Double = 10.5, y: Double = 20.0) =
        StylusSerializer.Sample(kind, x, y, pressure, 12.0, -8.0, true, 3, 123456789012L)

    @Test fun serializesTheContractFields() {
        val o = JSONObject(StylusSerializer.toJson(sample()))
        assertEquals("down", o.getString("kind"))
        assertEquals(10.5, o.getDouble("x"), 0.0)
        assertEquals(20.0, o.getDouble("y"), 0.0)
        assertEquals(0.5, o.getDouble("pressure"), 0.0)
        assertEquals(12.0, o.getDouble("tiltX"), 0.0)
        assertEquals(-8.0, o.getDouble("tiltY"), 0.0)
        assertTrue(o.getBoolean("buttonPrimary"))
        assertEquals(3, o.getInt("pointerId"))
        assertEquals(123456789012L, o.getLong("timestampMs"))
    }

    @Test fun everyKindHasItsWireName() {
        val wire = StylusSerializer.Kind.entries.map { JSONObject(StylusSerializer.toJson(sample(it))).getString("kind") }
        assertEquals(listOf("hover", "down", "move", "up", "erase"), wire)
    }

    @Test fun nonFiniteAndOutOfRangeValuesAreSanitised() {
        val o = JSONObject(StylusSerializer.toJson(sample(pressure = 7.0, x = Double.NaN, y = Double.POSITIVE_INFINITY)))
        assertEquals(1.0, o.getDouble("pressure"), 0.0)
        assertEquals(0.0, o.getDouble("x"), 0.0)
        assertEquals(0.0, o.getDouble("y"), 0.0)
        assertEquals(0.0, JSONObject(StylusSerializer.toJson(sample(pressure = -1.0))).getDouble("pressure"), 0.0)
    }

    @Test fun dispatchScriptCarriesAValidJsonArray() {
        val script = StylusSerializer.dispatchScript(listOf(sample(StylusSerializer.Kind.HOVER), sample(StylusSerializer.Kind.ERASE)))
        assertTrue(script.contains("window.__rippleStylus"))
        assertTrue(script.contains("typeof f!=='function'"))
        val arr = JSONArray(script.substringAfter("})(").removeSuffix(");"))
        assertEquals(2, arr.length())
        assertEquals("hover", arr.getJSONObject(0).getString("kind"))
        assertEquals("erase", arr.getJSONObject(1).getString("kind"))
        assertFalse(script.contains("\n"))
    }

    @Test fun tiltConversion() {
        val (x0, y0) = StylusSerializer.tiltDegrees(0.0, 1.0)
        assertEquals(0.0, x0, 1e-9); assertEquals(0.0, y0, 1e-9)
        // leaning right (orientation = +90deg), 45deg off perpendicular
        val (x1, y1) = StylusSerializer.tiltDegrees(Math.PI / 4, Math.PI / 2)
        assertEquals(45.0, x1, 1e-6); assertEquals(0.0, y1, 1e-6)
        // pen top toward screen top (orientation 0) = top leans away from the user = negative tiltY
        val (x2, y2) = StylusSerializer.tiltDegrees(Math.PI / 4, 0.0)
        assertEquals(0.0, x2, 1e-6); assertEquals(-45.0, y2, 1e-6)
        assertEquals(0.0 to 0.0, StylusSerializer.tiltDegrees(Double.NaN, 0.0))
    }
}
