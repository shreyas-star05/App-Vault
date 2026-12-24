package com.shreyas.almari;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorMatrix;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * The big folders on the home screen. The app hands over its folders (names, order, apps) whenever they change;
 * this draws them. An app icon opens the app, the rest of a folder opens that folder in App Vault.
 */
public class FoldersWidget extends AppWidgetProvider {
    private static final String TAG = "App Vault";
    private static final int[] CELL = {R.id.c1, R.id.c2, R.id.c3, R.id.c4, R.id.c5, R.id.c6};
    private static final int[] PIC = {R.id.i1, R.id.i2, R.id.i3, R.id.i4, R.id.i5, R.id.i6};
    private static final int ICON = 108;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, FoldersWidget.class));
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) { later(c); }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { later(c); }

    @Override
    public void onReceive(Context c, Intent i) {
        if (Intent.ACTION_PACKAGE_FULLY_REMOVED.equals(i.getAction())) later(c); else super.onReceive(c, i);
    }

    /** Dozens of icons are read from storage, so it's done off the main thread. */
    private void later(final Context c) {
        final PendingResult r = goAsync();
        new Thread(new Runnable() {
            @Override public void run() {
                try { draw(c.getApplicationContext()); } finally { if (r != null) r.finish(); }
            }
        }).start();
    }

    /** Draws every copy of the widget again. Call it off the main thread. */
    static synchronized void draw(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : ids(c)) {
            try {
                m.updateAppWidget(id, views(c, m.getAppWidgetOptions(id)));
            } catch (RuntimeException e) {
                Log.w(TAG, "widget", e);
            }
        }
    }

    private static final class App {
        String p, name;
        boolean away;
    }

    /** The apps of a folder that are still on the phone or put away. An app that was uninstalled since is left out. */
    private static List<App> apps(Context c, JSONObject f) throws JSONException {
        List<App> out = new ArrayList<App>();
        JSONArray a = f.getJSONArray("apps");
        PackageManager pm = c.getPackageManager();
        for (int i = 0; i < a.length(); i++) {
            App x = new App();
            x.p = a.getJSONObject(i).getString("p");
            x.name = a.getJSONObject(i).getString("n");
            try {
                pm.getApplicationInfo(x.p, 0);
            } catch (PackageManager.NameNotFoundException e) {
                try {
                    if (pm.getPackageInfo(x.p, PackageManager.PackageInfoFlags.of(PackageManager.MATCH_ARCHIVED_PACKAGES)) == null) continue;
                    x.away = true;
                } catch (PackageManager.NameNotFoundException gone) {
                    continue;
                }
            }
            out.add(x);
        }
        return out;
    }

    private static RemoteViews views(Context c, Bundle size) {
        String pkg = c.getPackageName();
        RemoteViews all = new RemoteViews(pkg, R.layout.widget);
        all.removeAllViews(R.id.rows);
        int shown = 0;
        try {
            JSONArray folders = new JSONArray(prefs(c).getString("folders", "[]"));
            // held upright, a widget is its smallest width by its largest height
            int w = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 330), h = size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 400);
            if (w <= 0) w = 330;
            if (h <= 0) h = 400;
            int across = w < 230 ? 1 : w < 560 ? 2 : 4, need = (folders.length() + across - 1) / across;
            int down = Math.max(1, Math.min(need, (h - 6) / 88));
            for (int y = 0; y < down; y++) {
                RemoteViews row = new RemoteViews(pkg, R.layout.widget_row);
                row.removeAllViews(R.id.row);
                for (int x = 0; x < across && y * across + x < folders.length(); x++) {
                    row.addView(R.id.row, folder(c, folders.getJSONObject(y * across + x)));
                    shown++;
                }
                all.addView(R.id.rows, row);
            }
        } catch (JSONException e) {
            Log.w(TAG, "widget folders", e);
        }
        all.setViewVisibility(R.id.empty, shown == 0 ? View.VISIBLE : View.GONE);
        all.setOnClickPendingIntent(R.id.empty, page(c, new Intent(c, MainActivity.class).setData(Uri.parse("vault:open"))));
        return all;
    }

    private static RemoteViews folder(Context c, JSONObject f) throws JSONException {
        String id = f.getString("id"), name = f.getString("name");
        List<App> apps = apps(c, f);
        // the app sends the first twelve and the full count
        int total = f.getInt("n") - (f.getJSONArray("apps").length() - apps.size());
        boolean many = total > CELL.length;
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_folder);
        v.setTextViewText(R.id.name, name);
        PendingIntent open = page(c, new Intent(c, MainActivity.class).setAction(MainActivity.FOLDER).setData(Uri.fromParts("vault", "folder/" + id, null)).putExtra("folder", id));
        v.setOnClickPendingIntent(R.id.fold, open);
        v.setContentDescription(R.id.fold, "Open " + name + ", " + total + (total == 1 ? " app" : " apps"));
        for (int i = 0; i < CELL.length; i++) {
            boolean more = many && i == CELL.length - 1;
            if (more || i >= apps.size()) {
                v.setViewVisibility(PIC[i], View.INVISIBLE);
                if (more) {
                    v.setTextViewText(R.id.more, "+" + (total - CELL.length + 1));
                    v.setViewVisibility(R.id.more, View.VISIBLE);
                }
                continue;
            }
            App a = apps.get(i);
            v.setImageViewBitmap(PIC[i], picture(c, a));
            v.setViewVisibility(PIC[i], View.VISIBLE);
            v.setContentDescription(CELL[i], a.away ? a.name + ", put away" : a.name);
            Intent go = new Intent(c, OpenActivity.class).setData(Uri.fromParts("vault", "app/" + a.p, null)).putExtra("app", a.p);
            v.setOnClickPendingIntent(CELL[i], page(c, go));
        }
        return v;
    }

    private static PendingIntent page(Context c, Intent i) {
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The app's icon at widget size, grey and faint when it's put away; its first letter if it has no icon. */
    private static Bitmap picture(Context c, App a) {
        Bitmap out = Bitmap.createBitmap(ICON, ICON, Bitmap.Config.ARGB_8888), in = null;
        Canvas k = new Canvas(out);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        try (InputStream s = Icons.open(c, a.p)) {
            if (s != null) in = BitmapFactory.decodeStream(s);
        } catch (java.io.IOException e) {
            Log.w(TAG, "widget icon " + a.p, e);
        }
        if (in != null) {
            if (a.away) {
                ColorMatrix grey = new ColorMatrix();
                grey.setSaturation(0);
                paint.setColorFilter(new ColorMatrixColorFilter(grey));
                paint.setAlpha(128);
            }
            k.drawBitmap(in, null, new Rect(0, 0, ICON, ICON), paint);
            in.recycle();
        } else {
            paint.setColor(0x33888888);
            k.drawRoundRect(0, 0, ICON, ICON, 30, 30, paint);
            paint.setColor(c.getColor(R.color.soft));
            paint.setTextSize(48);
            paint.setTextAlign(Paint.Align.CENTER);
            k.drawText(a.name.substring(0, a.name.offsetByCodePoints(0, 1)).toUpperCase(), ICON / 2f, ICON / 2f + 17, paint);
        }
        return out;
    }
}
