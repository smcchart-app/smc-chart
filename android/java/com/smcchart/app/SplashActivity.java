package com.smcchart.app;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

/** شاشة البداية: لوجو + اسم التطبيق، وبعدها بتفتح الشارت. */
public class SplashActivity extends Activity {
    private static final long HOLD_MS = 750L;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable go = new Runnable() {
        @Override public void run() {
            if (isFinishing()) return;
            startActivity(new Intent(SplashActivity.this, MainActivity.class));
            overridePendingTransition(0, 0);
            finish();
        }
    };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        setContentView(R.layout.splash);
        h.postDelayed(go, HOLD_MS);
    }

    @Override protected void onDestroy() {
        h.removeCallbacks(go);
        super.onDestroy();
    }
}
