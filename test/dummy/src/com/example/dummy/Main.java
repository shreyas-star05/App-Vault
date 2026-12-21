package com.example.dummy;
/** A do-nothing app for the emulator test to put away and bring back. */
public class Main extends android.app.Activity {
    @Override protected void onCreate(android.os.Bundle b) {
        super.onCreate(b);
        getSharedPreferences("kept", 0).edit().putString("login", "still here").commit();
        android.widget.TextView t = new android.widget.TextView(this);
        t.setText("Dummy Shop");
        setContentView(t);
    }
}
