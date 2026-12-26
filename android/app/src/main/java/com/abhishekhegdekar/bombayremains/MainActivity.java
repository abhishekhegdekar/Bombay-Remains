package com.abhishekhegdekar.bombayremains;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Insets;
import android.graphics.Rect;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.DisplayCutout;
import android.view.OrientationEventListener;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import java.util.Locale;

/**
 * The game's one screen: a web view that fills the display, from edge to edge, with the game out of the
 * app's own files in it. The rest of this class passes on what Android says (Back, heat, Battery Saver, a
 * call coming in, memory running out) and does what the game asks for (see GameBridge).
 */
public final class MainActivity extends Activity {
    private static final String TAG = "BombayRemains";
    private static final int PICK_FILE = 1;
    private static final int KEEP_FILE = 2;
    /** The oldest web view the game's code runs on. */
    private static final int WEBVIEW_NEEDED = 100;
    /** The page's timers stop this long after leaving the app: long enough for the save to be written. */
    private static final long REST_AFTER_MS = 2000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable rest = this::stopTimers;
    private final BroadcastReceiver saverChanged = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            tellState();
        }
    };
    /** Its type is spelled out only where it is used: older Androids do not have it. */
    private Object heatListener;

    private FrameLayout frame;
    private AssetServer files;
    private WebView web;
    private boolean playing;
    /** Whether the screen was upright before Story Mode turned it, and what tells how the phone is held since. */
    private boolean wasUpright;
    private OrientationEventListener held;
    private boolean crashed;
    private long crashedAt = -60_000;
    private String safeArea = "";
    private ValueCallback<Uri[]> picking;
    private byte[] keeping;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        files = new AssetServer(getAssets());
        frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.ink));
        setContentView(frame);
        fillTheScreen();
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            keepClearOf(insets);
            return insets;
        });
        frame.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> claimEdges());
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        if (Build.VERSION.SDK_INT >= 29) {
            PowerManager.OnThermalStatusChangedListener listener = heat -> {
                steady(heat >= PowerManager.THERMAL_STATUS_MODERATE);
                tellState();
            };
            heatListener = listener;
            getSystemService(PowerManager.class).addThermalStatusListener(getMainExecutor(), listener);
        }
        registerReceiver(saverChanged, new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED));
        int version = webViewVersion();
        if (version > 0 && version < WEBVIEW_NEEDED) askForUpdate();
        else openGame();
    }

    // The game's page ------------------------------------------------------------------------------

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void openGame() {
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.ink));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setGeolocationEnabled(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSupportZoom(false);
        // The game has a text size of its own, and its screens are laid out for it.
        s.setTextZoom(100);
        // The page is the game: Android should close almost anything else first, also while the screen is off or another
        // app is in front. (Given up out of sight, the page was the first thing to go in a long pause.)
        web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(new GameBridge(this, getSharedPreferences("saves", MODE_PRIVATE)), "BombayApp");
        web.setWebViewClient(new Page());
        web.setWebChromeClient(new Chooser());
        frame.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.requestFocus();
        web.loadUrl(AssetServer.HOME);
    }

    private final class Page extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return files.answer(request);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (AssetServer.HOST.equals(url.getHost())) {
                if (url.getPath() == null || !url.getPath().endsWith("/privacy.html")) return false;
                showPrivacy();
                return true;
            }
            openOutside(url.toString());
            return true;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            sendSafeArea();
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Short of memory, Android can close the page and leave the app open. The game starts again from its save.
            Log.w(TAG, "The page was closed, crashed: " + detail.didCrash());
            crashed = true;
            playing(false);
            frame.removeView(view);
            view.destroy();
            web = null;
            long now = SystemClock.elapsedRealtime();
            if (now - crashedAt < 20_000) finishAndRemoveTask();
            else openGame();
            crashedAt = now;
            return true;
        }
    }

    private final class Chooser extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> done, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = done;
            // A save that was sent by mail or chat often has lost its type, so every file can be picked.
            Intent ask = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try {
                startActivityForResult(ask, PICK_FILE);
            } catch (ActivityNotFoundException e) {
                picking = null;
                return false;
            }
            return true;
        }
    }

    /** Runs a line in the page, if it is there. */
    private void run(String script, ValueCallback<String> then) {
        if (web != null) web.evaluateJavascript(script, then);
        else if (then != null) then.onReceiveValue("null");
    }

    private void tell(String event, String json) {
        run("window.bombayApp && window.bombayApp." + event + "(" + json + ")", null);
    }

    // What Android says ----------------------------------------------------------------------------

    /** Back goes one step back in the game; the game asks before it closes. */
    private void back() {
        run("!!(window.bombayApp && window.bombayApp.back())", handled -> {
            if (!"true".equals(handled)) finishAndRemoveTask();
        });
    }

    /** Android 12 and older. */
    @SuppressLint("GestureBackNavigation")
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.removeCallbacks(rest);
        if (web == null) return;
        web.resumeTimers();
        web.onResume();
        tell("awake", "");
        tellState();
    }

    private void stopTimers() {
        if (web != null) web.pauseTimers();
    }

    @Override
    protected void onPause() {
        if (held != null) held.disable();
        if (web != null) {
            tell("asleep", "");
            web.onPause();
            handler.postDelayed(rest, REST_AFTER_MS);
        }
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) hideBars();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level != TRIM_MEMORY_UI_HIDDEN && level >= TRIM_MEMORY_RUNNING_LOW) tell("shortOfMemory", "");
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(rest);
        unregisterReceiver(saverChanged);
        if (Build.VERSION.SDK_INT >= 29 && heatListener != null) {
            getSystemService(PowerManager.class).removeThermalStatusListener((PowerManager.OnThermalStatusChangedListener) heatListener);
        }
        if (web != null) {
            // Timers are shared by every web view of the app, also the next one.
            web.resumeTimers();
            frame.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private void tellState() {
        try {
            JSONObject o = new JSONObject();
            Phone.state(this, o);
            tell("state", o.toString());
        } catch (JSONException e) {
            Log.w(TAG, e);
        }
    }

    String facts() {
        try {
            return Phone.facts(this).put("crashed", crashed).toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    // The screen -----------------------------------------------------------------------------------

    @SuppressWarnings("deprecation")
    private void fillTheScreen() {
        Window w = getWindow();
        WindowManager.LayoutParams p = w.getAttributes();
        // The game draws at most 60 pictures a second: a screen that runs at 120 Hz for it only warms the phone.
        p.preferredRefreshRate = 60;
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        } else if (Build.VERSION.SDK_INT >= 28) {
            p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        w.setAttributes(p);
        hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getDecorView().getWindowInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    /** Tells the page how far the camera hole, the notch and any bars reach in, so that no button is under them. */
    private void keepClearOf(WindowInsets insets) {
        int left = 0;
        int top = 0;
        int right = 0;
        int bottom = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            Insets i = insets.getInsets(WindowInsets.Type.displayCutout() | WindowInsets.Type.systemBars());
            left = i.left;
            top = i.top;
            right = i.right;
            bottom = i.bottom;
        } else if (Build.VERSION.SDK_INT >= 28) {
            DisplayCutout c = insets.getDisplayCutout();
            if (c != null) {
                left = c.getSafeInsetLeft();
                top = c.getSafeInsetTop();
                right = c.getSafeInsetRight();
                bottom = c.getSafeInsetBottom();
            }
        }
        float d = getResources().getDisplayMetrics().density;
        safeArea = String.format(Locale.ROOT, "{\"top\":%.1f,\"right\":%.1f,\"bottom\":%.1f,\"left\":%.1f}", top / d, right / d, bottom / d, left / d);
        sendSafeArea();
    }

    private void sendSafeArea() {
        if (!safeArea.isEmpty()) tell("safeArea", safeArea);
    }

    // What the game asks for -----------------------------------------------------------------------

    /** While the game is played the screen stays on, and a swipe from the edge steers instead of going back. */
    void playing(boolean on) {
        playing = on;
        frame.setKeepScreenOn(on);
        claimEdges();
    }

    /** On its side either way round, also with the phone's rotation lock on; otherwise as the player holds it. */
    void turn(boolean sideways) {
        if (held != null) held.disable();
        if (sideways) {
            wasUpright = getResources().getConfiguration().orientation == Configuration.ORIENTATION_PORTRAIT;
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            return;
        }
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
        if (!wasUpright) return;
        // Lying flat, the phone cannot tell which way it is held, and the menu would stay on its side.
        if (held == null) held = new OrientationEventListener(this) {
            @Override
            public void onOrientationChanged(int degrees) {
                boolean flat = degrees == ORIENTATION_UNKNOWN;
                setRequestedOrientation(flat ? ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
                if (!flat) disable();
            }
        };
        if (held.canDetectOrientation()) held.enable();
    }

    private void claimEdges() {
        if (Build.VERSION.SDK_INT < 29) return;
        frame.setSystemGestureExclusionRects(playing ? Collections.singletonList(new Rect(0, 0, frame.getWidth(), frame.getHeight())) : Collections.emptyList());
    }

    /** On a phone that has it, a speed it can keep up when warm, instead of fast and then stuttering. */
    private void steady(boolean on) {
        if (getSystemService(PowerManager.class).isSustainedPerformanceModeSupported()) getWindow().setSustainedPerformanceMode(on);
    }

    boolean openOutside(String address) {
        Uri url = Uri.parse(address);
        Intent go;
        if ("https".equals(url.getScheme())) go = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE);
        else if ("mailto".equals(url.getScheme())) go = new Intent(Intent.ACTION_SENDTO, url);
        else return false;
        try {
            startActivity(go.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            return true;
        } catch (ActivityNotFoundException e) {
            return false;
        }
    }

    void saveFile(String name, String type, byte[] bytes) {
        keeping = bytes;
        Intent ask = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(ask, KEEP_FILE);
        } catch (ActivityNotFoundException e) {
            keeping = null;
            Toast.makeText(this, R.string.not_saved, Toast.LENGTH_LONG).show();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri at = result == RESULT_OK && data != null ? data.getData() : null;
        if (request == PICK_FILE && picking != null) {
            picking.onReceiveValue(at == null ? null : new Uri[] {at});
            picking = null;
        } else if (request == KEEP_FILE && keeping != null) {
            byte[] bytes = keeping;
            keeping = null;
            if (at != null) write(at, bytes);
        }
    }

    private void write(Uri at, byte[] bytes) {
        new Thread(() -> {
            int said = R.string.saved;
            try (OutputStream out = getContentResolver().openOutputStream(at)) {
                if (out == null) throw new IOException("no stream");
                out.write(bytes);
            } catch (IOException | SecurityException e) {
                Log.w(TAG, e);
                said = R.string.not_saved;
            }
            int text = said;
            runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_SHORT).show());
        }).start();
    }

    private void showPrivacy() {
        WebView page = new WebView(this);
        page.setBackgroundColor(getColor(R.color.ink));
        AlertDialog box = new AlertDialog.Builder(this).setView(page).setPositiveButton(R.string.privacy_close, null).create();
        page.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return files.answer(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (AssetServer.HOST.equals(request.getUrl().getHost())) box.dismiss();
                else openOutside(request.getUrl().toString());
                return true;
            }
        });
        box.setOnDismissListener(d -> {
            page.destroy();
            hideBars();
        });
        page.loadUrl("https://" + AssetServer.HOST + "/privacy.html");
        box.show();
    }

    // The web view that Android comes with ---------------------------------------------------------

    private static int webViewVersion() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        if (p == null || p.versionName == null) return 0;
        try {
            return Integer.parseInt(p.versionName.split("\\.")[0]);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private void askForUpdate() {
        PackageInfo p = WebView.getCurrentWebViewPackage();
        String id = p != null ? p.packageName : "com.google.android.webview";
        new AlertDialog.Builder(this)
                .setTitle(R.string.old_webview_title)
                .setMessage(R.string.old_webview_text)
                .setPositiveButton(R.string.old_webview_update, (d, w) -> {
                    openOutside("https://play.google.com/store/apps/details?id=" + id);
                    finish();
                })
                .setNegativeButton(R.string.old_webview_anyway, (d, w) -> openGame())
                .setOnCancelListener(d -> finish())
                .show();
    }
}
