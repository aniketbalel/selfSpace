package com.taskchat.app;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableArray;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.util.ArrayList;
import java.util.List;

public class TaskChatNativeModule extends ReactContextBaseJavaModule {
    public static final String EVENT_SHARE_RECEIVED = "TaskChatShareReceived";
    private static volatile ReactApplicationContext activeContext = null;

    public TaskChatNativeModule(ReactApplicationContext reactContext) {
        super(reactContext);
        activeContext = reactContext;
    }

    @Override
    public String getName() {
        return "TaskChatNative";
    }

    @Override
    public void invalidate() {
        if (activeContext == getReactApplicationContext()) {
            activeContext = null;
        }
        super.invalidate();
    }

    public static void emitShareEvent(String jsonPayload) {
        ReactApplicationContext ctx = activeContext;
        if (ctx != null && ctx.hasActiveReactInstance() && jsonPayload != null) {
            try {
                ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                        .emit(EVENT_SHARE_RECEIVED, jsonPayload);
            } catch (Exception ignored) {}
        }
    }

    @ReactMethod
    public void addListener(String eventName) {
        // Required for React Native NativeEventEmitter
    }

    @ReactMethod
    public void removeListeners(Integer count) {
        // Required for React Native NativeEventEmitter
    }

    @ReactMethod
    public void syncAlarms(String alarmsJson, Promise promise) {
        try {
            JSONArray arr = alarmsJson != null && !alarmsJson.isEmpty()
                    ? new JSONArray(alarmsJson)
                    : new JSONArray();
            AlarmStore.syncAlarms(getReactApplicationContext(), arr);
            promise.resolve(true);
        } catch (Exception err) {
            promise.reject("SYNC_ALARMS_ERROR", err.getMessage(), err);
        }
    }

    @ReactMethod
    public void cancelAllAlarms(Promise promise) {
        try {
            AlarmStore.cancelAllAlarms(getReactApplicationContext());
            promise.resolve(true);
        } catch (Exception err) {
            promise.reject("CANCEL_ALARMS_ERROR", err.getMessage(), err);
        }
    }

    @ReactMethod
    public void drainPendingActions(Promise promise) {
        try {
            JSONArray actions = AlarmStore.drainActions(getReactApplicationContext());
            promise.resolve(actions != null ? actions.toString() : "[]");
        } catch (Exception err) {
            promise.resolve("[]");
        }
    }

