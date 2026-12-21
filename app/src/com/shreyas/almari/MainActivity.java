package com.shreyas.almari;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AppOpsManager;
import android.app.PendingIntent;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Process;
import android.provider.Settings;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * App Vault: puts groups of apps away (Android's own "archive") and brings them back. The screen is a local
 * page in assets/www; this class does the phone side: what's installed, archiving and restoring one app
 * after another, icons, and the Play Store page of apps that aren't on the phone.
 */
public class MainActivity extends Activity {
    private static final String TAG = "App Vault";
    /** A reserved address that never leaves the app; every request to it is answered below. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String STATUS = "com.shreyas.almari.STATUS";
    private static final String BRING = "com.shreyas.almari.BRING";
    private static final String PLAY = "com.android.vending";
    /** How long a brought-back app may show "Waiting" with no download in sight before it's called off. */
    private static final long NO_DOWNLOAD_MS = 45_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private WebView web;
    private PackageManager pm;
    private PackageInstaller installer;
    /** Size of each app put away from here, so the dial can say how much space that freed. */
    private SharedPreferences sizes;
    private boolean pageReady;
    private String launchGroup;
    private int insetTop = 24, insetBottom = 16;

    /** Reading every app's name and use takes a moment, so it happens off the screen's thread. */
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    /** Size and "can it be put away" per app, worked out again only after the app is updated. */
    private final Map<String, long[]> facts = new ConcurrentHashMap<String, long[]>();

    // the running queue
    private static final int NONE = 0, AWAY = 1, BACK = 2;
    private int mode = NONE;
    private final ArrayDeque<String> queue = new ArrayDeque<String>();
    private String current;
    private int index, okCount, maybeCount, ticket;
    private long okBytes;
    private boolean dialogUp, dialogCovered, stopping, resumed;

    /** Apps being downloaded again: package -> when we last saw signs of it. */
    private final Map<String, Long> coming = new HashMap<String, Long>();

    // ------------------------------------------------------------------ life cycle

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        pm = getPackageManager();
        installer = pm.getPackageInstaller();
        sizes = getSharedPreferences("sizes", MODE_PRIVATE);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.setWebViewClient(new Pages());
        web.addJavascriptInterface(new Bridge(), "Host");
        web.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
            @Override
            public WindowInsets onApplyWindowInsets(View v, WindowInsets w) {
                Insets bars = w.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                int keyboard = w.getInsets(WindowInsets.Type.ime()).bottom;
                // the page is shortened by the keyboard, so the search list stays above it
                v.setPadding(0, 0, 0, 0);
                View parent = (View) v.getParent();
                if (parent != null) parent.setPadding(0, 0, 0, keyboard);
                float d = getResources().getDisplayMetrics().density;
                insetTop = Math.round(bars.top / d);
                insetBottom = keyboard > 0 ? 4 : Math.round(bars.bottom / d);
                sendInsets();
                return WindowInsets.CONSUMED;
            }
        });
        setContentView(web);
        getWindow().setNavigationBarContrastEnforced(false);
        registerReceiver(status, new IntentFilter(STATUS), Context.RECEIVER_NOT_EXPORTED);
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_PACKAGE_ADDED);
        f.addAction(Intent.ACTION_PACKAGE_REMOVED);
        f.addAction(Intent.ACTION_PACKAGE_REPLACED);
        f.addAction(Intent.ACTION_PACKAGE_CHANGED);
        f.addDataScheme("package");
        registerReceiver(packages, f, Context.RECEIVER_NOT_EXPORTED);
        if (saved == null) readLaunch(getIntent());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        readLaunch(i);
        sendLaunch();
    }

    private void readLaunch(Intent i) {
        if (i != null && BRING.equals(i.getAction())) launchGroup = i.getStringExtra("group");
    }

    private void sendLaunch() {
        if (!pageReady || launchGroup == null || mode != NONE) return;
        emit("t", "launch", "c", launchGroup);
        launchGroup = null;
    }

    @Override
    protected void onPause() {
        super.onPause();
        resumed = false;
        if (dialogUp) dialogCovered = true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        resumed = true;
        if (mode != NONE && dialogUp && dialogCovered) {
            // The system pop-up just closed.
            dialogUp = false;
            dialogCovered = false;
            final int t = ticket;
            if (mode == BACK) {
                // Restoring reports nothing on "yes"; the download shows up on its own.
                main.postDelayed(new Runnable() {
                    @Override public void run() { if (t == ticket) restoreAsked(); }
                }, 900);
            } else {
                // Archiving reports its result; this only catches a pop-up that closed silently.
                waitForArchive(t, 0);
            }
        } else if (mode == NONE) {
            emit("t", "state");
        }
        if (!coming.isEmpty()) watchDownloads();
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(status);
        unregisterReceiver(packages);
        main.removeCallbacksAndMessages(null);
        worker.shutdownNow();
        web.destroy();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? goBack() : false", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); }
        });
    }

    // ------------------------------------------------------------------ talking to the page

    private void emit(Object... kv) {
        final JSONObject o = new JSONObject();
        try {
            for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]);
        } catch (JSONException e) {
            return;
        }
        main.post(new Runnable() {
            @Override public void run() {
                if (pageReady && !isDestroyed()) web.evaluateJavascript("window.onHost(" + o + ")", null);
            }
        });
    }

    private void sendInsets() {
        emit("t", "insets", "top", insetTop, "bottom", insetBottom);
    }

    // ------------------------------------------------------------------ what's on the phone

    private boolean installed(String p) {
        try {
            pm.getApplicationInfo(p, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    private boolean archived(String p) {
        if (installed(p)) return false;
        try {
            PackageInfo i = pm.getPackageInfo(p, PackageManager.PackageInfoFlags.of(PackageManager.MATCH_ARCHIVED_PACKAGES));
            return i != null;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** The app's own files, which is what archiving removes. The data it keeps isn't counted. */
    private long codeSize(String p) {
        try {
            ApplicationInfo a = pm.getApplicationInfo(p, 0);
            long n = new File(a.sourceDir).length();
            if (a.splitSourceDirs != null) for (String s : a.splitSourceDirs) n += new File(s).length();
            return n;
        } catch (Exception e) {
            return 0;
        }
    }

    private boolean archivable(String p) {
        try {
            ApplicationInfo a = pm.getApplicationInfo(p, 0);
            if ((a.flags & ApplicationInfo.FLAG_SYSTEM) != 0) return false;
            return pm.isAppArchivable(p);
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        } catch (RuntimeException e) {
            Log.w(TAG, "archivable? " + p, e);
            return true; // unsure: let Android decide when asked
        }
    }

    /** {last update, size, 1 if it can be put away}, or null when the app isn't on the phone. */
    private long[] facts(String p) {
        try {
            long updated = pm.getPackageInfo(p, 0).lastUpdateTime;
            long[] f = facts.get(p);
            if (f == null || f[0] != updated) {
                f = new long[]{updated, codeSize(p), archivable(p) ? 1 : 0};
                facts.put(p, f);
            }
            return f;
        } catch (PackageManager.NameNotFoundException e) {
            return null;
        }
    }

    private boolean seesUsage() {
        int m = getSystemService(AppOpsManager.class).unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), getPackageName());
        return m == AppOpsManager.MODE_ALLOWED;
    }

    private static final Set<String> STORES = new HashSet<String>(java.util.Arrays.asList(
            PLAY, "com.sec.android.app.samsungapps", "com.amazon.venezia", "org.fdroid.fdroid", "com.sec.android.easyMover"));

    /** Installed from a file, not from an app store. */
    private boolean fromFile(ApplicationInfo a) {
        if ((a.flags & (ApplicationInfo.FLAG_SYSTEM | ApplicationInfo.FLAG_UPDATED_SYSTEM_APP)) != 0) return false;
        try {
            String by = pm.getInstallSourceInfo(a.packageName).getInstallingPackageName();
            return by == null || !STORES.contains(by);
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    /** Every app with an icon in the app drawer: name, kind, and how often it was opened in the last 7 days. */
    private void readApps() {
        boolean usage = seesUsage();
        Map<String, Integer> opens = new HashMap<String, Integer>();
        Map<String, UsageStats> stats = Collections.<String, UsageStats>emptyMap();
        if (usage) {
            try {
                UsageStatsManager um = getSystemService(UsageStatsManager.class);
                long now = System.currentTimeMillis(), day = 86_400_000L;
                UsageEvents events = um.queryEvents(now - 7 * day, now);
                UsageEvents.Event e = new UsageEvents.Event();
                String last = null;
                while (events != null && events.hasNextEvent()) {
                    events.getNextEvent(e);
                    if (e.getEventType() != UsageEvents.Event.ACTIVITY_RESUMED) continue;
                    String p = e.getPackageName();
                    // moving between an app's own screens isn't another opening
                    if (!p.equals(last)) opens.put(p, opens.containsKey(p) ? opens.get(p) + 1 : 1);
                    last = p;
                }
                stats = um.queryAndAggregateUsageStats(now - 60 * day, now);
            } catch (RuntimeException e) {
                Log.w(TAG, "usage", e);
            }
        }
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<String>();
        Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        for (ResolveInfo r : pm.queryIntentActivities(q, 0)) {
            ApplicationInfo a = r.activityInfo.applicationInfo;
            String p = a.packageName;
            if (p.equals(getPackageName()) || !seen.add(p)) continue;
            try {
                String name = a.loadLabel(pm).toString().trim();
                JSONObject o = new JSONObject().put("p", p).put("n", name.isEmpty() ? p : name).put("c", a.category);
                if ((a.flags & ApplicationInfo.FLAG_SYSTEM) != 0) o.put("y", true);
                if (fromFile(a)) o.put("f", true);
                if (opens.containsKey(p)) o.put("u", opens.get(p));
                UsageStats s = stats.get(p);
                if (s != null && s.getLastTimeUsed() > 0) o.put("m", s.getLastTimeUsed());
                out.put(o);
            } catch (JSONException | RuntimeException e) {
                Log.w(TAG, "app " + p, e);
            }
        }
        emit("t", "apps", "usage", usage, "list", out);
    }

    // ------------------------------------------------------------------ the queue

    private void start(int m, List<String> list) {
        if (mode != NONE || list.isEmpty()) return;
        mode = m;
        queue.clear();
        queue.addAll(list);
        index = -1;
        okCount = 0;
        maybeCount = 0;
        okBytes = 0;
        stopping = false;
        next();
    }

    private void next() {
        ticket++;
        dialogUp = false;
        dialogCovered = false;
        if (stopping || queue.isEmpty()) {
            int m = mode;
            mode = NONE;
            current = null;
            queue.clear();
            emit("t", "done", "ok", okCount, "maybe", maybeCount, "bytes", m == AWAY ? okBytes : 0L);
            sendLaunch();
            return;
        }
        current = queue.poll();
        index++;
        emit("t", "step", "p", current, "i", index);
        final int t = ticket;
        // a short beat, so the ring is seen moving to the next app before the pop-up covers it
        main.postDelayed(new Runnable() {
            @Override public void run() {
                if (t != ticket) return;
                if (stopping) next(); else ask();
            }
        }, index == 0 ? 420 : 260);
    }

    private void ask() {
        String p = current;
        Intent back = new Intent(STATUS).setPackage(getPackageName()).putExtra("app", p).putExtra("ticket", ticket);
        PendingIntent pi = PendingIntent.getBroadcast(this, ticket, back, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
        try {
            if (mode == AWAY) {
                keepIcon(p);
                sizes.edit().putLong(p, codeSize(p)).apply();
                installer.requestArchive(p, pi.getIntentSender());
            } else {
                installer.requestUnarchive(p, pi.getIntentSender());
            }
            final int t = ticket;
            // nothing at all came back: don't leave the person looking at a ring
            main.postDelayed(new Runnable() {
                @Override public void run() {
                    if (t == ticket && !dialogUp && resumed) {
                        if (mode == AWAY && archived(current)) archivedOk(); else skip("the phone didn't answer.");
                    }
                }
            }, 15_000);
        } catch (PackageManager.NameNotFoundException e) {
            Log.w(TAG, "can't ask for " + p, e);
            if (mode == AWAY) {
                skip("Android can't put this one away.");
            } else {
                sizes.edit().remove(p).apply();
                skip("it needs a fresh install from the Play Store.");
            }
        } catch (IOException | RuntimeException e) {
            Log.w(TAG, "request failed for " + p, e);
            skip(mode == AWAY ? "Android refused to put it away." : "Android refused to bring it back.");
        }
    }

    private void skip(String why) {
        emit("t", "note", "p", current, "text", why);
        next();
    }

    private void archivedOk() {
        okCount++;
        okBytes += sizes.getLong(current, 0);
        next();
    }

    private void waitForArchive(final int t, final int tries) {
        main.postDelayed(new Runnable() {
            @Override public void run() {
                if (t != ticket || dialogUp) return;
                if (archived(current)) archivedOk();
                else if (!resumed) waitForArchive(t, tries); // another pop-up is still up
                else if (tries < 12) waitForArchive(t, tries + 1);
                else next(); // said no
            }
        }, 500);
    }

    private void restoreAsked() {
        // "Yes" normally opens an install session for the app straight away; "no" never does.
        coming.put(current, System.currentTimeMillis());
        emit("t", "busy", "p", current, "text", "Waiting to download");
        if (downloads().containsKey(current)) okCount++; else maybeCount++;
        watchDownloads();
        next();
    }

    /** Answers from Android about archive and restore requests. */
    private final BroadcastReceiver status = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            String p = i.getStringExtra("app");
            boolean mine = mode != NONE && i.getIntExtra("ticket", -1) == ticket && p != null && p.equals(current);
            Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
            Log.i(TAG, "answer for " + p + ": status " + i.getIntExtra(PackageInstaller.EXTRA_STATUS, -999)
                    + ", unarchive " + i.getIntExtra(PackageInstaller.EXTRA_UNARCHIVE_STATUS, -999) + ", asks " + (ask != null));
            // For a restore, Android puts "ask the person first" in the unarchive status, not in the usual one.
            if (ask != null && mine && i.getIntExtra(PackageInstaller.EXTRA_UNARCHIVE_STATUS, -999) == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                if (!show(ask)) skip("the pop-up couldn't open.");
                return;
            }
            if (i.hasExtra(PackageInstaller.EXTRA_UNARCHIVE_STATUS)) {
                unarchiveNews(p, i, mine);
                return;
            }
            int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (!mine) return;
            if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                if (ask == null || !show(ask)) skip("the pop-up couldn't open.");
            } else if (mode == AWAY) {
                if (s == PackageInstaller.STATUS_SUCCESS || archived(p)) {
                    archivedOk();
                } else if (s == PackageInstaller.STATUS_FAILURE_ABORTED) {
                    next();
                } else {
                    Log.w(TAG, p + " archive status " + s + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
                    skip("Android couldn't put it away.");
                }
            } else if (s == PackageInstaller.STATUS_SUCCESS) {
                restoreAsked();
            } else if (s == PackageInstaller.STATUS_FAILURE_ABORTED) {
                next();
            } else {
                skip("Android couldn't bring it back.");
            }
        }
    };

    private boolean show(Intent ui) {
        try {
            dialogUp = true;
            dialogCovered = !resumed;
            startActivity(ui);
            return true;
        } catch (ActivityNotFoundException | SecurityException e) {
            Log.w(TAG, "pop-up", e);
            dialogUp = false;
            return false;
        }
    }

    /** What the Play Store says about a restore it was asked for. */
    private void unarchiveNews(String p, Intent i, boolean mine) {
        int s = i.getIntExtra(PackageInstaller.EXTRA_UNARCHIVE_STATUS, PackageInstaller.UNARCHIVAL_GENERIC_ERROR);
        if (s == PackageInstaller.UNARCHIVAL_OK) {
            if (coming.containsKey(p)) coming.put(p, System.currentTimeMillis());
            return;
        }
        String why;
        switch (s) {
            case PackageInstaller.UNARCHIVAL_ERROR_INSUFFICIENT_STORAGE: why = "not enough free space."; break;
            case PackageInstaller.UNARCHIVAL_ERROR_NO_CONNECTIVITY: why = "no internet right now."; break;
            case PackageInstaller.UNARCHIVAL_ERROR_USER_ACTION_NEEDED: why = "the Play Store needs you to tap something."; break;
            case PackageInstaller.UNARCHIVAL_ERROR_INSTALLER_DISABLED:
            case PackageInstaller.UNARCHIVAL_ERROR_INSTALLER_UNINSTALLED: why = "its app store isn't available."; break;
            default: why = "the Play Store couldn't bring it back."; break;
        }
        coming.remove(p);
        emit("t", "busy", "p", p, "text", "");
        emit("t", "note", "p", p, "text", why);
        if (mine) next();
    }

    // ------------------------------------------------------------------ downloads coming back

    /** Install sessions in progress on this phone: package -> progress from 0 to 1. */
    private Map<String, Float> downloads() {
        Map<String, Float> live = new HashMap<String, Float>();
        try {
            for (PackageInstaller.SessionInfo s : installer.getAllSessions()) {
                String p = s.getAppPackageName();
                if (p == null) continue;
                Float was = live.get(p);
                live.put(p, was == null ? s.getProgress() : Math.max(was, s.getProgress()));
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "sessions", e);
        }
        return live;
    }

    private final Runnable look = new Runnable() {
        @Override public void run() {
            Map<String, Float> live = downloads();
            long now = System.currentTimeMillis();
            boolean changed = false;
            Iterator<Map.Entry<String, Long>> it = coming.entrySet().iterator();
            while (it.hasNext()) {
                Map.Entry<String, Long> e = it.next();
                String p = e.getKey();
                Float progress = live.get(p);
                if (installed(p)) {
                    it.remove();
                    changed = true;
                } else if (progress != null) {
                    e.setValue(now);
                    int pct = Math.round(progress * 100);
                    emit("t", "busy", "p", p, "text", pct > 0 ? "Downloading " + Math.min(pct, 99) + "%" : "Waiting to download");
                } else if (now - e.getValue() > NO_DOWNLOAD_MS) {
                    it.remove(); // most likely "Cancel" was tapped
                    emit("t", "busy", "p", p, "text", "");
                }
            }
            if (changed) emit("t", "state");
            if (!coming.isEmpty()) main.postDelayed(this, 900);
        }
    };

    private void watchDownloads() {
        main.removeCallbacks(look);
        main.postDelayed(look, 400);
    }

    private final BroadcastReceiver packages = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            Uri d = i.getData();
            String p = d == null ? null : d.getSchemeSpecificPart();
            if (p != null && installed(p)) coming.remove(p);
            main.removeCallbacks(changed);
            main.postDelayed(changed, 250);
        }
    };

    private final Runnable changed = new Runnable() {
        @Override public void run() { emit("t", "state"); }
    };

    // ------------------------------------------------------------------ icons

    private File iconFile(String p) {
        File dir = new File(getFilesDir(), "icons");
        dir.mkdirs();
        return new File(dir, p + ".png");
    }

    private byte[] png(Drawable d) {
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

    /** Saves the icon before an app goes, so it can still be shown in grey. */
    private void keepIcon(String p) {
        try (FileOutputStream o = new FileOutputStream(iconFile(p))) {
            o.write(png(pm.getApplicationIcon(p)));
        } catch (Exception e) {
            Log.w(TAG, "icon " + p, e);
        }
    }

    private InputStream icon(String p) {
        if (!p.matches("[A-Za-z0-9_.]+")) return null;
        try {
            File f = iconFile(p);
            if (installed(p)) {
                // drawn once per app version, then read from the saved copy
                if (!f.exists() || f.lastModified() < pm.getPackageInfo(p, 0).lastUpdateTime) {
                    byte[] b = png(pm.getApplicationIcon(p));
                    try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); }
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

    // ------------------------------------------------------------------ the page's files

    private class Pages extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String path = u.getPath();
            if (HOST.equals(u.getHost()) && path != null) {
                try {
                    if (path.startsWith("/icon/")) {
                        InputStream in = icon(path.substring(6));
                        if (in != null) return new WebResourceResponse("image/png", null, 200, "OK", Collections.singletonMap("Cache-Control", "max-age=3600"), in);
                    } else if (path.matches("/[a-z0-9]+\\.(html|css|js|woff2)")) {
                        String ext = path.substring(path.lastIndexOf('.') + 1);
                        String type = ext.equals("html") ? "text/html" : ext.equals("css") ? "text/css" : ext.equals("js") ? "text/javascript" : "font/woff2";
                        return new WebResourceResponse(type, ext.equals("woff2") ? null : "utf-8", getAssets().open("www" + path));
                    }
                } catch (IOException e) {
                    Log.w(TAG, "asset " + path, e);
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return true; // there's only one page
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            recreate();
            return true;
        }
    }

    // ------------------------------------------------------------------ what the page can ask for

    private static List<String> list(String json) {
        List<String> out = new ArrayList<String>();
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
        } catch (JSONException e) {
            Log.w(TAG, "list", e);
        }
        return out;
    }

    private void go(final Intent i) {
        main.post(new Runnable() {
            @Override public void run() {
                try {
                    startActivity(i);
                } catch (ActivityNotFoundException | SecurityException e) {
                    Log.w(TAG, "open", e);
                }
            }
        });
    }

    private class Bridge {
        @JavascriptInterface
        public String state(String json) {
            JSONObject o = new JSONObject();
            for (String p : list(json)) {
                try {
                    JSONObject x = new JSONObject();
                    long[] f = facts(p);
                    if (f != null) {
                        x.put("s", "in").put("size", f[1]).put("can", f[2] == 1);
                    } else if (archived(p)) {
                        x.put("s", "away").put("size", sizes.getLong(p, 0));
                    } else {
                        x.put("s", "none");
                    }
                    o.put(p, x);
                } catch (JSONException e) {
                    Log.w(TAG, "state", e);
                }
            }
            return o.toString();
        }

        @JavascriptInterface
        public void ready(final String groups) {
            main.post(new Runnable() {
                @Override public void run() {
                    pageReady = true;
                    sendInsets();
                    sendLaunch();
                    shortcuts(groups);
                }
            });
        }

        @JavascriptInterface
        public void run(final String m, final String json) {
            main.post(new Runnable() {
                @Override public void run() { start("away".equals(m) ? AWAY : BACK, list(json)); }
            });
        }

        @JavascriptInterface
        public void stop() {
            main.post(new Runnable() {
                @Override public void run() {
                    if (mode == NONE) return;
                    stopping = true;
                    if (!dialogUp) next();
                }
            });
        }

        @JavascriptInterface
        public void get(String p) {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + Uri.encode(p))).setPackage(PLAY);
            if (i.resolveActivity(pm) == null) i = new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + Uri.encode(p)));
            go(i);
        }

        @JavascriptInterface
        public void open(String p) {
            Intent i = pm.getLaunchIntentForPackage(p);
            if (i != null) go(i); else info(p);
        }

        @JavascriptInterface
        public void info(String p) {
            go(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", p, null)));
        }

        @JavascriptInterface
        public void installed() {
            new Thread(new Runnable() {
                @Override public void run() {
                    Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
                    final List<String[]> found = new ArrayList<String[]>();
                    Set<String> seen = new HashSet<String>();
                    for (ResolveInfo r : pm.queryIntentActivities(q, 0)) {
                        ApplicationInfo a = r.activityInfo.applicationInfo;
                        if ((a.flags & ApplicationInfo.FLAG_SYSTEM) != 0 || a.packageName.equals(getPackageName()) || !seen.add(a.packageName)) continue;
                        found.add(new String[]{a.packageName, a.loadLabel(pm).toString().trim()});
                    }
                    Collections.sort(found, new Comparator<String[]>() {
                        @Override public int compare(String[] x, String[] y) { return x[1].compareToIgnoreCase(y[1]); }
                    });
                    JSONArray out = new JSONArray();
                    try {
                        for (String[] f : found) out.put(new JSONObject().put("p", f[0]).put("n", f[1].isEmpty() ? f[0] : f[1]));
                    } catch (JSONException e) {
                        Log.w(TAG, "installed", e);
                    }
                    emit("t", "installed", "list", out);
                }
            }).start();
        }

        @JavascriptInterface
        public void apps() {
            if (worker.isShutdown()) return;
            worker.execute(new Runnable() {
                @Override public void run() { readApps(); }
            });
        }

        @JavascriptInterface
        public void askUsage() {
            Intent direct = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, Uri.fromParts("package", getPackageName(), null));
            go(direct.resolveActivity(pm) != null ? direct : new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS));
        }

        @JavascriptInterface
        public String me() {
            return getPackageName();
        }

        @JavascriptInterface
        public void haptic(final String kind) {
            main.post(new Runnable() {
                @Override public void run() {
                    web.performHapticFeedback("done".equals(kind) ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CLOCK_TICK);
                }
            });
        }

        @JavascriptInterface
        public void bars(final boolean dark) {
            main.post(new Runnable() {
                @Override public void run() {
                    int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                    WindowInsetsController c = getWindow().getInsetsController();
                    if (c != null) c.setSystemBarsAppearance(dark ? 0 : light, light);
                    int bg = Color.parseColor(dark ? "#26272C" : "#E7E5E1");
                    web.setBackgroundColor(bg);
                    getWindow().getDecorView().setBackgroundColor(bg);
                }
            });
        }
    }

    /** Long-press the App Vault icon: "Food", "Cabs & rides"… brings that group back in one go. */
    private void shortcuts(String json) {
        try {
            ShortcutManager sm = getSystemService(ShortcutManager.class);
            JSONArray a = new JSONArray(json);
            List<ShortcutInfo> out = new ArrayList<ShortcutInfo>();
            for (int i = 0; i < Math.min(a.length(), Math.min(4, sm.getMaxShortcutCountPerActivity())); i++) {
                JSONObject g = a.getJSONObject(i);
                Intent go = new Intent(this, MainActivity.class).setAction(BRING).putExtra("group", g.getString("id"));
                out.add(new ShortcutInfo.Builder(this, "bring-" + g.getString("id"))
                        .setShortLabel(g.getString("name")).setLongLabel("Bring back " + g.getString("name"))
                        .setIcon(Icon.createWithResource(this, R.mipmap.ic_launcher)).setRank(i).setIntent(go).build());
            }
            sm.setDynamicShortcuts(out);
        } catch (JSONException | RuntimeException e) {
            Log.w(TAG, "shortcuts", e);
        }
    }
}
