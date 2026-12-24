package com.smcchart.app;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ImageView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.Map;

/**
 * غلاف SMC Chart 3.0 — الطبقة الأصلية الكاملة.
 * الشارت نفسه صفحة الويب زي ما هو متفق عليه، بس التنقل والسبليش والإشعارات
 * والمشاركة وزرار الرجوع كلهم أصليين، ومفيش أي أثر للمتصفح.
 */
public class MainActivity extends Activity {

    /* النسخة الحية: الحسابات والمزامنة. النسخة المدمجة: الشارت أوفلاين. */
    private static final String LIVE = "https://smc-chart-6oa.pages.dev/";
    private static final String HOST = "app.local";
    private static final String LOCAL = "https://app.local/index.html";
    private static final String PROXY = "https://smc-chart-6oa.pages.dev";
    private static final String CHANNEL_ID = "smc_price_alerts";
    private static final int REQ_NOTIF = 1001;
    private static final long SPLASH_MIN_MS = 420L;
    private static final long SPLASH_MAX_MS = 9000L;
    private static final long EXIT_WINDOW_MS = 2000L;

    private static final int[] TAB_ITEM = { R.id.tabChart, R.id.tabScan, R.id.tabWatch, R.id.tabAccount };
    private static final int[] TAB_ICON = { R.id.icChart, R.id.icScan, R.id.icWatch, R.id.icAccount };
    private static final int[] TAB_LABEL = { R.id.lbChart, R.id.lbScan, R.id.lbWatch, R.id.lbAccount };

    private final ImageView[] ic = new ImageView[4];
    private final TextView[] lb = new TextView[4];

    private WebView web;
    private View splash;
    private NotificationManager nm;
    private int notifId = 2000;
    private boolean offlineMode = false;
    private String shim = "";

    private int tab = 0;
    private long lastBack = 0;
    private long created = 0;
    private boolean splashDone = false;
    private boolean swReloaded = false;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private int accent;
    private int off;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        created = System.currentTimeMillis();
        accent = getColor(R.color.accent);
        off = getColor(R.color.tab_off);

        nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        createChannel();
        askNotifPermission();
        shim = readAssetText("native.js");

        setContentView(R.layout.main);
        web = (WebView) findViewById(R.id.web);
        splash = findViewById(R.id.splash);

