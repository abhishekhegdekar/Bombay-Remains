#!/usr/bin/env bash
# Starts a virtual phone and waits until it can be used: emulator.sh <api> <device> [how it draws]
set -euo pipefail
api=$1
device=$2
gpu=${3:-swangle_indirect}
bin="$ANDROID_HOME/cmdline-tools/latest/bin"
export PATH="$bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH"
export ANDROID_AVD_HOME="${ANDROID_AVD_HOME:-$HOME/.android/avd}"
mkdir -p "$ANDROID_AVD_HOME"
image="system-images;android-$api;google_apis;x86_64"
(yes 2> /dev/null || true) | sdkmanager --install emulator platform-tools "$image" > /tmp/sdk.log 2>&1 || { tail -20 /tmp/sdk.log; exit 1; }
avdmanager create avd --force --name play --package "$image" --device "$device" <<< no
printf 'hw.ramSize=4096\nhw.gpu.enabled=yes\nhw.keyboard=yes\ndisk.dataPartition.size=4G\n' >> "$ANDROID_AVD_HOME/play.avd/config.ini"
nohup emulator -avd play -no-window -no-audio -no-boot-anim -no-snapshot -gpu "$gpu" -cores 4 > /tmp/emulator.log 2>&1 &
timeout 600 adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 2; done' || { tail -40 /tmp/emulator.log; exit 1; }
# These phones draw on the processor: half the size each way is four times less to draw. The layout stays the same.
size=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | head -1)
density=$(adb shell wm density | grep -o '[0-9]*' | head -1)
if [ "$api" -ge 33 ]; then
  adb shell wm size "$((${size%x*} / 2))x$((${size#*x} / 2))"
  adb shell wm density "$((density / 2))"
fi
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell input keyevent 82
adb shell dumpsys package com.google.android.webview | grep -m1 versionName || true
