package com.shreyas.almari;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.util.Log;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;

/** App icons as saved pictures, so an app that was put away still has one. Used by the page and the widget. */
final class Icons {
    private Icons() {}

    private static File file(Context c, String p) {
        File dir = new File(c.getFilesDir(), "icons");
        dir.mkdirs();
        return new File(dir, p + ".png");
    }

    private static byte[] png(Drawable d) {
        int n = 144;
        Bitmap b = Bitmap.createBitmap(n, n, Bitmap.Config.ARGB_8888);
        Canvas c = new Canvas(b);
        d.setBounds(0, 0, n, n);
        d.draw(c);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, out);
        b.recycle();
        return out.toByteArray();
    }

    /** Written beside the real one first, so nobody reads half a picture. */
    private static void write(File f, byte[] b) throws java.io.IOException {
        File part = File.createTempFile("icon", null, f.getParentFile());
        try (FileOutputStream o = new FileOutputStream(part)) { o.write(b); }
        if (!part.renameTo(f)) part.delete();
    }

    /** Saves the icon before an app goes, so it can still be shown in grey. */
    static void keep(Context c, String p) {
        try {
            write(file(c, p), png(c.getPackageManager().getApplicationIcon(p)));
        } catch (Exception e) {
            Log.w("App Vault", "icon " + p, e);
        }
    }

    /** The icon as a PNG, or null when there's none. */
    static InputStream open(Context c, String p) {
        if (!p.matches("[A-Za-z0-9_.]+")) return null;
        PackageManager pm = c.getPackageManager();
        try {
            File f = file(c, p);
            long updated = -1;
            try { updated = pm.getPackageInfo(p, 0).lastUpdateTime; } catch (PackageManager.NameNotFoundException gone) { /* put away */ }
            if (updated >= 0) {
                // drawn once per app version, then read from the saved copy
                if (!f.exists() || f.lastModified() < updated) {
                    byte[] b = png(pm.getApplicationIcon(p));
                    write(f, b);
                    return new ByteArrayInputStream(b);
                }
                return new FileInputStream(f);
            }
            if (f.exists()) return new FileInputStream(f);
            // put away somewhere else (Settings or the Play Store): ask Android for what it kept
            ApplicationInfo a = pm.getApplicationInfo(p, PackageManager.ApplicationInfoFlags.of(PackageManager.MATCH_ARCHIVED_PACKAGES));
            return new ByteArrayInputStream(png(pm.getApplicationIcon(a)));
        } catch (Exception e) {
            return null;
        }
    }
}
