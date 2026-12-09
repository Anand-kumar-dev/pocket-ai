param(
  [string]$EngineDir = "..\cactus-engine"
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot

Write-Host "Pocket AI — Cactus Engine v2.2.2 Native Setup (Windows)" -ForegroundColor Cyan

if (-not (Test-Path $EngineDir)) {
  Write-Host "Cloning cactus-compute/engine (v2.2.2) into $EngineDir..."
  git clone --branch v2.2.2 --depth 1 https://github.com/cactus-compute/engine $EngineDir
}

$AndroidNdk = $env:ANDROID_NDK_HOME
if (-not $AndroidNdk -and $env:ANDROID_HOME) {
  $NdkBase = Join-Path $env:ANDROID_HOME "ndk"
  if (Test-Path $NdkBase) {
    $AndroidNdk = Get-ChildItem $NdkBase | Sort-Object Name -Descending | Select-Object -First 1 -ExpandProperty FullName
  }
}

if (-not $AndroidNdk) {
  Write-Warning "ANDROID_NDK_HOME not found. Install Android Studio + NDK (or build on WSL/macOS/Linux with scripts/setup-cactus-native.sh), then copy libcactus_engine.so to:"
  Write-Host "  $RootDir\modules\cactus-native\android\src\main\jniLibs\arm64-v8a\libcactus_engine.so"
  exit 0
}

Write-Host "Found Android NDK at $AndroidNdk. Use Git Bash / WSL to run:"
Write-Host "  cd $EngineDir && source ./setup && cactus build --android"
Write-Host "Then copy android/libcactus_engine.so into modules/cactus-native/android/src/main/jniLibs/arm64-v8a/ and run:"
Write-Host "  npx expo prebuild --clean"
