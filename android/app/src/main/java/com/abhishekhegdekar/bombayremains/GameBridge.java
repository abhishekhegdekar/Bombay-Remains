package com.abhishekhegdekar.bombayremains;

import android.content.SharedPreferences;
import android.util.Base64;
import android.webkit.JavascriptInterface;

/**
 * What the game can ask of Android. The page knows this as BombayApp (src/platform/nativeApp.ts). Only
 * the game's own page is ever opened in the web view, so nobody else can call it. Calls come in on a
 * thread of their own.
 */
final class GameBridge {
    private final MainActivity app;
    private final SharedPreferences saves;

    GameBridge(MainActivity app, SharedPreferences saves) {
        this.app = app;
        this.saves = saves;
    }

    @JavascriptInterface
    public String facts() {
        return app.facts();
    }

    /** The saves are kept by the app itself, so clearing the web view's data or updating it can't lose them. */
    @JavascriptInterface
    public String getSave(String key) {
        return saves.getString(key, null);
    }

    @JavascriptInterface
    public void putSave(String key, String value) {
        saves.edit().putString(key, value).apply();
    }

    @JavascriptInterface
    public void removeSave(String key) {
        saves.edit().remove(key).apply();
    }

    /** On through play, scenes and films. */
    @JavascriptInterface
    public void keepScreenOn(boolean on) {
        app.runOnUiThread(() -> app.playing(on));
    }

    /** Story Mode is played with the screen on its side. False when this window can't be turned, as in split screen. */
    @JavascriptInterface
    public boolean turn(boolean sideways) {
        app.runOnUiThread(() -> app.turn(sideways));
        return !app.isInMultiWindowMode();
    }

    @JavascriptInterface
    public boolean open(String url) {
        return app.openOutside(url);
    }

    /** Asks the player where to keep a file, and writes it there. */
    @JavascriptInterface
    public void saveFile(String name, String type, String base64) {
        byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
        app.runOnUiThread(() -> app.saveFile(name, type, bytes));
    }

    /** Shakes the controller: `strong` is the heavy motor, `weak` the light one, both 0 to 1. False when it has none. */
    @JavascriptInterface
    public boolean rumble(int ms, double strong, double weak) {
        return Rumble.play(ms, strong, weak);
    }

    @JavascriptInterface
    public boolean canRumble() {
        return Rumble.available();
    }

    @JavascriptInterface
    public void exit() {
        app.runOnUiThread(app::finishAndRemoveTask);
    }
}