    @ReactMethod
    public void checkExactAlarmPermission(Promise promise) {
        try {
            boolean granted = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                AlarmManager am = (AlarmManager) getReactApplicationContext()
                        .getSystemService(Context.ALARM_SERVICE);
                granted = am != null && am.canScheduleExactAlarms();
            }
            promise.resolve(granted);
        } catch (Exception err) {
            promise.resolve(true);
        }
    }

    @ReactMethod
    public void openExactAlarmSettings(Promise promise) {
        Context ctx = getReactApplicationContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } else {
                openAppDetails(ctx);
            }
        } catch (Exception e) {
            openAppDetails(ctx);
        }
        promise.resolve(true);
    }

    @ReactMethod
    public void checkFullScreenIntentPermission(Promise promise) {
        try {
            boolean granted = true;
            if (Build.VERSION.SDK_INT >= 34) {
                NotificationManager nm = (NotificationManager) getReactApplicationContext()
                        .getSystemService(Context.NOTIFICATION_SERVICE);
                granted = nm != null && nm.canUseFullScreenIntent();
            }
            promise.resolve(granted);
        } catch (Exception err) {
            promise.resolve(true);
        }
    }

    @ReactMethod
    public void openFullScreenIntentSettings(Promise promise) {
        Context ctx = getReactApplicationContext();
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                Intent intent = new Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT");
                intent.setData(Uri.parse("package:" + ctx.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            } else {
                Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(intent);
            }
        } catch (Exception e) {
            openAppDetails(ctx);
        }
        promise.resolve(true);
    }

    private boolean isXiaomiFamily() {
        String m = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase() : "";
        String b = Build.BRAND != null ? Build.BRAND.toLowerCase() : "";
        return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco")
                || b.contains("xiaomi") || b.contains("redmi") || b.contains("poco");
    }

    @ReactMethod
    public void checkOverlayPermission(Promise promise) {
        try {
            boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.M
                    || Settings.canDrawOverlays(getReactApplicationContext());
            WritableMap map = Arguments.createMap();
            map.putBoolean("granted", granted);
            map.putBoolean("isXiaomiOem", isXiaomiFamily());
            promise.resolve(map);
        } catch (Exception err) {
            WritableMap map = Arguments.createMap();
            map.putBoolean("granted", true);
            map.putBoolean("isXiaomiOem", isXiaomiFamily());
            promise.resolve(map);
        }
    }

    @ReactMethod
    public void openOverlaySettings(Promise promise) {
        Context ctx = getReactApplicationContext();
        try {
            Intent intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            openAppDetails(ctx);
        }
        promise.resolve(true);
    }

    @ReactMethod
    public void openOemPopupSettings(Promise promise) {
        Context ctx = getReactApplicationContext();
        try {
            Intent intent = new Intent("miui.intent.action.APP_PERM_EDITOR");
            intent.setClassName(
                    "com.miui.securitycenter",
                    "com.miui.permcenter.permissions.PermissionsEditorActivity"
            );
            intent.putExtra("extra_pkgname", ctx.getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            openAppDetails(ctx);
        }
        promise.resolve(true);
    }

    @ReactMethod
    public void drainPendingShare(Promise promise) {
        try {
            promise.resolve(ShareIntentHelper.drainPendingShareJson());
        } catch (Exception err) {
            promise.resolve(null);
        }
    }

    @ReactMethod
    public void readSharedFile(String id, Promise promise) {
        try {
            JSONObject obj = ShareIntentHelper.readSharedFile(id);
            promise.resolve(obj.toString());
        } catch (Exception err) {
            promise.reject("READ_SHARED_FILE_ERROR", err.getMessage(), err);
        }
    }

    @ReactMethod
    public void discardSharedFiles(ReadableArray ids, Promise promise) {
        try {
            List<String> list = new ArrayList<>();
            if (ids != null) {
                for (int i = 0; i < ids.size(); i++) {
                    String item = ids.getString(i);
                    if (item != null && !item.isEmpty()) list.add(item);
                }
            }
            ShareIntentHelper.discardSharedFiles(list);
            promise.resolve(true);
        } catch (Exception err) {
            promise.resolve(false);
        }
    }

    @ReactMethod
    public void recognizeTextFromImage(String uriOrPath, Promise promise) {
        TextRecognizer recognizer = null;
        try {
            if (uriOrPath == null || uriOrPath.trim().isEmpty()) {
                JSONObject empty = new JSONObject();
                empty.put("text", "");
                promise.resolve(empty.toString());
                return;
            }
            String trimmed = uriOrPath.trim();
            Uri uri = (trimmed.startsWith("file://") || trimmed.startsWith("content://"))
                    ? Uri.parse(trimmed)
                    : Uri.fromFile(new File(trimmed));
            InputImage image = InputImage.fromFilePath(getReactApplicationContext(), uri);
            recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
            final TextRecognizer activeRecognizer = recognizer;
            activeRecognizer.process(image)
                    .addOnSuccessListener(visionText -> {
                        try {
                            activeRecognizer.close();
                        } catch (Exception ignored) {}
                        try {
                            JSONObject out = new JSONObject();
                            out.put("text", visionText != null && visionText.getText() != null
                                    ? visionText.getText()
                                    : "");
                            promise.resolve(out.toString());
                        } catch (Exception e) {
                            promise.resolve("{\"text\":\"\"}");
                        }
                    })
                    .addOnFailureListener(err -> {
                        try {
                            activeRecognizer.close();
                        } catch (Exception ignored) {}
                        promise.resolve("{\"text\":\"\"}");
                    });
        } catch (Exception err) {
            if (recognizer != null) {
                try {
                    recognizer.close();
                } catch (Exception ignored) {}
            }
            promise.resolve("{\"text\":\"\"}");
        }
    }

    private static final String[][] APP_ICON_ALIASES = new String[][]{
        {"emerald", "com.taskchat.app.MainActivityAliasEmerald"},
        {"midnight", "com.taskchat.app.MainActivityAliasMidnight"},
        {"ocean", "com.taskchat.app.MainActivityAliasOcean"},
        {"amber", "com.taskchat.app.MainActivityAliasAmber"},
        {"light", "com.taskchat.app.MainActivityAliasLight"},
    };

    @ReactMethod
    public void getAppIcon(Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            PackageManager pm = ctx.getPackageManager();
            for (String[] entry : APP_ICON_ALIASES) {
                ComponentName cn = new ComponentName(ctx.getPackageName(), entry[1]);
                int state = pm.getComponentEnabledSetting(cn);
                if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                    promise.resolve(entry[0]);
                    return;
                }
            }
            promise.resolve("emerald");
        } catch (Exception err) {
            promise.resolve("emerald");
        }
    }

    @ReactMethod
    public void setAppIcon(String presetId, Promise promise) {
        try {
            Context ctx = getReactApplicationContext();
            PackageManager pm = ctx.getPackageManager();
            String pkg = ctx.getPackageName();
            String targetId = presetId != null ? presetId.trim().toLowerCase() : "emerald";
            String targetClass = null;
            for (String[] entry : APP_ICON_ALIASES) {
                if (entry[0].equals(targetId)) {
                    targetClass = entry[1];
                    break;
                }
            }
            if (targetClass == null) {
                targetId = "emerald";
                targetClass = APP_ICON_ALIASES[0][1];
            }

            // Enable chosen alias FIRST so Android always has at least one active launcher entry
            ComponentName enableComp = new ComponentName(pkg, targetClass);
            pm.setComponentEnabledSetting(
                enableComp,
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            );

            for (String[] entry : APP_ICON_ALIASES) {
                if (!entry[0].equals(targetId)) {
                    ComponentName disableComp = new ComponentName(pkg, entry[1]);
                    pm.setComponentEnabledSetting(
                        disableComp,
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    );
                }
            }

            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("id", targetId);
            promise.resolve(out.toString());
        } catch (Exception err) {
            try {
                JSONObject out = new JSONObject();
                out.put("ok", false);
                out.put("reason", err.getMessage() != null ? err.getMessage() : "native_error");
                promise.resolve(out.toString());
            } catch (Exception e) {
                promise.resolve("{\"ok\":false,\"reason\":\"native_error\"}");
            }
        }
    }

    private void openAppDetails(Context ctx) {
        try {
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            fallback.setData(Uri.parse("package:" + ctx.getPackageName()));
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(fallback);
        } catch (Exception ignored) {}
    }
}
