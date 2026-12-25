package com.abhishekhegdekar.bombayremains;

import android.app.ActivityManager;
import android.app.GameManager;
import android.content.Context;
import android.os.Build;
import android.os.PowerManager;

import org.json.JSONException;
import org.json.JSONObject;

/** What the game wants to know about the device to choose its graphics. It stays in the app. */
final class Phone {
    private Phone() {}

    static JSONObject facts(Context context) throws JSONException {
        JSONObject o = new JSONObject();
        ActivityManager.MemoryInfo memory = new ActivityManager.MemoryInfo();
        ActivityManager manager = context.getSystemService(ActivityManager.class);
        manager.getMemoryInfo(memory);
        o.put("version", BuildConfig.VERSION_NAME);
        o.put("api", Build.VERSION.SDK_INT);
        o.put("ramMb", memory.totalMem / (1024 * 1024));
        o.put("lowRam", manager.isLowRamDevice());
        // The year class of the device by Google's own tests (31 to 36), or 0 where the maker gives none.
        o.put("mediaClass", Build.VERSION.SDK_INT >= 31 ? Build.VERSION.MEDIA_PERFORMANCE_CLASS : 0);
        state(context, o);
        return o;
    }

    /** What changes while the game is open: heat, Battery Saver, the phone's game mode. */
    static void state(Context context, JSONObject o) throws JSONException {
        PowerManager power = context.getSystemService(PowerManager.class);
        o.put("saver", power.isPowerSaveMode());
        o.put("heat", Build.VERSION.SDK_INT >= 29 ? power.getCurrentThermalStatus() : 0);
        o.put("mode", mode(context));
    }

    private static String mode(Context context) {
        if (Build.VERSION.SDK_INT < 31) return "standard";
        GameManager games = context.getSystemService(GameManager.class);
        if (games == null) return "standard";
        switch (games.getGameMode()) {
            case GameManager.GAME_MODE_BATTERY:
                return "battery";
            case GameManager.GAME_MODE_PERFORMANCE:
                return "performance";
            default:
                return "standard";
        }
    }
}
