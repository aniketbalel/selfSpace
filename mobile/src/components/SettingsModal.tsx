import React, { useEffect, useState } from 'react';
import {
  AppState,
  Image,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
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
  Check,
  Cloud,
  Download,
  Fingerprint,
  FolderOpen,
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
import { APP_LOGO_PRESETS, useAppIcon, type AppIconId } from '../lib/appIcon';
import {
  formatBackupStatusText,
  isWeeklyBackupDue,
  parseBackupPayload,
  pickBackupFolderSaf,
  readBackupPrefs,
  saveBackupPrefs,
  shareSingleBackup,
  writeSeparateBackupsToFolder,
  type BackupPrefs,
  type BackupScope,
  type BackupWorkspaceState,
} from '../lib/backup';
import {
  DEFAULT_HUB_TAB_COLORS,
  HUB_ACCENT_COLOR_IDS,
  HUB_ACCENT_PALETTES,
  HUB_TAB_IDS,
  HUB_TABS_META,
  getHubTabAccent,
  moveHubTabInOrder,
  normalizeDefaultHubTab,
  normalizeHubTabColors,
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
    hubTabColors,
    defaultHubTab,
    saveHubNavPrefs,
    defaultCurrency,
    saveDefaultCurrency,
    projects,
    categories,
    allMessages,
    folderProjectIds,
    linkMeta,
    expenses,
    moneyAccounts,
    moneyAccountGroups,
    customMoneyCategories,
    moneySubcategories,
    moneyTags,
    spendDailyNotes,
    saveExpenses,
    saveMoneyAccounts,
    saveMoneyAccountGroups,
    saveCustomMoneyCategories,
    saveMoneySubcategories,
    saveMoneyTags,
    saveSpendDailyNotes,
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
  const [backupPrefs, setBackupPrefs] = useState<BackupPrefs>({
    enabled: false,
    folderUri: null,
    folderName: '',
    lastBackupAt: null,
  });
  const [backupBusy, setBackupBusy] = useState(false);
  const [appIconId, setAppIconId] = useAppIcon();
  const [iconBusy, setIconBusy] = useState(false);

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

  function getBackupState(): BackupWorkspaceState {
    return {
      projects,
      categories,
      messages: allMessages,
      folderProjectIds,
      linkMeta,
      expenses,
      moneyAccounts,
      moneyAccountGroups,
      customMoneyCategories,
      moneySubcategories,
      moneyTags,
      spendDailyNotes,
      defaultCurrency,
    };
  }

  useEffect(() => {
    if (!visible) return;
    refreshPermissions();
    readBackupPrefs().then((prefs) => {
      setBackupPrefs(prefs);
      if (prefs.enabled && prefs.folderUri && isWeeklyBackupDue(prefs.lastBackupAt)) {
        writeSeparateBackupsToFolder(prefs.folderUri, getBackupState())
          .then(async (files) => {
            const next = { ...prefs, lastBackupAt: new Date().toISOString() };
            await saveBackupPrefs(next);
            setBackupPrefs(next);
            toast(`Weekly backup saved (${files.length} files)`);
          })
          .catch(() => {});
      }
    });
    setUsername(authRecord?.username || 'admin');
    setHint(authRecord?.hint || '');
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPermissions();
    });
    return () => sub.remove();
  }, [visible, authRecord?.username, authRecord?.hint]);

  async function handleExportScoped(scope: BackupScope) {
    try {
      setBackupBusy(true);
      const fn = await shareSingleBackup(scope, getBackupState());
      toast(`Backup ready: ${fn}`);
    } catch (err: any) {
      toast(String(err?.message || 'Backup failed'));
    } finally {
      setBackupBusy(false);
    }
  }

  async function handlePickFolder() {
    try {
      const picked = await pickBackupFolderSaf();
      if (!picked) return;
      const next: BackupPrefs = { ...backupPrefs, folderUri: picked.uri, folderName: picked.name };
      await saveBackupPrefs(next);
      setBackupPrefs(next);
      toast(`Backup folder set: ${picked.name}`);
    } catch (err: any) {
      toast(String(err?.message || 'Could not select folder'));
    }
  }

  async function handleBackupAllThreeNow() {
    try {
      setBackupBusy(true);
      let folderUri = backupPrefs.folderUri;
      let folderName = backupPrefs.folderName;
      if (!folderUri) {
        const picked = await pickBackupFolderSaf();
        if (!picked) return;
        folderUri = picked.uri;
        folderName = picked.name;
      }
      const files = await writeSeparateBackupsToFolder(folderUri, getBackupState());
      const next: BackupPrefs = {
        ...backupPrefs,
        folderUri,
        folderName,
        lastBackupAt: new Date().toISOString(),
      };
      await saveBackupPrefs(next);
      setBackupPrefs(next);
      toast(`Saved ${files.length} backups to ${folderName || 'folder'}`);
    } catch (err: any) {
      toast(String(err?.message || 'Folder backup failed'));
    } finally {
      setBackupBusy(false);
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
      const parsed = parseBackupPayload(content);

      if (parsed.isLegacy) {
        if (isCloud) {
          toast('Legacy backup restore is only in Local Mode');
          return;
        }
        await importRawBackup(parsed.data);
        toast('Full backup restored');
        return;
      }

      if ((parsed.scope === 'spend' || parsed.scope === 'all') && parsed.data?.spend) {
        const sp = parsed.data.spend;
        if (Array.isArray(sp.expenses)) await saveExpenses(sp.expenses);
        if (Array.isArray(sp.moneyAccounts)) await saveMoneyAccounts(sp.moneyAccounts);
        if (Array.isArray(sp.moneyAccountGroups)) await saveMoneyAccountGroups(sp.moneyAccountGroups);
        if (Array.isArray(sp.customMoneyCategories)) await saveCustomMoneyCategories(sp.customMoneyCategories);
        if (sp.moneySubcategories && typeof sp.moneySubcategories === 'object') {
          await saveMoneySubcategories(sp.moneySubcategories);
        }
        if (Array.isArray(sp.moneyTags)) await saveMoneyTags(sp.moneyTags);
        if (Array.isArray(sp.spendDailyNotes)) await saveSpendDailyNotes(sp.spendDailyNotes);
        if (sp.defaultCurrency) await saveDefaultCurrency(sp.defaultCurrency);
      }

      if (!isCloud && (parsed.scope === 'notes' || parsed.scope === 'saves' || parsed.scope === 'all')) {
        const existingRaw = await getRawExportData();
        const notesData = parsed.data?.notes || {};
        const savesData = parsed.data?.saves || {};
        const mergeById = (prev: any[] = [], next: any[] = []) => {
          const map = new Map();
          for (const it of Array.isArray(prev) ? prev : []) if (it?.id) map.set(it.id, it);
          for (const it of Array.isArray(next) ? next : []) if (it?.id) map.set(it.id, it);
          return Array.from(map.values());
        };
        await importRawBackup({
          ...existingRaw,
          categories:
            parsed.scope === 'notes' || parsed.scope === 'all'
              ? mergeById(existingRaw.categories, notesData.categories)
              : existingRaw.categories,
          projects: mergeById(existingRaw.projects, [
            ...(Array.isArray(notesData.projects) ? notesData.projects : []),
            ...(Array.isArray(savesData.folders) ? savesData.folders : []),
          ]),
          messages: mergeById(existingRaw.messages, [
            ...(Array.isArray(notesData.messages) ? notesData.messages : []),
            ...(Array.isArray(savesData.messages) ? savesData.messages : []),
          ]),
        });
      }

      toast(`Restored ${parsed.scope.toUpperCase()} backup`);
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
                const normColors = normalizeHubTabColors(hubTabColors);
                const normDefault = normalizeDefaultHubTab(defaultHubTab);
                const isDefaultOrder = orderedTabs.every((id, i) => id === HUB_TAB_IDS[i]);
                const isDefaultColors =
                  normColors.chats === DEFAULT_HUB_TAB_COLORS.chats &&
                  normColors.saves === DEFAULT_HUB_TAB_COLORS.saves &&
                  normColors.spend === DEFAULT_HUB_TAB_COLORS.spend;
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
                            Navigation, Colors &amp; Startup Tab
                          </Text>
                        </View>
                        <Text style={{ color: palette.textSecondary }} className="text-[11px] mt-0.5">
                          Reorder tabs, customize Notes / Saves / Spend colors &amp; startup view
                        </Text>
                      </View>
                      {!isDefaultOrder || !isDefaultColors || normDefault !== 'auto' ? (
                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() =>
                            saveHubNavPrefs({
                              hubTabOrder: [...HUB_TAB_IDS],
                              hubTabColors: { ...DEFAULT_HUB_TAB_COLORS },
                              defaultHubTab: 'auto',
                            })
                          }
                          style={{
                            backgroundColor: palette.bgActive,
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 8,
                          }}
                        >
                          <RotateCcw size={11} color={palette.textSecondary} />
                          <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                            Reset
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    <View className="gap-2">
                      {orderedTabs.map((id, idx) => {
                        const meta = HUB_TABS_META[id];
                        const Icon = id === 'chats' ? NotebookPen : id === 'saves' ? Bookmark : Wallet;
                        const accent = getHubTabAccent(id, normColors, isLight);
                        return (
                          <View
                            key={id}
                            style={{
                              backgroundColor: palette.bgApp,
                              borderColor: palette.borderSubtle,
                              borderWidth: 1,
                            }}
                            className="px-2.5 py-2 rounded-xl gap-2"
                          >
                            <View className="flex-row items-center justify-between gap-2">
                              <View className="flex-row items-center gap-2 flex-1 min-w-0">
                                <Text
                                  style={{ color: palette.textMuted, fontVariant: ['tabular-nums'] }}
                                  className="text-[11px] font-bold w-4"
                                >
                                  {idx + 1}.
                                </Text>
                                <Icon size={15} color={accent.fg} />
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
                                <TouchableOpacity
                                  activeOpacity={0.75}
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
                                    padding: 6,
                                    borderRadius: 8,
                                  }}
                                >
                                  <ArrowUp size={13} color={palette.textPrimary} />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  activeOpacity={0.75}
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
                                    padding: 6,
                                    borderRadius: 8,
                                  }}
                                >
                                  <ArrowDown size={13} color={palette.textPrimary} />
                                </TouchableOpacity>
                              </View>
                            </View>
                            {/* Customizable Section Accent Color Swatches */}
                            <View className="flex-row items-center justify-between pt-0.5 pl-6">
                              <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                                Color: <Text style={{ color: accent.fg }}>{accent.label}</Text>
                              </Text>
                              <View className="flex-row items-center gap-2">
                                {HUB_ACCENT_COLOR_IDS.map((cid) => {
                                  const sw = HUB_ACCENT_PALETTES[cid];
                                  const selected = normColors[id] === cid;
                                  return (
                                    <TouchableOpacity
                                      key={cid}
                                      activeOpacity={0.75}
                                      onPress={() =>
                                        saveHubNavPrefs({
                                          hubTabColors: { ...normColors, [id]: cid },
                                        })
                                      }
                                      accessibilityLabel={`Set ${meta.label} color to ${sw.label}`}
                                      style={{
                                        width: 22,
                                        height: 22,
                                        borderRadius: 11,
                                        backgroundColor: isLight ? sw.solidLight : sw.hex,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        borderWidth: selected ? 2 : 1,
                                        borderColor: selected ? palette.textPrimary : 'rgba(255,255,255,0.18)',
                                      }}
                                    >
                                      {selected ? (
                                        <Check size={11} color={isLight ? sw.onSolidLight : sw.onSolid} strokeWidth={3} />
                                      ) : null}
                                    </TouchableOpacity>
                                  );
                                })}
                              </View>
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

            {/* App Logo (This Device Only) */}
            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-2xl p-3 gap-2.5 mb-4"
            >
              <View>
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  App Logo (This Device Only)
                </Text>
                <Text style={{ color: palette.textMuted }} className="text-[10.5px] mt-0.5">
                  Changes your home screen &amp; app drawer icon. Not synced to cloud.
                </Text>
              </View>
              <View className="flex-row flex-wrap gap-2">
                {APP_LOGO_PRESETS.map((preset) => {
                  const active = appIconId === preset.id;
                  return (
                    <TouchableOpacity
                      key={preset.id}
                      activeOpacity={0.75}
                      disabled={iconBusy}
                      onPress={async () => {
                        setIconBusy(true);
                        try {
                          const res = await setAppIconId(preset.id as AppIconId);
                          if (res.nativeApplied) {
                            toast(`App logo changed to ${preset.label} (launcher may take a few seconds)`);
                          } else {
                            toast(`Logo saved: ${preset.label} (install latest APK to change home screen icon)`);
                          }
                        } finally {
                          setIconBusy(false);
                        }
                      }}
                      style={{
                        width: '30.5%',
                        minWidth: 88,
                        flexGrow: 1,
                        alignItems: 'center',
                        paddingVertical: 10,
                        paddingHorizontal: 6,
                        borderRadius: 14,
                        backgroundColor: active ? 'rgba(16,185,129,0.14)' : palette.bgInputField,
                        borderColor: active ? palette.fgEmerald : palette.borderSubtle,
                        borderWidth: active ? 1.5 : 1,
                        opacity: iconBusy ? 0.65 : 1,
                      }}
                      accessibilityLabel={`Set ${preset.label} app logo`}
                    >
                      <View style={{ position: 'relative', marginBottom: 6 }}>
                        <Image
                          source={preset.source}
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 12,
                            borderWidth: 1,
                            borderColor: 'rgba(255,255,255,0.12)',
                          }}
                          resizeMode="cover"
                        />
                        {active ? (
                          <View
                            style={{
                              position: 'absolute',
                              top: -4,
                              right: -4,
                              width: 18,
                              height: 18,
                              borderRadius: 9,
                              backgroundColor: '#10b981',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderWidth: 1.5,
                              borderColor: palette.bgHeader,
                            }}
                          >
                            <Check size={10} color="#06281e" strokeWidth={3} />
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={{ color: active ? palette.fgEmerald : palette.textPrimary }}
                        className="text-[11px] font-bold"
                        numberOfLines={1}
                      >
                        {preset.label}
                      </Text>
                      <Text
                        style={{ color: palette.textMuted }}
                        className="text-[9.5px]"
                        numberOfLines={1}
                      >
                        {preset.desc}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              <Text style={{ color: palette.textMuted }} className="text-[10px]">
                Android only allows built-in logo presets for launcher icons (gallery photos cannot replace the home screen icon directly).
              </Text>
            </View>

            {/* Backups & Weekly Auto-Backup */}
            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="rounded-2xl p-3 gap-2.5 mb-4"
            >
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-1 min-w-0">
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                    Backups &amp; Weekly Auto-Backup
                  </Text>
                  <Text style={{ color: palette.textMuted }} className="text-[10.5px]">
                    Format: .json (separate Notes, Saves &amp; Spend)
                  </Text>
                </View>
                <Pressable
                  onPress={handleImport}
                  style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-xl"
                >
                  <Upload size={13} color={palette.fgSky} />
                  <Text style={{ color: palette.fgSky }} className="text-[11px] font-bold">
                    Restore
                  </Text>
                </Pressable>
              </View>

              <View className="flex-row gap-1.5">
                {(
                  [
                    { id: 'notes', label: 'Notes', color: palette.fgEmerald },
                    { id: 'saves', label: 'Saves', color: palette.fgSky },
                    { id: 'spend', label: 'Spend', color: palette.fgAmber },
                    { id: 'all', label: 'All', color: palette.textPrimary },
                  ] as const
                ).map((b) => (
                  <Pressable
                    key={b.id}
                    disabled={backupBusy}
                    onPress={() => handleExportScoped(b.id)}
                    style={{
                      backgroundColor: palette.bgInputField,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                      flex: 1,
                      opacity: backupBusy ? 0.5 : 1,
                    }}
                    className="flex-row items-center justify-center gap-1 py-2 rounded-xl"
                  >
                    <Download size={11} color={b.color} />
                    <Text style={{ color: b.color }} className="text-[11px] font-bold">
                      {b.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={{ color: palette.textMuted }} className="text-[10px]">
                Excel / CSV import &amp; export (Spend only) is inside Spend → More.
              </Text>

              <View
                style={{
                  backgroundColor: palette.bgInputField,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="rounded-xl p-2.5 gap-2"
              >
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-1 min-w-0">
                    <Text style={{ color: palette.textPrimary }} className="text-[11.5px] font-semibold">
                      Weekly Auto-Backup (All 3)
                    </Text>
                    <Text style={{ color: palette.textMuted }} className="text-[10px]">
                      {formatBackupStatusText(backupPrefs.lastBackupAt, backupPrefs.enabled)}
                    </Text>
                  </View>
                  <Switch
                    value={backupPrefs.enabled}
                    onValueChange={async (val) => {
                      const next = { ...backupPrefs, enabled: val };
                      setBackupPrefs(next);
                      await saveBackupPrefs(next);
                      if (val && !backupPrefs.folderUri) {
                        toast('Pick a backup folder (Device or Google Drive)');
                      }
                    }}
                    trackColor={{ false: '#475569', true: '#10b981' }}
                    thumbColor="#fff"
                  />
                </View>

                <Pressable
                  onPress={handlePickFolder}
                  style={{ backgroundColor: palette.bgHover, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="flex-row items-center gap-2 px-3 py-2 rounded-lg"
                >
                  <FolderOpen size={14} color={palette.fgSky} />
                  <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold flex-1" numberOfLines={1}>
                    {backupPrefs.folderName
                      ? `Folder: ${backupPrefs.folderName}`
                      : 'Pick Folder (Device or Google Drive)'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={backupBusy}
                  onPress={handleBackupAllThreeNow}
                  style={{ backgroundColor: 'rgba(16,185,129,0.18)', opacity: backupBusy ? 0.5 : 1 }}
                  className="py-2 rounded-lg items-center"
                >
                  <Text style={{ color: palette.fgEmerald }} className="text-[11px] font-bold">
                    {backupBusy ? 'Saving backups…' : 'Backup All 3 Now (Notes · Saves · Spend)'}
                  </Text>
                </Pressable>
              </View>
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
