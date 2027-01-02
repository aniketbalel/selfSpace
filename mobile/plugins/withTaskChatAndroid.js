const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  withMainActivity,
  withAppBuildGradle,
} = require('@expo/config-plugins');

const REQUIRED_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.USE_FULL_SCREEN_INTENT',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.VIBRATE',
  'android.permission.WAKE_LOCK',
  'android.permission.RECORD_AUDIO',
  'android.permission.MODIFY_AUDIO_SETTINGS',
  'android.permission.CAMERA',
];

const APP_ICON_ALIASES = [
  { id: 'emerald', name: '.MainActivityAliasEmerald', icon: 'ic_logo_emerald', enabled: true },
  { id: 'midnight', name: '.MainActivityAliasMidnight', icon: 'ic_logo_midnight', enabled: false },
  { id: 'ocean', name: '.MainActivityAliasOcean', icon: 'ic_logo_ocean', enabled: false },
  { id: 'amber', name: '.MainActivityAliasAmber', icon: 'ic_logo_amber', enabled: false },
  { id: 'light', name: '.MainActivityAliasLight', icon: 'ic_logo_light', enabled: false },
];

function ensureIntentFilter(activity, actionName, mimeType) {
  activity['intent-filter'] = activity['intent-filter'] || [];
  const exists = activity['intent-filter'].some((filter) => {
    const actions = (filter.action || []).map((a) => a.$?.['android:name']);
    const mimes = (filter.data || []).map((d) => d.$?.['android:mimeType']);
    return actions.includes(actionName) && mimes.includes(mimeType);
  });
  if (!exists) {
    activity['intent-filter'].push({
      action: [{ $: { 'android:name': actionName } }],
      category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
      data: [{ $: { 'android:mimeType': mimeType } }],
    });
  }
}

function withTaskChatManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    // 1. Permissions
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const existingPerms = new Set(
      manifest['uses-permission'].map((p) => p.$?.['android:name']).filter(Boolean)
    );
    for (const perm of REQUIRED_PERMISSIONS) {
      if (!existingPerms.has(perm)) {
        manifest['uses-permission'].push({ $: { 'android:name': perm } });
      }
    }

    const app = manifest.application?.[0];
    if (!app) return cfg;

    // Disable ADB/Cloud backup for security
    app.$['android:allowBackup'] = 'false';

    // Ensure tools namespace exists so we can safely merge ML Kit dependencies
    manifest.$ = manifest.$ || {};
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    // Ensure Google Play Services ML Kit downloads BOTH barcode_ui (expo-camera) and ocr models
    app['meta-data'] = app['meta-data'] || [];
    const existingMlkit = app['meta-data'].find(
      (m) => m.$?.['android:name'] === 'com.google.mlkit.vision.DEPENDENCIES'
    );
    if (existingMlkit) {
      const vals = new Set(
        String(existingMlkit.$?.['android:value'] || '')
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean)
      );
      vals.add('barcode_ui');
      vals.add('ocr');
      existingMlkit.$['android:value'] = Array.from(vals).join(',');
      existingMlkit.$['tools:replace'] = 'android:value';
    } else {
      app['meta-data'].push({
        $: {
          'android:name': 'com.google.mlkit.vision.DEPENDENCIES',
          'android:value': 'barcode_ui,ocr',
          'tools:replace': 'android:value',
        },
      });
    }

    // 2. MainActivity share intent filters & launchMode
    app.activity = app.activity || [];
    const mainActivity = app.activity.find(
      (a) =>
        a.$?.['android:name'] === '.MainActivity' ||
        a.$?.['android:name'] === 'com.taskchat.app.MainActivity'
    );
    if (mainActivity) {
      mainActivity.$['android:launchMode'] = 'singleTask';
      mainActivity.$['android:windowSoftInputMode'] = 'adjustResize';
      mainActivity.$['android:exported'] = 'true';
      // Move LAUNCHER intent-filter onto <activity-alias> entries so switching app icon works
      // without showing duplicate icons in the Android app drawer.
      if (Array.isArray(mainActivity['intent-filter'])) {
        mainActivity['intent-filter'] = mainActivity['intent-filter'].filter((filter) => {
          const actions = (filter.action || []).map((a) => a.$?.['android:name']);
          const categories = (filter.category || []).map((c) => c.$?.['android:name']);
          const isMainLauncher =
            actions.includes('android.intent.action.MAIN') &&
            categories.includes('android.intent.category.LAUNCHER');
          return !isMainLauncher;
        });
      }
      ensureIntentFilter(mainActivity, 'android.intent.action.SEND', 'text/plain');
      ensureIntentFilter(mainActivity, 'android.intent.action.SEND', 'image/*');
      ensureIntentFilter(mainActivity, 'android.intent.action.SEND_MULTIPLE', 'image/*');
    }

    // 2b. Switchable launcher icon aliases (device-only App Logo picker)
    app['activity-alias'] = app['activity-alias'] || [];
    const targetName = mainActivity?.$?.['android:name'] || '.MainActivity';
    for (const preset of APP_ICON_ALIASES) {
      const existingAlias = app['activity-alias'].find(
        (al) => al.$?.['android:name'] === preset.name
      );
      const aliasEntry = {
        $: {
          'android:name': preset.name,
          'android:enabled': preset.enabled ? 'true' : 'false',
          'android:exported': 'true',
          'android:icon': `@mipmap/${preset.icon}`,
          'android:roundIcon': `@mipmap/${preset.icon}`,
          'android:label': '@string/app_name',
          'android:targetActivity': targetName,
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
            category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
          },
        ],
      };
      if (existingAlias) {
        Object.assign(existingAlias, aliasEntry);
      } else {
        app['activity-alias'].push(aliasEntry);
      }
    }

    // 3. AlarmActivity (lock-screen full-screen alarm UI)
    const hasAlarmActivity = app.activity.some((a) => a.$?.['android:name'] === '.AlarmActivity');
    if (!hasAlarmActivity) {
      app.activity.push({
        $: {
          'android:name': '.AlarmActivity',
          'android:exported': 'false',
          'android:showWhenLocked': 'true',
          'android:turnScreenOn': 'true',
          'android:excludeFromRecents': 'true',
          'android:taskAffinity': 'com.taskchat.app.alarm',
          'android:launchMode': 'singleInstance',
          'android:theme': '@style/Theme.AppCompat.NoActionBar',
        },
      });
    }

    // 4. AlarmReceiver (exact alarm + boot reschedule)
    app.receiver = app.receiver || [];
    const hasAlarmReceiver = app.receiver.some((r) => r.$?.['android:name'] === '.AlarmReceiver');
    if (!hasAlarmReceiver) {
      app.receiver.push({
        $: {
          'android:name': '.AlarmReceiver',
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
              { $: { 'android:name': 'android.intent.action.QUICKBOOT_POWERON' } },
            ],
          },
        ],
      });
    }

    return cfg;
  });
}