        for (int i = 0; i < 4; i++) {
            ic[i] = (ImageView) findViewById(TAB_ICON[i]);
            lb[i] = (TextView) findViewById(TAB_LABEL[i]);
            final int k = i;
            findViewById(TAB_ITEM[i]).setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { selectTab(k); }
            });
        }
        paintTabs();
        paintBars();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(true);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setGeolocationEnabled(false);
        String ua = s.getUserAgentString();
        if (ua != null && ua.indexOf("SMCChartApp") < 0) s.setUserAgentString(ua + " SMCChartApp/3.1");

        web.setBackgroundColor(0xFF131722);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(false);
        web.addJavascriptInterface(new Bridge(), "SMCApp");
        web.setWebChromeClient(new Chrome());
        web.setWebViewClient(new Client());

        /* لو الصفحة اتأخرت أو فشلت، السبليش مش يفضل معلّق */
        ui.postDelayed(new Runnable() {
            @Override public void run() { hideSplash(); }
        }, SPLASH_MAX_MS);

        if (online()) {
            offlineMode = false;
            web.loadUrl(LIVE);
        } else {
            loadLocal();
        }
    }

    /* ---------- شرائط النظام ---------- */

    private void paintBars() {
        try {
            Window w = getWindow();
            w.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            w.setStatusBarColor(getColor(R.color.bg));
            w.setNavigationBarColor(getColor(R.color.bar));
            if (Build.VERSION.SDK_INT >= 26) {
                View d = w.getDecorView();
                int vis = d.getSystemUiVisibility();
                vis &= ~8;   /* SYSTEM_UI_FLAG_LIGHT_STATUS_BAR */
                vis &= ~16;  /* SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR */
                d.setSystemUiVisibility(vis);
            }
        } catch (Throwable t) {}
    }

    /* ---------- السبليش ---------- */

    private void hideSplash() {
        if (splashDone) return;
        long age = System.currentTimeMillis() - created;
        if (age < SPLASH_MIN_MS) {
            ui.postDelayed(new Runnable() {
                @Override public void run() { hideSplash(); }
            }, SPLASH_MIN_MS - age + 20);
            return;
        }
        splashDone = true;
        try {
            splash.animate().alpha(0f).setDuration(240).withEndAction(new Runnable() {
                @Override public void run() { splash.setVisibility(View.GONE); }
            }).start();
        } catch (Throwable t) {
            splash.setVisibility(View.GONE);
        }
    }

    /* ---------- الشريط السفلي ---------- */

    private void selectTab(int i) {
        if (i < 0 || i > 3) return;
        tab = i;
        paintTabs();
        try {
            if (web != null) web.evaluateJavascript("window.__smcTab&&window.__smcTab(" + i + ")", null);
        } catch (Throwable t) {}
    }

    private void paintTabs() {
        for (int i = 0; i < 4; i++) {
            boolean on = (i == tab);
            if (ic[i] != null) {
                ic[i].setColorFilter(on ? accent : off);
                ic[i].setAlpha(on ? 1f : 0.9f);
            }
            if (lb[i] != null) {
                lb[i].setTextColor(on ? accent : off);
                lb[i].setTypeface(null, on ? Typeface.BOLD : Typeface.NORMAL);
            }
        }
    }

    /* ---------- الشبكة والنسخة الأوفلاين ---------- */

    private boolean online() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            NetworkInfo ni = cm.getActiveNetworkInfo();
            return ni != null && ni.isConnected();
        } catch (Throwable t) {
            return true;
        }
    }

    private void loadLocal() {
        offlineMode = true;
        try { web.loadUrl(LOCAL); } catch (Throwable t) {}
    }

    private String readAssetText(String name) {
        try {
            InputStream in = getAssets().open(name);
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            in.close();
            return new String(bos.toByteArray(), "UTF-8");
        } catch (Throwable t) {
            return "";
        }
    }

    /* ---------- الإشعارات ---------- */

    private void createChannel() {
        if (Build.VERSION.SDK_INT < 26 || nm == null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "تنبيهات الأسعار", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("تنبيهات أسعار الشارت");
        ch.enableVibration(true);
        nm.createNotificationChannel(ch);
    }

    private void askNotifPermission() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED) return;
        try { requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, REQ_NOTIF); } catch (Throwable t) {}
    }

    private boolean canNotify() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
    }

    private void post(String title, String body) {
        try {
            if (!canNotify() || nm == null) return;
            Intent i = new Intent(this, MainActivity.class);
            i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getActivity(this, 0, i, flags);

            Notification.Builder nb = (Build.VERSION.SDK_INT >= 26)
                    ? new Notification.Builder(this, CHANNEL_ID)
                    : new Notification.Builder(this);
            String t = (title == null || title.length() == 0) ? "SMC Chart" : title;
            String m = (body == null) ? "" : body;
            nb.setSmallIcon(R.drawable.ic_stat_notify)
              .setContentTitle(t)
              .setContentText(m)
              .setStyle(new Notification.BigTextStyle().bigText(m))
              .setAutoCancel(true)
              .setContentIntent(pi)
              .setColor(0xFF2962FF);
            if (Build.VERSION.SDK_INT < 26) nb.setPriority(Notification.PRIORITY_HIGH);
            nm.notify(notifId++, nb.build());
        } catch (Throwable t) {}
    }

    /* ---------- المشاركة الأصلية ---------- */

    private File writeShare(String dataUrl, String name) {
        try {
            if (dataUrl == null) return null;
            int c = dataUrl.indexOf(',');
            if (c < 0) return null;
            byte[] bytes = Base64.decode(dataUrl.substring(c + 1), Base64.DEFAULT);
            String safe = (name == null || name.length() == 0) ? "smc-chart.png" : name.replaceAll("[^A-Za-z0-9._-]", "_");
            if (safe.length() > 90) safe = safe.substring(safe.length() - 90);
            if (!safe.toLowerCase().endsWith(".png")) safe = safe + ".png";
            File dir = new File(getCacheDir(), "share");
            if (!dir.exists()) dir.mkdirs();
            File[] old = dir.listFiles();
            if (old != null) for (int k = 0; k < old.length; k++) if (old[k].isFile()) old[k].delete();
            File f = new File(dir, safe);
            FileOutputStream out = new FileOutputStream(f);
            out.write(bytes);
            out.flush();
            out.close();
            return f;
        } catch (Throwable t) {
            return null;
        }
    }

    private void share(final String dataUrl, final String name) {
        final File f = writeShare(dataUrl, name);
        if (f == null) {
            toastUi("تعذر تجهيز الصورة");
            return;
        }
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try {
                    Uri u = Uri.parse("content://" + ShareProvider.AUTHORITY + "/share/" + Uri.encode(f.getName()));
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("image/png");
                    send.putExtra(Intent.EXTRA_STREAM, u);
                    send.putExtra(Intent.EXTRA_SUBJECT, "SMC Chart");
                    send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(send, getString(R.string.share_title)));
                } catch (Throwable t) {
                    toastUi("مفيش تطبيق يشارك");
                }
            }
        });
    }

    private void toastUi(final String m) {
        runOnUiThread(new Runnable() {
            @Override public void run() {
                try { Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show(); } catch (Throwable t) {}
            }
        });
    }

    private String postJson(String url, String body) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod("POST");
            c.setConnectTimeout(8000);
            c.setReadTimeout(25000);
            c.setDoOutput(true);
            c.setRequestProperty("content-type", "application/json");
            byte[] out = (body == null ? "{}" : body).getBytes("UTF-8");
            c.setFixedLengthStreamingMode(out.length);
            OutputStream os = c.getOutputStream();
            os.write(out);
            os.flush();
            os.close();
            int code = c.getResponseCode();
            InputStream in = (code >= 400) ? c.getErrorStream() : c.getInputStream();
            String txt = (in == null) ? "" : readText(in);
            if (txt == null || txt.length() == 0) return "{\"error\":\"app_net\"}";
            return txt;
        } catch (Throwable t) {
            return "{\"error\":\"app_net\"}";
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /* ---------- أدوات ---------- */

    private static String readText(InputStream in) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        in.close();
        return new String(bos.toByteArray(), "UTF-8");
    }

    private static byte[] readBytes(InputStream in) throws Exception {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        in.close();
        return bos.toByteArray();
    }

    private static String mimeOf(String name) {
        String n = name.toLowerCase();
        if (n.endsWith(".html")) return "text/html";
        if (n.endsWith(".js")) return "application/javascript";
        if (n.endsWith(".css")) return "text/css";
        if (n.endsWith(".json") || n.endsWith(".webmanifest")) return "application/json";
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".svg")) return "image/svg+xml";
        if (n.endsWith(".ico")) return "image/x-icon";
        if (n.endsWith(".txt") || n.endsWith(".xml")) return "text/plain";
        return "application/octet-stream";
    }

    private WebResourceResponse asset(String path) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        try {
            String name = path.equals("/native.js") ? "native.js"
                    : (path.equals("/") || path.length() == 0) ? "site/index.html"
                    : "site" + path;
            InputStream in = getAssets().open(name);
            byte[] data = readBytes(in);
            String mime = mimeOf(name);
            if (name.equals("site/index.html")) {
                String html = new String(data, "UTF-8");
                String inject = "<script src=\"native.js\"></script>";
                int at = html.indexOf("<head>");
                if (at >= 0) html = html.substring(0, at + 6) + inject + html.substring(at + 6);
                else html = inject + html;
                data = html.getBytes("UTF-8");
            }
            String enc = (mime.startsWith("text/") || mime.indexOf("javascript") >= 0 || mime.indexOf("json") >= 0) ? "utf-8" : null;
            return new WebResourceResponse(mime, enc, 200, "OK", h, new ByteArrayInputStream(data));
        } catch (Throwable t) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
        }
    }

    private WebResourceResponse proxy(String pathAndQuery) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(PROXY + pathAndQuery).openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(9000);
            c.setReadTimeout(20000);
            int code = c.getResponseCode();
            InputStream in = (code >= 400) ? c.getErrorStream() : c.getInputStream();
            byte[] data = (in == null) ? new byte[0] : readBytes(in);
            String ct = c.getContentType();
            if (ct == null || ct.length() == 0) ct = "application/json";
            return new WebResourceResponse(ct, "utf-8", code, "OK", h, new ByteArrayInputStream(data));
        } catch (Throwable t) {
            byte[] body = "{\"error\":\"app_net\"}".getBytes();
            return new WebResourceResponse("application/json", "utf-8", 504, "Gateway Timeout", h, new ByteArrayInputStream(body));
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static boolean isLiveHost(String host) {
        return "smc-chart-6oa.pages.dev".equals(host) || "smcchart-app.github.io".equals(host);
    }

    /* HTML الصفحة الرئيسية: من الشبكة بلا كاش + حقن native.js في أول الـhead */
    private WebResourceResponse liveHtml(String url) {
        Map<String, String> h = new HashMap<String, String>();
        h.put("Cache-Control", "no-store");
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(9000);
            c.setReadTimeout(20000);
            c.setUseCaches(false);
            c.setRequestProperty("Cache-Control", "no-cache, no-store");
            c.setRequestProperty("Pragma", "no-cache");
            int code = c.getResponseCode();
            if (code >= 400) return null;
            byte[] data = readBytes(c.getInputStream());
            String html = new String(data, "UTF-8");
            String inject = "<script>" + shim + "</script>";
            int at = html.indexOf("<head>");
            if (at >= 0) html = html.substring(0, at + 6) + inject + html.substring(at + 6);
            else html = inject + html;
            return new WebResourceResponse("text/html", "utf-8", 200, "OK", h, new ByteArrayInputStream(html.getBytes("UTF-8")));
        } catch (Throwable t) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /* ---------- الجسر ---------- */

    private boolean trusted() {
        try {
            String u = (web == null) ? null : web.getUrl();
            if (u == null) return false;
            String host = Uri.parse(u).getHost();
            return "smc-chart-6oa.pages.dev".equals(host)
                || "smcchart-app.github.io".equals(host)
                || HOST.equals(host);
        } catch (Throwable t) {
            return false;
        }
    }

    public class Bridge {
        @JavascriptInterface public void notify(String title, String body) { if (trusted()) post(title, body); }
        @JavascriptInterface public void shareDataUrl(String dataUrl, String name) { if (trusted()) share(dataUrl, name); }
        @JavascriptInterface public void saveDataUrl(String dataUrl, String name) { if (trusted()) share(dataUrl, name); }
        @JavascriptInterface public String groq(String payload) { return trusted() ? postJson(PROXY + "/api/groq", payload) : "{\"error\":\"app_net\"}"; }
        @JavascriptInterface public String version() { return "3.1"; }
        @JavascriptInterface public String mode() { return offlineMode ? "offline" : "live"; }
        @JavascriptInterface public String platform() { return "android"; }
        @JavascriptInterface public void toast(String m) { if (trusted()) toastUi(m); }

        /* الصفحة جاهزة: اقفل السبليش */
        @JavascriptInterface public void ready() {
            if (!trusted()) return;
            ui.post(new Runnable() { @Override public void run() { hideSplash(); } });
        }

        /* الصفحة كانت متحكَّم فيها بـService Worker قديم: reload واحد بس عشان نجيب النسخة الجديدة */
        @JavascriptInterface public void swControlled() {
            if (!trusted()) return;
            ui.post(new Runnable() {
                @Override public void run() {
                    if (swReloaded || web == null) return;
                    swReloaded = true;
                    try { web.reload(); } catch (Throwable t) {}
                }
            });
        }

        /* الصفحة بتقول أنهي تاب مفتوح دلوقتي، عشان الشريط السفلي يفضل متزامن */
        @JavascriptInterface public void setTab(final int i) {
            if (!trusted()) return;
            ui.post(new Runnable() {
                @Override public void run() {
                    if (i >= 0 && i <= 3 && i != tab) { tab = i; paintTabs(); }
                }
            });
        }
    }

    /* ---------- WebView ---------- */

    private class Chrome extends WebChromeClient {
        /* لينكات target=_blank (زي TradingView في الفوتر) تفتح في متصفح النظام */
        @Override public boolean onCreateWindow(WebView v, boolean isDialog, boolean isUserGesture, Message resultMsg) {
            final WebView tmp = new WebView(MainActivity.this);
            tmp.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView vv, WebResourceRequest r) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Throwable t) {}
                    try { tmp.destroy(); } catch (Throwable t) {}
                    return true;
                }
            });
            try {
                ((WebView.WebViewTransport) resultMsg.obj).setWebView(tmp);
                resultMsg.sendToTarget();
            } catch (Throwable t) {
                return false;
            }
            return true;
        }
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (u == null) return null;
            String host = u.getHost();
            if (HOST.equals(host)) {
                String path = u.getPath();
                if (path == null || path.length() == 0) path = "/index.html";
                String q = u.getQuery();
                if (path.startsWith("/api/")) return proxy(path + ((q == null || q.length() == 0) ? "" : "?" + q));
                return asset(path);
            }
            /* الصفحة الرئيسية للموقع الحي: بنجيبها من الشبكة (بلا كاش) وبنحقن native.js
               في أول الـhead، فبيشتغل قبل أي سكربت في الصفحة. */
            try {
                if (r.isForMainFrame() && isLiveHost(host)) {
                    String path = u.getPath();
                    if (path == null || path.length() == 0 || path.equals("/") || path.endsWith("/index.html")) {
                        WebResourceResponse live = liveHtml(u.toString());
                        if (live != null) return live;
                    }
                }
            } catch (Throwable t) {}
            return null;
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (u == null) return false;
            String host = u.getHost();
            if (HOST.equals(host) || "smc-chart-6oa.pages.dev".equals(host) || "smcchart-app.github.io".equals(host)) return false;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Throwable t) {}
            return true;
        }

        @Override public void onPageFinished(WebView v, String url) {
            try {
                if (shim != null && shim.length() > 0) v.evaluateJavascript(shim, null);
                if (offlineMode) v.evaluateJavascript(OFFLINE_BAR, null);
            } catch (Throwable t) {}
        }

        @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            try {
                if (r != null && r.isForMainFrame() && !offlineMode) loadLocal();
            } catch (Throwable t) {}
        }

        @Override public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
            try {
                if (r != null && r.isForMainFrame() && !offlineMode && e != null && e.getStatusCode() >= 500) loadLocal();
            } catch (Throwable t) {}
        }
    }

    private static final String OFFLINE_BAR =
        "(function(){try{if(document.getElementById('smcOfflineBar'))return;"
      + "var d=document.createElement('div');d.id='smcOfflineBar';"
      + "d.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#2a1f0e;color:#ffb74d;"
      + "font:12px -apple-system,Tahoma,sans-serif;padding:8px 34px 8px 12px;text-align:center;border-top:1px solid #5a3f12;direction:rtl';"
      + "d.textContent='وضع أوفلاين: الشارت شغال بالنسخة المحفوظة. الحسابات والمزامنة محتاجة نت.';"
      + "var x=document.createElement('span');x.textContent='✕';x.style.cssText='position:absolute;left:8px;top:6px;padding:2px 6px;cursor:pointer;color:#ffb74d';"
      + "x.onclick=function(){d.remove()};d.appendChild(x);document.body.appendChild(d);}catch(e){}})();";

    /* ---------- زرار الرجوع ---------- */

    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        try {
            web.evaluateJavascript("(function(){try{return window.__smcBack?window.__smcBack():'0'}catch(e){return '0'}})()",
                new ValueCallback<String>() {
                    @Override public void onReceiveValue(String v) {
                        boolean handled = (v != null && v.indexOf('1') >= 0);
                        if (handled) return;
                        if (tab != 0) { selectTab(0); return; }
                        if (web != null && web.canGoBack()) { web.goBack(); return; }
                        long now = System.currentTimeMillis();
                        if (now - lastBack < EXIT_WINDOW_MS) {
                            finish();
                        } else {
                            lastBack = now;
                            toastUi(getString(R.string.exit_hint));
                        }
                    }
                });
        } catch (Throwable t) {
            super.onBackPressed();
        }
    }

    @Override protected void onDestroy() {
        try {
            ui.removeCallbacksAndMessages(null);
            if (web != null) {
                web.setWebChromeClient(null);
                web.destroy();
            }
        } catch (Throwable t) {}
        super.onDestroy();
    }
}
