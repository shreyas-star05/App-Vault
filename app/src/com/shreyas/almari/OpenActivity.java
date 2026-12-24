package com.shreyas.almari;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.util.Log;

/** A tap on an app in the widget: counts it, so favourites come first, and opens the app. It never shows a screen. */
public class OpenActivity extends Activity {
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        String p = getIntent().getStringExtra("app");
        if (p != null) open(p);
        finish();
    }

    private void open(String p) {
        Intent go = null;
        try {
            // an app that's put away still has a way in, so "is it really here" is asked first
            if (getPackageManager().getApplicationInfo(p, 0).enabled) go = getPackageManager().getLaunchIntentForPackage(p);
        } catch (PackageManager.NameNotFoundException e) {
            Log.i("App Vault", p + " isn't on the phone");
        }
        try {
            if (go != null) {
                SharedPreferences taps = getSharedPreferences("taps", MODE_PRIVATE);
                taps.edit().putInt(p, taps.getInt(p, 0) + 1).apply();
                startActivity(go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return;
            }
        } catch (ActivityNotFoundException | SecurityException e) {
            Log.w("App Vault", "open " + p, e);
        }
        // put away: App Vault opens and asks to bring it back
        startActivity(new Intent(this, MainActivity.class).setAction(MainActivity.BRING).putExtra("app", p).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    }
}