function withTaskChatJavaFiles(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const srcDir = path.join(projectRoot, 'native-android');
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'taskchat',
        'app'
      );
      fs.mkdirSync(destDir, { recursive: true });
      const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.java'));
      for (const file of files) {
        fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
      }

      // Copy preset launcher icon PNGs into res/mipmap-xxxhdpi for <activity-alias> switcher
      const iconsSrcDir = path.join(projectRoot, 'assets', 'icons');
      const mipmapDestDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'res',
        'mipmap-xxxhdpi'
      );
      if (fs.existsSync(iconsSrcDir)) {
        fs.mkdirSync(mipmapDestDir, { recursive: true });
        for (const preset of APP_ICON_ALIASES) {
          const fileName = `${preset.icon}.png`;
          const from = path.join(iconsSrcDir, fileName);
          if (fs.existsSync(from)) {
            fs.copyFileSync(from, path.join(mipmapDestDir, fileName));
          }
        }
      }

      // Append R8/ProGuard keep rules for release builds
      const proguardPath = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro'
      );
      const keepBlock =
        '\n# TaskChat native modules, alarm receiver & activity\n' +
        '-keepattributes RuntimeVisibleAnnotations,Signature,InnerClasses\n' +
        '-keep class com.taskchat.app.** { *; }\n';
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        if (!current.includes('com.taskchat.app.**')) {
          fs.writeFileSync(proguardPath, current + keepBlock, 'utf8');
        }
      } else {
        fs.writeFileSync(proguardPath, keepBlock.trimStart(), 'utf8');
      }

      return cfg;
    },
  ]);
}

