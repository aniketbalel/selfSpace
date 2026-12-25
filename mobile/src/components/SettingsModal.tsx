import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  AlarmClock,
  Bell,
  Cloud,
  Download,
  Fingerprint,
  HardDrive,
  Lock,
  Moon,
  Palette,
  Shield,
  Sun,
  Upload,
  X,
} from 'lucide-react-native';
import { ThemedConfirmModal } from './ThemedSheet';
import { useTaskChat } from '../context/TaskChatContext';
import { APP_VERSION } from '../lib/constants';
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
  const insets = useSafeAreaInsets();
  const {
    palette,
    isLight,
    isCloud,
    authRecord,
    defaultRemindType,
    biometricEnabled,
    setBiometricEnabled,
    setThemeMode,
    setDefaultRemindType,
    setPasswordLock,
    changePasswordLock,
    removePasswordLock,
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
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [hint, setHint] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [confirmErase, setConfirmErase] = useState(false);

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
    if (visible) refreshPermissions();
  }, [visible]);

  async function handleExport() {
    try {
      const data = await getRawExportData();
      const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}taskchat-backup.json`;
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
    setPwBusy(true);
    try {
      if (authRecord?.password_hash) {
        await changePasswordLock({ currentPassword: currentPw, newPassword: newPw, hint });
      } else {
        await setPasswordLock({ password: newPw, hint });
      }
      setCurrentPw('');
      setNewPw('');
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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 bg-black/60 justify-end"
      >
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[92%]"
        >
          <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              Settings
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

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

              <Pressable
                onPress={() => {
                  onClose();
                  onOpenWallpaper();
                }}
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="flex-row items-center justify-between p-3.5 rounded-2xl"
              >
                <View className="flex-row items-center gap-3">
                  <Palette size={19} color="#8b5cf6" />
                  <View>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                      Theme & Chat Wallpaper
                    </Text>
                    <Text style={{ color: palette.textSecondary }} className="text-[11px]">
                      Dark/Light mode, presets & custom gallery photo
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    setThemeMode(isLight ? 'dark' : 'light');
                  }}
                  style={{ backgroundColor: palette.bgActive }}
                  className="p-2 rounded-full"
                >
                  {isLight ? (
                    <Moon size={16} color={palette.textPrimary} />
                  ) : (
                    <Sun size={16} color="#fcd34d" />
                  )}
                </Pressable>
              </Pressable>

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
                <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                  Display Over Other Apps ({overlayInfo.granted ? 'Granted' : 'Optional'})
                </Text>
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
                        Unlock TaskChat quickly on this device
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

            {/* Password Lock */}
            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-2xl p-3 mb-4"
            >
              <Pressable
                onPress={() => setPwOpen((v) => !v)}
                className="flex-row items-center justify-between"
              >
                <View className="flex-row items-center gap-2.5">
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
              </Pressable>

              {pwOpen ? (
                <View className="mt-3 gap-2">
                  {authRecord?.password_hash ? (
                    <TextInput
                      value={currentPw}
                      onChangeText={setCurrentPw}
                      secureTextEntry
                      placeholder="Current password"
                      placeholderTextColor={palette.textMuted}
                      style={{ backgroundColor: palette.bgInputField, color: palette.textPrimary }}
                      className="rounded-xl px-3 py-2.5 text-sm"
                    />
                  ) : null}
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
                      <Text className="text-white text-xs font-bold">
                        {authRecord?.password_hash ? 'Update Password' : 'Enable Lock'}
                      </Text>
                    </Pressable>
                    {authRecord?.password_hash ? (
                      <Pressable
                        onPress={handleRemovePassword}
                        disabled={pwBusy}
                        className="px-4 py-2.5 rounded-xl bg-rose-500/20 items-center"
                      >
                        <Text className="text-rose-400 text-xs font-bold">Remove</Text>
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
                        Unlock TaskChat quickly on this device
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
                        Unlock TaskChat quickly on this device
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

            {!isCloud ? (
              <Pressable
                onPress={() => setConfirmErase(true)}
                className="py-2.5 rounded-xl bg-rose-500/15 items-center mb-4"
              >
                <Text className="text-rose-400 text-xs font-bold">Erase All Local Data</Text>
              </Pressable>
            ) : null}

            <Text style={{ color: palette.textMuted }} className="text-center text-xs pb-8">
              SelfSpace v{APP_VERSION} · React Native + Expo
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
    </Modal>
  );
}
