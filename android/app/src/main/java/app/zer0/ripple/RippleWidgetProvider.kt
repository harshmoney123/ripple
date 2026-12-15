package app.zer0.ripple

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

/** Home-screen widget: two tap targets that deep-link into MainActivity (`ripple://room`, `ripple://desk/taku`). */
class RippleWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_ripple)
            views.setOnClickPendingIntent(R.id.widget_room, link(context, 1, "ripple://room"))
            views.setOnClickPendingIntent(R.id.widget_desk, link(context, 2, "ripple://desk/taku"))
            appWidgetManager.updateAppWidget(id, views)
        }
    }

    private fun link(context: Context, requestCode: Int, uri: String): PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity::class.java)
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
}
