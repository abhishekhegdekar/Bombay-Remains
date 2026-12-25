#!/usr/bin/env bash
# Starts a virtual phone and waits until it can be used: emulator.sh <api> <device>
set -euo pipefail
api=$1
device=$2
bin="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
mkdir -p "$ANDROID_AVD_HOME"
image="system-images;android-$api;google_apis;x86_64"
(yes 2> /dev/null || true) | sdkmanager --install emulator platform-tools "$image" > /tmp/sdk.log 2>&1 || { tail -20 /tmp/sdk.log; exit 1; }
avdmanager create avd --force --name play --package "$image" --device "$device" <<< no
printf 'hw.ramSize=4096\nhw.gpu.enabled=yes\nhw.keyboard=yes\ndisk.dataPartition.size=4G\n' >> "$ANDROID_AVD_HOME/play.avd/config.ini"
nohup emulator -avd play -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -cores 4 > /tmp/emulator.log 2>&1 &
timeout 600 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { tail -40 /tmp/emulator.log; exit 1; }
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell input keyevent 82
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
