#!/usr/bin/env bash
set -euo pipefail

# Builds Cactus Engine v2.2.2 native binaries and installs them into modules/cactus-native/
ENGINE_DIR="${1:-../cactus-engine}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ ! -d "$ENGINE_DIR" ]; then
  echo "Cloning cactus-compute/engine (v2.2.2) into $ENGINE_DIR..."
  git clone --branch v2.2.2 --depth 1 https://github.com/cactus-compute/engine "$ENGINE_DIR"
fi

pushd "$ENGINE_DIR" >/dev/null
source ./setup

if [ -n "${ANDROID_NDK_HOME:-}" ] || [ -n "${ANDROID_HOME:-}" ]; then
  echo "Building libcactus_engine.so for Android (arm64-v8a)..."
  cactus build --android
  mkdir -p "$ROOT_DIR/modules/cactus-native/android/src/main/jniLibs/arm64-v8a"
  cp android/libcactus_engine.so "$ROOT_DIR/modules/cactus-native/android/src/main/jniLibs/arm64-v8a/libcactus_engine.so"
  echo "Copied libcactus_engine.so"
else
  echo "Skipping Android build (ANDROID_HOME / ANDROID_NDK_HOME not set)."
fi

if [[ "$(uname -s)" == "Darwin" ]]; then
  echo "Building cactus-ios.xcframework for Apple..."
  cactus build --apple
  rm -rf "$ROOT_DIR/modules/cactus-native/ios/cactus-ios.xcframework"
  cp -R apple/cactus-ios.xcframework "$ROOT_DIR/modules/cactus-native/ios/cactus-ios.xcframework"
  echo "Copied cactus-ios.xcframework"
fi

popd >/dev/null
echo "Done! Next run: npx expo prebuild --clean"
