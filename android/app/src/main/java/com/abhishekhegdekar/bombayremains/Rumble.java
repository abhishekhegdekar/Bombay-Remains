package com.abhishekhegdekar.bombayremains;

import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.InputDevice;

/** The motors in a controller, which Android's web view does not reach by itself. */
final class Rumble {
    private Rumble() {}

    static boolean available() {
        InputDevice pad = pad();
        if (pad == null) return false;
        if (Build.VERSION.SDK_INT >= 31) return pad.getVibratorManager().getVibratorIds().length > 0;
        return pad.getVibrator().hasVibrator();
    }

    static boolean play(int ms, double strong, double weak) {
        InputDevice pad = pad();
        if (pad == null) return false;
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager motors = pad.getVibratorManager();
            int[] ids = motors.getVibratorIds();
            if (ids.length == 0) return false;
            if (ids.length == 1) return shake(motors.getVibrator(ids[0]), ms, Math.max(strong, weak));
            boolean heavy = shake(motors.getVibrator(ids[0]), ms, strong);
            boolean light = shake(motors.getVibrator(ids[1]), ms, weak);
            return heavy || light;
        }
        return shake(pad.getVibrator(), ms, Math.max(strong, weak));
    }

    private static boolean shake(Vibrator motor, int ms, double power) {
        if (!motor.hasVibrator()) return false;
        int level = (int) Math.round(Math.min(1, Math.max(0, power)) * 255);
        if (level == 0 || ms <= 0) {
            motor.cancel();
            return true;
        }
        motor.vibrate(VibrationEffect.createOneShot(Math.min(ms, 5000), motor.hasAmplitudeControl() ? level : VibrationEffect.DEFAULT_AMPLITUDE));
        return true;
    }

    private static InputDevice pad() {
        for (int id : InputDevice.getDeviceIds()) {
            InputDevice d = InputDevice.getDevice(id);
            if (d != null && !d.isVirtual() && d.supportsSource(InputDevice.SOURCE_GAMEPAD)) return d;
        }
        return null;
    }
}
