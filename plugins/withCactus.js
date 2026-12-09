const fs = require('fs');
const path = require('path');
const {
  withSettingsGradle,
  withAppBuildGradle,
  withMainApplication,
  withPodfile,
} = require('expo/config-plugins');

/**
 * Expo Config Plugin for Cactus Engine v2.2.2 local React Native bridge.
 * Keeps android/ and ios/ 100% CNG-managed without manual edits.
 */
function withCactus(config) {
  const projectRoot = config._internal?.projectRoot || process.cwd();
  const androidSo = path.join(
    projectRoot,
    'modules/cactus-native/android/src/main/jniLibs/arm64-v8a/libcactus_engine.so',
  );
  const iosFramework = path.join(
    projectRoot,
    'modules/cactus-native/ios/cactus-ios.xcframework',
  );

  if (!fs.existsSync(androidSo)) {
    console.warn(
      '[withCactus] Missing modules/cactus-native/android/src/main/jniLibs/arm64-v8a/libcactus_engine.so — run `cactus build --android` or scripts/setup-cactus-native before building Android native binary.',
    );
  }
  if (!fs.existsSync(iosFramework)) {
    console.warn(
      '[withCactus] Missing modules/cactus-native/ios/cactus-ios.xcframework — run `cactus build --apple` or scripts/setup-cactus-native before building iOS native binary.',
    );
  }

  config = withSettingsGradle(config, (cfg) => {
    const includeLine = "include ':cactus-native'";
    const dirLine =
      "project(':cactus-native').projectDir = new File(rootProject.projectDir, '../modules/cactus-native/android')";
    if (!cfg.modResults.contents.includes(includeLine)) {
      cfg.modResults.contents += `\n${includeLine}\n${dirLine}\n`;
    }
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    const depLine = "implementation project(':cactus-native')";
    if (!cfg.modResults.contents.includes(depLine)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    ${depLine}`,
      );
    }
    return cfg;
  });

  config = withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes('com.cactus.reactnative.CactusPackage')) {
      const pattern = /PackageList\((?:this|application)\)\.packages\.apply\s*\{/;
      if (!pattern.test(src)) {
        throw new Error(
          '[withCactus] Could not locate PackageList(...).packages.apply { in MainApplication.kt',
        );
      }
      src = src.replace(
        pattern,
        (match) => `${match}\n          add(com.cactus.reactnative.CactusPackage())`,
      );
    }
    cfg.modResults.contents = src;
    return cfg;
  });

  config = withPodfile(config, (cfg) => {
    if (fs.existsSync(iosFramework)) {
      const podLine = "pod 'CactusNative', :path => '../modules/cactus-native/ios'";
      if (!cfg.modResults.contents.includes("pod 'CactusNative'")) {
        cfg.modResults.contents = cfg.modResults.contents.replace(
          /use_expo_modules!/,
          `use_expo_modules!\n  ${podLine}`,
        );
      }
    }
    return cfg;
  });

  return config;
}

module.exports = withCactus;
