import React, { useEffect, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  AlarmClock,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Bell,
  Bookmark,
  Cloud,
  Download,
  Fingerprint,
  HardDrive,
  Layers,
  Lock,
  Moon,
  NotebookPen,
  Palette,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react-native';
import { ThemedBottomSheet, ThemedConfirmModal } from './ThemedSheet';
import { useTaskChat } from '../context/TaskChatContext';
import { APP_VERSION } from '../lib/constants';
import {
  HUB_TAB_IDS,
  HUB_TABS_META,
  moveHubTabInOrder,
  normalizeDefaultHubTab,
  normalizeHubTabOrder,
} from '../lib/superFeatures';
import {
  checkExactAlarmStatus,
  checkFullScreenAlarmStatus,
  checkOverlayAlarmStatus,
  getNotificationPermissionStatus,
  openExactAlarmSettings,
  openFullScreenAlarmSettings,
  openOemPopupSettings,
  openOverlayAlarmSettings,
  requestNotificationPermission,
} from '../lib/nativeBridge';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenCloud: () => void;
  onOpenStorage: () => void;
  onOpenWallpaper: () => void;
}

export function SettingsModal({
  visible,
  onClose,
  onOpenCloud,
  onOpenStorage,
  onOpenWallpaper,
}: SettingsModalProps) {
  const {
    palette,
    isLight,
    isCloud,
    authRecord,
    stickers,
    defaultRemindType,
    hubTabOrder,
    defaultHubTab,
    saveHubNavPrefs,
    defaultCurrency,
    saveDefaultCurrency,
    biometricEnabled,
    setBiometricEnabled,
    setThemeMode,
    setDefaultRemindType,
    setPasswordLock,
    changePasswordLock,
    removePasswordLock,
    lockAppNow,
    deleteSticker,
    getRawExportData,
    importRawBackup,
    clearAllLocalData,
    toast,
  } = useTaskChat();

  const [notifStatus, setNotifStatus] = useState('undetermined');
  const [exactOk, setExactOk] = useState(true);
  const [fullScreenOk, setFullScreenOk] = useState(true);
  const [overlayInfo, setOverlayInfo] = useState({ granted: true, isXiaomiOem: false });

  const [pwOpen, setPwOpen] = useState(false);
  const [username, setUsername] = useState(authRecord?.username || 'admin');
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [hint, setHint] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);

  const customStickers = stickers.filter((s) => !s.is_builtin);

  async function refreshPermissions() {
    const [ns, ex, fs, ov] = await Promise.all([
      getNotificationPermissionStatus(),
      checkExactAlarmStatus(),
      checkFullScreenAlarmStatus(),
      checkOverlayAlarmStatus(),
    ]);
    setNotifStatus(ns);
    setExactOk(ex);
    setFullScreenOk(fs);
    setOverlayInfo(ov);
  }

  useEffect(() => {
    if (!visible) return;
    refreshPermissions();
    setUsername(authRecord?.username || 'admin');
    setHint(authRecord?.hint || '');
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermissions();
    });
    return () => sub.remove();
  }, [visible, authRecord?.username, authRecord?.hint]);

  async function handleExport() {
    try {
      const data = await getRawExportData();
      const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}selfspace-backup.json`;
      await FileSystem.writeAsStringAsync(dest, JSON.stringify(data, null, 2));
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(dest, { mimeType: 'application/json' });
      } else {
        toast('Backup exported to cache');
      }
    } catch (err: any) {
      toast(String(err?.message || 'Export failed'));
    }
  }

  async function handleImport() {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
      const parsed = JSON.parse(content);
      await importRawBackup(parsed);
      toast('Backup imported');
    } catch (err: any) {
      toast(String(err?.message || 'Import failed'));
    }
  }

  async function handleSavePassword() {
    if (newPw.length < 6) {
      toast('Password must be at least 6 characters');
      return;
    }
    if (newPw !== confirmPw) {
      toast('Passwords do not match');
      return;
    }
    setPwBusy(true);
    try {
      if (authRecord?.password_hash) {
        await changePasswordLock({ currentPassword: currentPw, newPassword: newPw, hint });
      } else {
        await setPasswordLock({
          username: username.trim() || 'admin',
          password: newPw,
          hint,
        });
      }
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setHint('');
      setPwOpen(false);
    } catch (err: any) {
      toast(String(err?.message || 'Password update failed'));
    } finally {
      setPwBusy(false);
    }
  }

  async function handleRemovePassword() {
    setPwBusy(true);
    try {
      await removePasswordLock(currentPw);
      setCurrentPw('');
      setNewPw('');
      setPwOpen(false);
    } catch (err: any) {
      toast(String(err?.message || 'Failed to remove password'));
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <>
      <ThemedBottomSheet
        visible={visible}
        palette={palette}
        onClose={onClose}
        title="Settings"
        maxHeightClass="max-h-[92%]"
        headerRight={
          <Pressable onPress={onClose} hitSlop={8}>
            <X size={20} color={palette.textSecondary} />
          </Pressable>
        }
      >
        <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
            {/* Quick shortcuts */}
            <View className="gap-2 mb-4">
              <Pressable
                onPress={() => {
                  onClose();
                  onOpenCloud();
                }}
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="flex-row items-center justify-between p-3.5 rounded-2xl"
              >
                <View className="flex-row items-center gap-3">
                  <Cloud size={19} color={palette.accent} />
                  <View>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                      Cloud Sync (Supabase)
                    </Text>
                    <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                      {isCloud ? 'Connected — tap to manage or pair QR' : 'Local mode — connect your DB'}
                    </Text>
                  </View>
                </View>
              </Pressable>

              <View
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="flex-row items-center justify-between p-3.5 rounded-2xl"
              >
                <Pressable
                  onPress={() => {
                    onClose();
                    onOpenWallpaper();
                  }}
                  className="flex-row items-center gap-3 flex-1 pr-2"
                >
                  <Palette size={19} color="#8b5cf6" />
                  <View className="flex-1">
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                      Theme & Chat Wallpaper
                    </Text>
                    <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                      Dark/Light mode, presets & custom gallery photo
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => setThemeMode(isLight ? 'dark' : 'light')}
                  style={{ backgroundColor: palette.bgActive }}
                  className="p-2 rounded-full"
                  accessibilityLabel={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
                >
                  {isLight ? (
                    <Moon size={16} color={palette.textPrimary} />
                  ) : (
                    <Sun size={16} color="#fcd34d" />
                  )}
                </Pressable>
              </View>

              <Pressable
                onPress={() => {
                  onClose();
                  onOpenStorage();
                }}
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="flex-row items-center gap-3 p-3.5 rounded-2xl"
              >
                <HardDrive size={19} color="#0ea5e9" />
                <View>
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                    Storage Analyzer
                  </Text>
                  <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                    Inspect voice notes & clean large attachments
                  </Text>
                </View>
              </Pressable>

              {/* Default Currency (moved out of Spend) */}
              <View
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="p-3.5 rounded-2xl gap-2.5"
              >
                <View>
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                    Default Currency
                  </Text>
                  <Text style={{ color: palette.textSecondary }} className="text-[11px] mt-0.5">
                    Used across Spend, Stats, Accounts &amp; Excel/CSV imports
                  </Text>
                </View>
                <View className="flex-row gap-2">
                  {(
                    [
                      { sym: '₹', name: 'INR' },
                      { sym: '$', name: 'USD' },
                      { sym: '€', name: 'EUR' },
                    ] as const
                  ).map(({ sym, name }) => {
                    const active = defaultCurrency === sym;
                    return (
                      <Pressable
                        key={sym}
                        onPress={() => saveDefaultCurrency(sym)}
                        style={{
                          backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgApp,
                          borderColor: active ? palette.fgEmerald : palette.borderSubtle,
                          borderWidth: 1,
                          flex: 1,
                        }}
                        className="py-2.5 rounded-xl flex-row items-center justify-center gap-1.5"
                      >
                        <Text
                          style={{ color: active ? palette.fgEmerald : palette.textPrimary }}
                          className="text-base font-bold"
                        >
                          {sym}
                        </Text>
                        <Text
                          style={{ color: active ? palette.fgEmerald : palette.textSecondary }}
                          className="text-xs font-bold"
                        >
                          {name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Navigation & Startup Tab */}
              {(() => {
                const orderedTabs = normalizeHubTabOrder(hubTabOrder);
                const normDefault = normalizeDefaultHubTab(defaultHubTab);
                const isDefaultOrder = orderedTabs.every((id, i) => id === HUB_TAB_IDS[i]);
                return (
                  <View
                    style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                    className="p-3.5 rounded-2xl gap-2.5"
                  >
                    <View className="flex-row items-start justify-between gap-2">
                      <View className="flex-1">
                        <View className="flex-row items-center gap-1.5">
                          <ArrowLeftRight size={15} color={palette.fgEmerald} />
                          <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                            Navigation &amp; Startup Tab
                          </Text>
                        </View>
                        <Text style={{ color: palette.textSecondary }} className="text-[11px] mt-0.5">
                          Reorder top tabs and pick which screen opens first
                        </Text>
                      </View>
                      {!isDefaultOrder || normDefault !== 'auto' ? (
                        <Pressable
                          onPress={() =>
                            saveHubNavPrefs({ hubTabOrder: [...HUB_TAB_IDS], defaultHubTab: 'auto' })
                          }
                          style={{ backgroundColor: palette.bgActive }}
                          className="flex-row items-center gap-1 px-2 py-1 rounded-lg"
                        >
                          <RotateCcw size={11} color={palette.textSecondary} />
                          <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                            Reset
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>

                    <View className="gap-1.5">
                      {orderedTabs.map((id, idx) => {
                        const meta = HUB_TABS_META[id];
                        const Icon = id === 'chats' ? NotebookPen : id === 'saves' ? Bookmark : Wallet;
                        const iconColor =
                          id === 'chats' ? palette.fgEmerald : id === 'saves' ? palette.fgSky : '#F59E0B';
                        return (
                          <View
                            key={id}
                            style={{
                              backgroundColor: palette.bgApp,
                              borderColor: palette.borderSubtle,
                              borderWidth: 1,
                            }}
                            className="flex-row items-center justify-between px-2.5 py-2 rounded-xl gap-2"
                          >
                            <View className="flex-row items-center gap-2 flex-1 min-w-0">
                              <Text
                                style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                                className="text-[11px] font-bold w-4"
                              >
                                {idx + 1}.
                              </Text>
                              <Icon size={15} color={iconColor} />
                              <View className="flex-1 min-w-0">
                                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                                  {meta.label}
                                </Text>
                                <Text
                                  style={{ color: palette.textMuted }}
                                  className="text-[10px]"
                                  numberOfLines={1}
                                >
                                  {meta.shortDesc}
                                </Text>
                              </View>
                            </View>
                            <View className="flex-row items-center gap-1">
                              <Pressable
                                disabled={idx === 0}
                                onPress={() =>
                                  saveHubNavPrefs({
                                    hubTabOrder: moveHubTabInOrder(orderedTabs, id, -1),
                                  })
                                }
                                accessibilityLabel={`Move ${meta.label} up`}
                                style={{
                                  backgroundColor: isLight ? '#E3EAE3' : '#242C27',
                                  opacity: idx === 0 ? 0.25 : 1,
                                }}
                                className="p-1.5 rounded-lg"
                              >
                                <ArrowUp size={13} color={palette.textPrimary} />
                              </Pressable>
                              <Pressable
                                disabled={idx === orderedTabs.length - 1}
                                onPress={() =>
                                  saveHubNavPrefs({
                                    hubTabOrder: moveHubTabInOrder(orderedTabs, id, 1),
                                  })
                                }
                                accessibilityLabel={`Move ${meta.label} down`}
                                style={{
                                  backgroundColor: isLight ? '#E3EAE3' : '#242C27',
                                  opacity: idx === orderedTabs.length - 1 ? 0.25 : 1,
                                }}
                                className="p-1.5 rounded-lg"
                              >
                                <ArrowDown size={13} color={palette.textPrimary} />
                              </Pressable>
                            </View>
                          </View>
                        );
                      })}
                    </View>

                    <View className="gap-1.5 pt-0.5">
                      <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                        Open First When SelfSpace Starts
                      </Text>
                      <View className="flex-row flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'auto', label: `1st Tab (${HUB_TABS_META[orderedTabs[0]].label})` },
                            { id: 'chats', label: 'Notes' },
                            { id: 'saves', label: 'Saves' },
                            { id: 'spend', label: 'Spend' },
                          ] as const
                        ).map((opt) => {
                          const active = normDefault === opt.id;
                          return (
                            <Pressable
                              key={opt.id}
                              onPress={() => saveHubNavPrefs({ defaultHubTab: opt.id })}
                              style={{
                                backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgApp,
                                borderColor: active ? palette.fgEmerald : palette.borderSubtle,
                                borderWidth: 1,
                              }}
                              className="px-2.5 py-1.5 rounded-xl"
                            >
                              <Text
                                style={{ color: active ? palette.fgEmerald : palette.textSecondary }}
                                className="text-[11px] font-semibold"
                              >
                                {opt.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  </View>
                );
              })()}
            </View>

            {/* Default Reminder Mode */}
            <Text style={{ color: palette.textSecondary }} className="text-xs font-bold uppercase mb-2">
              Default Reminder Alert
            </Text>
            <View className="flex-row gap-2 mb-4">
              {(
                [
                  { id: 'alarm', label: 'Lock Alarm' },
                  { id: 'notification', label: 'Notification' },
                  { id: 'in_app', label: 'In-App Only' },
                ] as const
              ).map((opt) => (
                <Pressable
                  key={opt.id}
                  onPress={() => setDefaultRemindType(opt.id)}
                  style={{
                    backgroundColor:
                      defaultRemindType === opt.id ? 'rgba(16,185,129,0.2)' : palette.bgHeader,
                    borderColor:
                      defaultRemindType === opt.id ? palette.accent : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-1 py-2.5 rounded-xl items-center"
                >
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Android Alarm Permissions */}
            <Text style={{ color: palette.textSecondary }} className="text-xs font-bold uppercase mb-2">
              Android Alarm & Notification Access
            </Text>
            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-2xl p-3 gap-2.5 mb-4"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Bell size={16} color={notifStatus === 'granted' ? '#10b981' : '#f59e0b'} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    Notifications ({notifStatus})
                  </Text>
                </View>
                <Pressable
                  onPress={async () => {
                    await requestNotificationPermission();
                    refreshPermissions();
                  }}
                  style={{ backgroundColor: palette.bgActive }}
                  className="px-3 py-1 rounded-lg"
                >
                  <Text style={{ color: palette.accent }} className="text-[11px] font-bold">
                    {notifStatus === 'granted' ? 'Check' : 'Allow'}
                  </Text>
                </Pressable>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <AlarmClock size={16} color={exactOk ? '#10b981' : '#f59e0b'} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    Exact Alarms ({exactOk ? 'Granted' : 'Needs access'})
                  </Text>
                </View>
                <Pressable
                  onPress={openExactAlarmSettings}
                  style={{ backgroundColor: palette.bgActive }}
                  className="px-3 py-1 rounded-lg"
                >
                  <Text style={{ color: palette.accent }} className="text-[11px] font-bold">
                    Open
                  </Text>
                </Pressable>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Shield size={16} color={fullScreenOk ? '#10b981' : '#f59e0b'} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    Full-Screen Lock Alarm ({fullScreenOk ? 'Ready' : 'Open'})
                  </Text>
                </View>
                <Pressable
                  onPress={openFullScreenAlarmSettings}
                  style={{ backgroundColor: palette.bgActive }}
                  className="px-3 py-1 rounded-lg"
                >
                  <Text style={{ color: palette.accent }} className="text-[11px] font-bold">
                    Open
                  </Text>
                </Pressable>
              </View>

              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Layers size={16} color={overlayInfo.granted ? '#10b981' : '#f59e0b'} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    Display Over Other Apps ({overlayInfo.granted ? 'Granted' : 'Optional'})
                  </Text>
                </View>
                <Pressable
                  onPress={openOverlayAlarmSettings}
                  style={{ backgroundColor: palette.bgActive }}
                  className="px-3 py-1 rounded-lg"
                >
                  <Text style={{ color: palette.accent }} className="text-[11px] font-bold">
                    Open
                  </Text>
                </Pressable>
              </View>

              {overlayInfo.isXiaomiOem ? (
                <Pressable
                  onPress={openOemPopupSettings}
                  className="py-2 rounded-lg bg-amber-500/15 items-center"
                >
                  <Text style={{ color: palette.fgAmber }} className="text-[11px] font-bold">
                    Xiaomi/Redmi/POCO: Allow Background Pop-up
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {/* Password Lock */}
            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-2xl p-3 mb-4"
            >
              <Pressable
                onPress={() => setPwOpen((v) => !v)}
                className="flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-2.5 flex-1">
                  <Lock size={17} color={authRecord?.password_hash ? '#10b981' : palette.textSecondary} />
                  <View>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                      Password Lock
                    </Text>
                    <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                      {authRecord?.password_hash ? 'Enabled (PBKDF2-SHA256)' : 'Not set — tap to enable'}
                    </Text>
                  </View>
                </View>
                {authRecord?.password_hash ? (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation?.();
                      onClose();
                      lockAppNow();
                    }}
                    style={{ backgroundColor: palette.bgActive }}
                    className="px-3 py-1.5 rounded-lg flex-row items-center gap-1"
                  >
                    <Lock size={12} color={palette.fgAmber} />
                    <Text style={{ color: palette.fgAmber }} className="text-[11px] font-bold">
                      Lock Now
                    </Text>
                  </Pressable>
                ) : null}
              </Pressable>

              {pwOpen ? (
                <View className="mt-3 gap-2">
                  {authRecord?.password_hash ? (
                    <>
                      <TextInput
                        value={currentPw}
                        onChangeText={setCurrentPw}
                        secureTextEntry
                        placeholder="Current password"
                        placeholderTextColor={palette.textMuted}
                        style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                        className="rounded-xl px-3 py-2.5 text-sm"
                      />
                      <TextInput
                        value={username}
                        onChangeText={setUsername}
                        autoCapitalize="none"
                        placeholder="Username"
                        placeholderTextColor={palette.textMuted}
                        style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                        className="rounded-xl px-3 py-2.5 text-sm"
                      />
                    </>
                  ) : (
                    <TextInput
                      value={username}
                      onChangeText={setUsername}
                      autoCapitalize="none"
                      placeholder="Username (optional, default: admin)"
                      placeholderTextColor={palette.textMuted}
                      style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                      className="rounded-xl px-3 py-2.5 text-sm"
                    />
                  )}
                  <TextInput
                    value={newPw}
                    onChangeText={setNewPw}
                    secureTextEntry
                    placeholder="New password (min 6 chars)"
                    placeholderTextColor={palette.textMuted}
                    style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                    className="rounded-xl px-3 py-2.5 text-sm"
                  />
                  <TextInput
                    value={confirmPw}
                    onChangeText={setConfirmPw}
                    secureTextEntry
                    placeholder="Confirm new password"
                    placeholderTextColor={palette.textMuted}
                    style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                    className="rounded-xl px-3 py-2.5 text-sm"
                  />
                  <TextInput
                    value={hint}
                    onChangeText={setHint}
                    placeholder="Hint (optional)"
                    placeholderTextColor={palette.textMuted}
                    style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                    className="rounded-xl px-3 py-2.5 text-sm"
                  />
                  <View className="flex-row gap-2">
                    <Pressable
                      onPress={handleSavePassword}
                      disabled={pwBusy}
                      style={{ backgroundColor: palette.accent }}
                      className="flex-1 py-2.5 rounded-xl items-center"
                    >
                      <Text style={{ color: palette.accentFg }} className="text-xs font-bold">
                        {authRecord?.password_hash ? 'Update Password' : 'Enable Lock'}
                      </Text>
                    </Pressable>
                    {authRecord?.password_hash ? (
                      <Pressable
                        onPress={handleRemovePassword}
                        disabled={pwBusy}
                        className="px-4 py-2.5 rounded-xl bg-rose-500/20 items-center"
                      >
                        <Text style={{ color: palette.fgRose }} className="text-xs font-bold">Remove</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              ) : null}

              {authRecord?.password_hash ? (
                <View
                  style={{
                    borderTopColor: palette.borderSubtle,
                    borderTopWidth: 1,
                  }}
                  className="flex-row items-center justify-between pt-3 mt-3"
                >
                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                    <Fingerprint size={18} color={palette.fgEmerald} />
                    <View className="flex-1">
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                        Fingerprint / Face Unlock
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="text-[10px]">
                        Unlock SelfSpace quickly on this device
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={biometricEnabled}
                    onValueChange={(next) => {
                      setBiometricEnabled(next).then((ok) => {
                        if (ok) toast(next ? 'Biometric unlock enabled' : 'Biometric unlock disabled');
                      });
                    }}
                    trackColor={{ false: '#475569', true: '#10b981' }}
                    thumbColor="#fff"
                  />
                </View>
              ) : null}
            </View>

            {/* Custom Stickers Manager */}
            {customStickers.length > 0 ? (
              <View className="mb-4">
                <Text style={{ color: palette.textSecondary }} className="text-xs font-bold uppercase mb-2">
                  Custom Stickers ({customStickers.length})
                </Text>
                <View
                  style={{
                    backgroundColor: palette.bgHeader,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="rounded-2xl p-2.5 flex-row flex-wrap gap-1.5"
                >
                  {customStickers.map((st) => (
                    <View
                      key={st.id}
                      style={{
                        backgroundColor: `${st.color}20`,
                        borderColor: `${st.color}55`,
                        borderWidth: 1,
                      }}
                      className="flex-row items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full"
                    >
                      <Text className="text-xs">{st.emoji}</Text>
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                        {st.label}
                      </Text>
                      <Pressable
                        onPress={() => deleteSticker(st.id)}
                        hitSlop={6}
                        className="p-0.5"
                        accessibilityLabel={`Delete ${st.label}`}
                      >
                        <Trash2 size={12} color={palette.fgRose} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Backup & Local reset */}
            <View className="flex-row gap-2 mb-4">
              <Pressable
                onPress={handleExport}
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="flex-1 flex-row items-center justify-center gap-2 py-3 rounded-xl"
              >
                <Download size={16} color={palette.accent} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  Export JSON
                </Text>
              </Pressable>
              {!isCloud ? (
                <Pressable
                  onPress={handleImport}
                  style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="flex-1 flex-row items-center justify-center gap-2 py-3 rounded-xl"
                >
                  <Upload size={16} color="#0ea5e9" />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    Import JSON
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {!isCloud ? (
              <Pressable
                onPress={() => setConfirmErase(true)}
                className="py-2.5 rounded-xl bg-rose-500/15 items-center mb-4"
              >
                <Text style={{ color: palette.fgRose }} className="text-xs font-bold">Erase All Local Data</Text>
              </Pressable>
            ) : null}

            <Text style={{ color: palette.textMuted }} className="text-center text-xs pb-8">
              SelfSpace v{APP_VERSION} · React Native + Expo
            </Text>
          </ScrollView>
      </ThemedBottomSheet>
      <ThemedConfirmModal
        visible={confirmErase}
        palette={palette}
        title="Erase all local data?"
        message="Deletes all local SQLite tasks, projects, folders, voice notes and attachments on this phone."
        confirmLabel="Erase All"
        danger
        onCancel={() => setConfirmErase(false)}
        onConfirm={async () => {
          setConfirmErase(false);
          await clearAllLocalData();
          onClose();
          toast('Local data erased');
        }}
      />
    </>
  );
}