function withTaskChatMainApplication(config) {
  return withMainApplication(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (contents.includes('TaskChatNativePackage')) return cfg;

    if (cfg.modResults.language === 'kt') {
      if (contents.includes('PackageList(this).packages.apply {')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          'PackageList(this).packages.apply {\n              add(TaskChatNativePackage())'
        );
      } else if (contents.includes('val packages = PackageList(this).packages')) {
        contents = contents.replace(
          'val packages = PackageList(this).packages',
          'val packages = PackageList(this).packages\n            packages.add(TaskChatNativePackage())'
        );
      }
    } else {
      if (contents.includes('return packages;')) {
        contents = contents.replace(
          'return packages;',
          'packages.add(new TaskChatNativePackage());\n      return packages;'
        );
      }
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
}

function withTaskChatMainActivity(config) {
  return withMainActivity(config, (cfg) => {
    let contents = cfg.modResults.contents;
    if (contents.includes('ShareIntentHelper.handleShareIntent')) return cfg;

    if (cfg.modResults.language === 'kt') {
      if (!contents.includes('import android.content.Intent')) {
        contents = contents.replace(
          'import android.os.Bundle',
          'import android.content.Intent\nimport android.os.Bundle'
        );
      }
      if (contents.includes('super.onCreate(null)')) {
        contents = contents.replace(
          'super.onCreate(null)',
          'super.onCreate(null)\n    ShareIntentHelper.handleShareIntent(this, intent)'
        );
      } else if (contents.includes('super.onCreate(savedInstanceState)')) {
        contents = contents.replace(
          'super.onCreate(savedInstanceState)',
          'super.onCreate(savedInstanceState)\n    ShareIntentHelper.handleShareIntent(this, intent)'
        );
      }
      if (!contents.includes('override fun onNewIntent(')) {
        const lastBrace = contents.lastIndexOf('}');
        if (lastBrace !== -1) {
          contents =
            contents.slice(0, lastBrace) +
            '\n  override fun onNewIntent(intent: Intent) {\n' +
            '    super.onNewIntent(intent)\n' +
            '    setIntent(intent)\n' +
            '    ShareIntentHelper.handleShareIntent(this, intent)\n' +
            '  }\n' +
            contents.slice(lastBrace);
        }
      }
    } else {
      if (!contents.includes('import android.content.Intent;')) {
        contents = contents.replace(
          'import android.os.Bundle;',
          'import android.content.Intent;\nimport android.os.Bundle;'
        );
      }
      contents = contents.replace(
        'super.onCreate(null);',
        'super.onCreate(null);\n    ShareIntentHelper.handleShareIntent(this, getIntent());'
      );
      if (!contents.includes('protected void onNewIntent(')) {
        const lastBrace = contents.lastIndexOf('}');
        if (lastBrace !== -1) {
          contents =
            contents.slice(0, lastBrace) +
            '\n  @Override\n' +
            '  public void onNewIntent(Intent intent) {\n' +
            '    super.onNewIntent(intent);\n' +
            '    setIntent(intent);\n' +
            '    ShareIntentHelper.handleShareIntent(this, intent);\n' +
            '  }\n' +
            contents.slice(lastBrace);
        }
      }
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
}

function withTaskChatBuildGradle(config) {
  return withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;

    // 1. Dynamic versionCode / versionName & optional release signing from CI env vars
    if (!contents.includes('ANDROID_VERSION_CODE')) {
      contents = contents.replace(
        /versionCode\s+\d+/,
        'versionCode ((System.getenv("ANDROID_VERSION_CODE") ?: "100").toInteger())'
      );
      contents = contents.replace(
        /versionName\s+["'][^"']+["']/,
        'versionName (System.getenv("ANDROID_VERSION_NAME") ?: "3.0.0")'
      );

      if (contents.includes('signingConfigs {') && !contents.includes('ANDROID_KEYSTORE_PATH')) {
        contents = contents.replace(
          /signingConfigs\s*\{/,
          `signingConfigs {\n        def tcKeystorePath = System.getenv("ANDROID_KEYSTORE_PATH")\n        if (tcKeystorePath) {\n            release {\n                storeFile file(tcKeystorePath)\n                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")\n                keyAlias System.getenv("ANDROID_KEY_ALIAS")\n                keyPassword System.getenv("ANDROID_KEY_PASSWORD")\n            }\n        }`
        );
        contents = contents.replace(
          /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
          '$1signingConfig (System.getenv("ANDROID_KEYSTORE_PATH") ? signingConfigs.release : signingConfigs.debug)'
        );
      }
    }

    // 2. Unbundled Google Play Services ML Kit Text Recognition (~260 KB) for on-device receipt OCR
    if (!contents.includes('play-services-mlkit-text-recognition')) {
      contents = contents.replace(
        /dependencies\s*\{/,
        'dependencies {\n    implementation("com.google.android.gms:play-services-mlkit-text-recognition:19.0.1")'
      );
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
}

module.exports = function withTaskChatAndroid(config) {
  config = withTaskChatManifest(config);
  config = withTaskChatJavaFiles(config);
  config = withTaskChatMainApplication(config);
  config = withTaskChatMainActivity(config);
  config = withTaskChatBuildGradle(config);
  return config;
};
