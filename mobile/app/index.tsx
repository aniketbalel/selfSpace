import React, { useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlarmClock,
  Archive,
  ArrowLeftRight,
  Bookmark,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cloud,
  CloudOff,
  Edit3,
  Eraser,
  EyeOff,
  FolderPlus,
  HardDrive,
  Link2,
  Lock,
  MessageSquare,
  Mic,
  MoreHorizontal,
  MoreVertical,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react-native';
import { CategoryModal } from '../src/components/CategoryModal';
import { CloudSyncModal } from '../src/components/CloudSyncModal';
import { ExpensesPanel } from '../src/components/ExpensesPanel';
import { AmbientBackdrop } from '../src/components/AmbientBackdrop';
import { FloatingActionButton } from '../src/components/FloatingActionButton';
import { GlobalSearchModal } from '../src/components/GlobalSearchModal';
import { LinksBoardPanel } from '../src/components/LinksBoardPanel';
import { ProjectModal } from '../src/components/ProjectModal';
import { SettingsModal } from '../src/components/SettingsModal';
import { StorageAnalyzerModal } from '../src/components/StorageAnalyzerModal';
import { TaskChatLogo } from '../src/components/TaskChatLogo';
import { ThemedActionSheet, ThemedConfirmModal, type ConfirmState } from '../src/components/ThemedSheet';
import { WallpaperModal } from '../src/components/WallpaperModal';
import { useTaskChat } from '../src/context/TaskChatContext';
import { formatDurationMs, formatTime } from '../src/lib/constants';
import { computeSmartViewMessages } from '../src/lib/helpers';
import {
  HUB_TABS_META,
  getHubTabAccent,
  moveHubTabInOrder,
  normalizeDefaultHubTab,
  normalizeHubTabOrder,
  resolveStartupHubTab,
  type HubTabId,
} from '../src/lib/superFeatures';
import type { Category, Project, SmartViewType } from '../src/lib/types';

const NAV_TIP_DISMISSED_KEY = 'selfspace_nav_customize_tip_v1';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const {
    palette,
    isLight,
    isCloud,
    online,
    syncing,
    pendingOutboxCount,
    authRecord,
    categories,
    projects,
    allMessages,
    hiddenCategoryIds,
    hiddenProjectIds,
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
    prefs,
    hubTabOrder,
    hubTabColors,
    defaultHubTab,
    saveHubNavPrefs,
    sendMessage,
    deleteMessage,
    setLinkMetaForMessage,
    saveExpenses,
    saveMoneyAccounts,
    saveMoneyAccountGroups,
    saveCustomMoneyCategories,
    saveMoneySubcategories,
    saveMoneyTags,
    saveSpendDailyNotes,
    saveDefaultCurrency,
    refreshWorkspace,
    lockAppNow,
    updateProject,
    deleteProject,
    clearProjectMessages,
    toast,
  } = useTaskChat();

  const [hubMode, setHubMode] = useState<HubTabId>(() =>
    resolveStartupHubTab(hubTabOrder, defaultHubTab)
  );
  const userSwitchedHubRef = useRef(false);
  const appliedRemoteStartupRef = useRef(Boolean(prefs.updatedAt));
  useEffect(() => {
    if (!appliedRemoteStartupRef.current && prefs.updatedAt) {
      appliedRemoteStartupRef.current = true;
      if (!userSwitchedHubRef.current) {
        setHubMode(resolveStartupHubTab(prefs.hubTabOrder, prefs.defaultHubTab));
      }
    }
  }, [prefs.updatedAt, prefs.hubTabOrder, prefs.defaultHubTab]);

  const [navEditMode, setNavEditMode] = useState(false);
  const [showNavTip, setShowNavTip] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(NAV_TIP_DISMISSED_KEY)
      .then((val) => {
        if (val !== '1') setShowNavTip(true);
      })
      .catch(() => {});
  }, []);
  function dismissNavTip() {
    setShowNavTip(false);
    AsyncStorage.setItem(NAV_TIP_DISMISSED_KEY, '1').catch(() => {});
  }
  const orderedTabIds = useMemo(() => normalizeHubTabOrder(hubTabOrder), [hubTabOrder]);
  const normDefaultTab = normalizeDefaultHubTab(defaultHubTab);
  const effectiveStartupTab = resolveStartupHubTab(orderedTabIds, normDefaultTab);
  const [headerCollapsed, setHeaderCollapsed] = useState(false);
  const lastScrollYRef = useRef(0);

  function handleListScroll(e: any) {
    const y = e?.nativeEvent?.contentOffset?.y ?? 0;
    const prev = lastScrollYRef.current;
    const delta = y - prev;
    if (y <= 12) {
      if (headerCollapsed) setHeaderCollapsed(false);
    } else if (delta > 16 && y > 48 && !headerCollapsed) {
      setHeaderCollapsed(true);
    } else if (delta < -16 && headerCollapsed) {
      setHeaderCollapsed(false);
    }
    lastScrollYRef.current = y;
  }
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [smartMenuOpen, setSmartMenuOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [savesSearchOpen, setSavesSearchOpen] = useState(false);
  const [spendSearchOpen, setSpendSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cloudOpen, setCloudOpen] = useState(false);
  const [storageOpen, setStorageOpen] = useState(false);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [projDefaultFolder, setProjDefaultFolder] = useState(false);
  const [projLockType, setProjLockType] = useState(false);
  const [editingProj, setEditingProj] = useState<Project | null>(null);
  const [actionProject, setActionProject] = useState<Project | null>(null);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [topMenuOpen, setTopMenuOpen] = useState(false);
  const [spendSettingsOpen, setSpendSettingsOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

  const hiddenSet = useMemo(() => new Set(hiddenCategoryIds), [hiddenCategoryIds]);
  const hiddenProjSet = useMemo(() => new Set(hiddenProjectIds), [hiddenProjectIds]);
  const folderSet = useMemo(() => new Set(folderProjectIds), [folderProjectIds]);

  const smartCounts = useMemo(
    () => ({
      pending: computeSmartViewMessages('pending', projects, allMessages).length,
      reminders: computeSmartViewMessages('reminders', projects, allMessages).length,
      starred: computeSmartViewMessages('starred', projects, allMessages).length,
      voice: computeSmartViewMessages('voice', projects, allMessages).length,
    }),
    [projects, allMessages]
  );

  const totalSmart = smartCounts.pending + smartCounts.reminders;

  const visibleInAllCount = useMemo(
    () =>
      projects.filter(
        (p) =>
          !p.is_archived &&
          !folderSet.has(p.id) &&
          !hiddenProjSet.has(p.id) &&
          (!p.category_id || !hiddenSet.has(p.category_id))
      ).length,
    [projects, folderSet, hiddenSet, hiddenProjSet]
  );

  const activeProjects = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return projects
      .filter((p) => !p.is_archived && !folderSet.has(p.id))
      .filter((p) => {
        if (selectedCat === 'all') {
          return !hiddenProjSet.has(p.id) && (!p.category_id || !hiddenSet.has(p.category_id));
        }
        if (selectedCat === 'none') return !p.category_id;
        return p.category_id === selectedCat;
      })
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          (p.last_message?.content || '').toLowerCase().includes(q)
        );
      });
  }, [projects, selectedCat, hiddenSet, hiddenProjSet, folderSet, filterQuery]);

  const generalChatCount = useMemo(
    () => projects.filter((p) => !p.is_archived && !folderSet.has(p.id) && !p.category_id).length,
    [projects, folderSet]
  );

  const archivedProjects = useMemo(() => projects.filter((p) => p.is_archived), [projects]);

  const statusColor = isCloud ? (online ? palette.fgEmerald : '#F59E0B') : palette.fgSky;
  const statusLabel =
    pendingOutboxCount > 0
      ? `${pendingOutboxCount} queued offline`
      : isCloud
        ? online
          ? 'Cloud synced'
          : 'Offline cache'
        : 'Local mode';

  function openSmart(view: SmartViewType) {
    setSmartMenuOpen(false);
    router.push(`/smart/${view}` as any);
  }

  function showProjectActions(p: Project) {
    setActionProject(p);
  }

  function renderSubtitle(p: Project) {
    const last = p.last_message;
    if (!last) {
      return (
        <Text style={{ color: palette.textMuted }} className="text-sm" numberOfLines={1}>
          {p.description || 'No tasks yet — tap to start'}
        </Text>
      );
    }
    if (last.type === 'voice') {
      const dur = formatDurationMs(last.duration_ms);
      return (
        <View className="flex-row items-center gap-1 flex-1 min-w-0">
          <Mic size={13} color={palette.fgEmerald} />
          <Text
            style={{ color: palette.textSecondary }}
            className="text-sm flex-1"
            numberOfLines={1}
          >
            {last.content ? `${dur} · ${last.content}` : `Voice note · ${dur}`}
          </Text>
        </View>
      );
    }
    const isLink = /https?:\/\//i.test(last.content || '');
    if (isLink) {
      return (
        <View className="flex-row items-center gap-1 flex-1 min-w-0">
          <Link2 size={13} color={palette.fgEmerald} />
          <Text
            style={{ color: palette.textSecondary }}
            className="text-sm flex-1"
            numberOfLines={1}
          >
            {last.content.replace(/^https?:\/\//i, '')}
          </Text>
        </View>
      );
    }
    return (
      <Text
        style={{ color: palette.textSecondary }}
        className="text-sm flex-1"
        numberOfLines={1}
      >
        {last.type === 'file'
          ? `📎 ${last.attachment_name || 'Attachment'}${last.content ? ` · ${last.content}` : ''}`
          : last.content}
      </Text>
    );
  }

  function renderProject({ item: p }: { item: Project }) {
    const isFolder = folderSet.has(p.id);
    const total = p.total_tasks || 0;
    const savedCount = p.message_count ?? p.total_tasks ?? 0;
    const done = p.done_count || 0;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    const pending = p.pending_count || 0;
    const due = p.due_count || 0;
    const isEmpty = !p.last_message && (isFolder ? savedCount : total) === 0;
    const isAllDone = !isFolder && total > 0 && done === total;

    const cardBg = isEmpty
      ? isLight
        ? '#EEF6EE'
        : '#161D19'
      : isLight
        ? '#FFFFFF'
        : '#1A211D';

    const cardBorder =
      due > 0
        ? '#F59E0B'
        : p.is_pinned
          ? palette.fgEmerald
          : isFolder
            ? isLight
              ? '#7DD3FC'
              : 'rgba(56,189,248,0.45)'
            : palette.borderSubtle;

    const timeColor =
      due > 0
        ? isLight
          ? '#B45309'
          : '#F59E0B'
        : p.is_pinned
          ? palette.fgEmerald
          : palette.textMuted;

    const progressColor =
      due > 0
        ? '#F59E0B'
        : isAllDone
          ? palette.fgEmerald
          : p.color || '#10B981';

    return (
      <Pressable
        onPress={() => router.push(`/chat/${p.id}` as any)}
        onLongPress={() => showProjectActions(p)}
        style={{
          backgroundColor: palette.glassBg,
          borderColor: cardBorder !== palette.borderSubtle ? cardBorder : palette.glassBorder,
          borderWidth: 1,
        }}
        className="mx-4 mb-2 rounded-2xl p-4"
      >
        <View className="flex-row items-center gap-3">
          <View
            style={{
              backgroundColor:
                due > 0
                  ? isLight
                    ? '#FEF3C7'
                    : '#3B2806'
                  : `${p.color || '#10B981'}26`,
            }}
            className="w-10 h-10 rounded-full items-center justify-center shrink-0"
          >
            <Text className="text-base">{p.icon || '📁'}</Text>
          </View>

          <View className="flex-1 min-w-0">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-1 flex-1 min-w-0">
                {p.is_pinned ? <Pin size={12} color={palette.fgEmerald} /> : null}
                {isFolder ? <Bookmark size={12} color={palette.fgSky} /> : null}
                {hiddenProjSet.has(p.id) ? <EyeOff size={12} color={palette.textMuted} /> : null}
                <Text
                  style={{ color: palette.textPrimary }}
                  className="text-base font-bold flex-shrink"
                  numberOfLines={1}
                >
                  {p.name}
                </Text>
              </View>
              <View className="flex-row items-center gap-2 shrink-0">
                {p.last_message?.created_at ? (
                  <Text
                    style={{ color: timeColor, fontVariant: ['tabular-nums'] }}
                    className="text-xs font-medium"
                  >
                    {formatTime(p.last_message.created_at)}
                  </Text>
                ) : null}
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation?.();
                    showProjectActions(p);
                  }}
                  hitSlop={10}
                  className="p-0.5"
                >
                  <MoreHorizontal size={16} color={palette.textMuted} />
                </Pressable>
              </View>
            </View>

            <View className="flex-row items-center justify-between gap-2 mt-1">
              {renderSubtitle(p)}
              {isFolder ? (
                savedCount > 0 ? (
                  <View
                    style={{
                      backgroundColor: isLight ? 'rgba(126,34,206,0.14)' : 'rgba(168,85,247,0.2)',
                    }}
                    className="px-2 py-0.5 rounded-full items-center justify-center shrink-0"
                  >
                    <Text
                      style={{ color: isLight ? '#7E22CE' : '#C084FC', fontVariant: ['tabular-nums'] }}
                      className="text-xs font-bold"
                    >
                      {savedCount} saved
                    </Text>
                  </View>
                ) : null
              ) : pending > 0 ? (
                <View
                  style={{
                    backgroundColor: due > 0 ? '#F59E0B' : '#10B981',
                  }}
                  className="min-w-[24px] h-[24px] px-2 rounded-full items-center justify-center shrink-0"
                >
                  <Text
                    style={{
                      color: due > 0 ? '#161D19' : '#00422B',
                      fontVariant: ['tabular-nums'],
                    }}
                    className="text-xs font-extrabold"
                  >
                    {pending}
                  </Text>
                </View>
              ) : null}
            </View>

            {!isFolder && total > 0 ? (
              <View className="flex-row items-center gap-2 mt-2">
                <View
                  style={{ backgroundColor: isLight ? '#DDE4DD' : '#2F3632' }}
                  className="flex-1 h-1.5 rounded-full overflow-hidden"
                >
                  <View
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      backgroundColor: progressColor,
                      borderRadius: 99,
                    }}
                  />
                </View>
                <Text
                  style={{
                    color: isAllDone ? palette.fgEmerald : palette.textSecondary,
                    fontVariant: ['tabular-nums'],
                  }}
                  className="text-xs font-semibold"
                >
                  {done}/{total}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  }

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: palette.bgApp }}
    >
      <AmbientBackdrop color={getHubTabAccent(hubMode, hubTabColors, isLight).dot} isLight={isLight} />
      {/* Compact Sticky Glass Header */}
      <View
        style={{
          backgroundColor: palette.glassHeader,
          borderBottomColor: palette.glassBorder,
          borderBottomWidth: 1,
        }}
        className="px-4 pt-2 pb-2 gap-2"
      >
        {/* Single-Row Brand + Expanding Glass Capsule + Utility Buttons */}
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            onPress={() => setCloudOpen(true)}
            className="flex-row items-center gap-1.5 shrink"
            accessibilityLabel={statusLabel}
          >
            <TaskChatLogo size={26} />
            {!authRecord?.password_hash ? (
              <Text
                style={{ color: palette.textPrimary }}
                className="text-sm font-bold leading-5 tracking-tight"
                numberOfLines={1}
              >
                SelfSpace
              </Text>
            ) : null}
            <View
              style={{
                backgroundColor: isCloud
                  ? online
                    ? 'rgba(16,185,129,0.16)'
                    : 'rgba(245,158,11,0.18)'
                  : 'rgba(56,189,248,0.16)',
              }}
              className="flex-row items-center gap-1 px-1.5 py-1 rounded-full"
            >
              {isCloud ? (
                online ? (
                  <Cloud size={12} color={palette.fgEmerald} />
                ) : (
                  <CloudOff size={12} color="#F59E0B" />
                )
              ) : (
                <HardDrive size={12} color={palette.fgSky} />
              )}
              {pendingOutboxCount > 0 ? (
                <Text
                  style={{ color: '#F59E0B', fontVariant: ['tabular-nums'] }}
                  className="text-xs font-bold"
                >
                  {pendingOutboxCount}
                </Text>
              ) : null}
            </View>
          </Pressable>

          <View className="flex-row items-center gap-1 shrink-0">
            {/* Expanding Glass Capsule App Switcher (active = Icon + Label, inactive = Icon) */}
            <View
              style={{
                backgroundColor: palette.glassBg,
                borderColor: palette.glassBorder,
                borderWidth: 1,
              }}
              className="flex-row items-center gap-1 p-1 rounded-full"
            >
              {orderedTabIds.map((id) => {
                const tabAccent = getHubTabAccent(id, hubTabColors, isLight);
                const meta = {
                  chats: { label: HUB_TABS_META.chats.label, Icon: NotebookPen },
                  saves: { label: HUB_TABS_META.saves.label, Icon: Bookmark },
                  spend: { label: HUB_TABS_META.spend.label, Icon: Wallet },
                }[id];
                const { label, Icon } = meta;
                const active = hubMode === id;
                return (
                  <Pressable
                    key={id}
                    onLongPress={() => {
                      dismissNavTip();
                      setNavEditMode(true);
                    }}
                    delayLongPress={380}
                    onPress={() => {
                      if (navEditMode) return;
                      userSwitchedHubRef.current = true;
                      setHubMode(id);
                      setHeaderCollapsed(false);
                      lastScrollYRef.current = 0;
                    }}
                    accessibilityLabel={`Switch to ${label}`}
                    style={{
                      backgroundColor: active ? tabAccent.soft : 'transparent',
                      borderColor: active ? tabAccent.border : 'transparent',
                      borderWidth: active ? 1 : 0,
                    }}
                    className={
                      active
                        ? 'flex-row items-center gap-1 px-2.5 py-1 rounded-full'
                        : 'w-7 h-7 rounded-full items-center justify-center'
                    }
                  >
                    <Icon size={14} color={tabAccent.fg} />
                    {active ? (
                      <Text
                        style={{ color: tabAccent.fg }}
                        className="text-xs font-bold"
                        numberOfLines={1}
                      >
                        {label}
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                if (hubMode === 'saves') {
                  setSavesSearchOpen((v) => !v);
                } else if (hubMode === 'spend') {
                  setSpendSearchOpen((v) => !v);
                } else {
                  setSearchExpanded((v) => {
                    if (v) setFilterQuery('');
                    return !v;
                  });
                }
              }}
              style={{
                backgroundColor:
                  (hubMode === 'chats' && searchExpanded) ||
                  (hubMode === 'saves' && savesSearchOpen) ||
                  (hubMode === 'spend' && spendSearchOpen)
                    ? getHubTabAccent(hubMode, hubTabColors, isLight).soft
                    : isLight
                      ? '#E3EAE3'
                      : '#242C27',
              }}
              className="w-8 h-8 rounded-full items-center justify-center"
              accessibilityLabel={
                hubMode === 'saves'
                  ? 'Search saves'
                  : hubMode === 'spend'
                    ? 'Search spend'
                    : 'Search notes'
              }
            >
              {(hubMode === 'chats' && searchExpanded) ||
              (hubMode === 'saves' && savesSearchOpen) ||
              (hubMode === 'spend' && spendSearchOpen) ? (
                <X size={16} color={getHubTabAccent(hubMode, hubTabColors, isLight).fg} />
              ) : (
                <Search size={16} color={palette.textSecondary} />
              )}
            </Pressable>

            {authRecord?.password_hash ? (
              <Pressable
                onPress={lockAppNow}
                style={{ backgroundColor: isLight ? '#E3EAE3' : '#242C27' }}
                className="w-8 h-8 rounded-full items-center justify-center"
                accessibilityLabel="Lock workspace"
              >
                <Lock size={15} color={palette.textSecondary} />
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => setTopMenuOpen(true)}
              style={{ backgroundColor: isLight ? '#E3EAE3' : '#242C27' }}
              className="w-8 h-8 rounded-full items-center justify-center"
              accessibilityLabel="More options"
            >
              <MoreVertical size={16} color={palette.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* Inline Reorder & Startup Picker Panel (shown only when editing order) */}
        {navEditMode ? (
          <View
            style={{
              backgroundColor: palette.glassBg,
              borderColor: 'rgba(16,185,129,0.45)',
              borderWidth: 1,
            }}
            className="rounded-2xl p-4 gap-3"
          >
            <View className="flex-row items-center justify-between gap-2">
              <Text style={{ color: palette.textSecondary }} className="text-xs font-medium flex-1">
                Reorder apps &amp; pick which opens first
              </Text>
              <Pressable
                onPress={() => setNavEditMode(false)}
                style={{ backgroundColor: palette.accent }}
                className="px-3 py-1 rounded-lg"
              >
                <Text style={{ color: palette.accentFg }} className="text-xs font-bold">
                  Done
                </Text>
              </Pressable>
            </View>
            <View className="flex-row gap-1.5">
              {orderedTabIds.map((id, idx) => {
                const tabAccent = getHubTabAccent(id, hubTabColors, isLight);
                const meta = {
                  chats: { label: HUB_TABS_META.chats.label, Icon: NotebookPen },
                  saves: { label: HUB_TABS_META.saves.label, Icon: Bookmark },
                  spend: { label: HUB_TABS_META.spend.label, Icon: Wallet },
                }[id];
                const { label, Icon } = meta;
                const isStartup = effectiveStartupTab === id;
                return (
                  <View
                    key={id}
                    style={{
                      flex: 1,
                      backgroundColor: tabAccent.soft,
                      borderColor: tabAccent.border,
                      borderWidth: 1,
                    }}
                    className="flex-row items-center justify-between rounded-xl px-1 py-1.5"
                  >
                    <Pressable
                      disabled={idx === 0}
                      onPress={() =>
                        saveHubNavPrefs({ hubTabOrder: moveHubTabInOrder(orderedTabIds, id, -1) })
                      }
                      hitSlop={4}
                      accessibilityLabel={`Move ${label} left`}
                      style={{ opacity: idx === 0 ? 0.25 : 1 }}
                    >
                      <ChevronLeft size={13} color={tabAccent.fg} />
                    </Pressable>
                    <View className="flex-row items-center gap-1 flex-shrink">
                      <Icon size={12} color={tabAccent.fg} />
                      <Text style={{ color: tabAccent.fg }} className="text-xs font-bold" numberOfLines={1}>
                        {label}
                      </Text>
                      {isStartup ? (
                        <View
                          style={{
                            width: 5,
                            height: 5,
                            borderRadius: 99,
                            backgroundColor: tabAccent.dot,
                          }}
                        />
                      ) : null}
                    </View>
                    <Pressable
                      disabled={idx === orderedTabIds.length - 1}
                      onPress={() =>
                        saveHubNavPrefs({ hubTabOrder: moveHubTabInOrder(orderedTabIds, id, 1) })
                      }
                      hitSlop={4}
                      accessibilityLabel={`Move ${label} right`}
                      style={{ opacity: idx === orderedTabIds.length - 1 ? 0.25 : 1 }}
                    >
                      <ChevronRight size={13} color={tabAccent.fg} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
            <View className="flex-row items-center flex-wrap gap-2">
              <Text style={{ color: palette.textMuted }} className="text-xs font-bold uppercase">
                Opens first:
              </Text>
              {(
                [
                  { id: 'auto', label: `1st Tab (${HUB_TABS_META[orderedTabIds[0]].label})` },
                  { id: 'chats', label: 'Notes' },
                  { id: 'saves', label: 'Saves' },
                  { id: 'spend', label: 'Spend' },
                ] as const
              ).map((opt) => {
                const selected = normDefaultTab === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => saveHubNavPrefs({ defaultHubTab: opt.id })}
                    style={{
                      backgroundColor: selected
                        ? 'rgba(16,185,129,0.2)'
                        : isLight
                          ? '#E8F0E9'
                          : '#1A211D',
                      borderColor: selected ? palette.fgEmerald : palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="px-2 py-1 rounded-lg"
                  >
                    <Text
                      style={{ color: selected ? palette.fgEmerald : palette.textSecondary }}
                      className="text-xs font-semibold"
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* First-Time Onboarding Guide Card */}
        {showNavTip && !navEditMode ? (
          <View
            style={{
              backgroundColor: isLight ? 'rgba(16,185,129,0.1)' : 'rgba(16,185,129,0.12)',
              borderColor: 'rgba(16,185,129,0.4)',
              borderWidth: 1,
            }}
            className="rounded-2xl p-4 gap-2"
          >
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2 flex-1">
                <Sparkles size={14} color={palette.fgEmerald} />
                <Text style={{ color: palette.fgEmerald }} className="text-sm font-bold">
                  Customize Top Tabs &amp; Startup View
                </Text>
              </View>
              <Pressable onPress={dismissNavTip} hitSlop={8} accessibilityLabel="Dismiss tip">
                <X size={14} color={palette.textSecondary} />
              </Pressable>
            </View>
            <Text style={{ color: palette.textSecondary }} className="text-xs leading-4">
              Tap the capsule left of Search to switch apps. Long-press any tab or open ⋮ → Reorder Tabs &amp; Startup to customize order.
            </Text>
            <View className="flex-row items-center flex-wrap gap-2">
              <Pressable
                onPress={() => {
                  dismissNavTip();
                  setNavEditMode(true);
                }}
                style={{ backgroundColor: palette.accent }}
                className="px-3 py-1.5 rounded-lg"
              >
                <Text style={{ color: palette.accentFg }} className="text-xs font-bold">
                  Try Reordering
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  dismissNavTip();
                  saveHubNavPrefs({ hubTabOrder: ['spend', 'chats', 'saves'], defaultHubTab: 'auto' });
                  userSwitchedHubRef.current = true;
                  setHubMode('spend');
                }}
                style={{
                  backgroundColor: 'rgba(245,158,11,0.18)',
                  borderColor: 'rgba(245,158,11,0.55)',
                  borderWidth: 1,
                }}
                className="px-3 py-1.5 rounded-lg"
              >
                <Text style={{ color: isLight ? '#B45309' : '#FBBF24' }} className="text-xs font-bold">
                  Put Spend First
                </Text>
              </Pressable>
              <Pressable
                onPress={dismissNavTip}
                style={{
                  backgroundColor: isLight ? '#E3EAE3' : '#242C27',
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="px-3 py-1.5 rounded-lg"
              >
                <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                  Got it
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Collapsible Search Bar */}
        {hubMode === 'chats' && searchExpanded ? (
          <View
            style={{
              backgroundColor: isLight ? '#E3EAE3' : '#242C27',
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="flex-row items-center px-3.5 py-2 rounded-full gap-2"
          >
            <Search size={16} color={palette.textMuted} />
            <TextInput
              value={filterQuery}
              onChangeText={setFilterQuery}
              placeholder="Filter projects or tasks…"
              placeholderTextColor={palette.textMuted}
              autoFocus
              style={{ color: palette.textPrimary, flex: 1, fontSize: 14, paddingVertical: 2 }}
            />
            {filterQuery ? (
              <Pressable onPress={() => setFilterQuery('')} hitSlop={8}>
                <X size={15} color={palette.textMuted} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setSearchOpen(true)}
              style={{
                backgroundColor: isLight ? '#B7EBCE' : '#21523C',
              }}
              className="px-2.5 py-1 rounded-full"
            >
              <Text
                style={{ color: isLight ? '#00422B' : '#9ED2B5' }}
                className="text-xs font-semibold"
              >
                All tasks
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Horizontally Scrollable Category Filter Chips */}
        {hubMode === 'chats' ? (
        <View className="flex-row items-center gap-1.5">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-1">
            <View className="flex-row items-center gap-2 py-0.5">
              <Pressable
                onPress={() => setSelectedCat('all')}
                style={{
                  backgroundColor:
                    selectedCat === 'all'
                      ? isLight
                        ? '#B7EBCE'
                        : '#21523C'
                      : isLight
                        ? '#E3EAE3'
                        : '#242C27',
                  borderColor:
                    selectedCat === 'all' ? palette.fgEmerald : palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="flex-row items-center gap-1.5 px-3.5 py-1.5 rounded-full"
              >
                <Text
                  style={{
                    color:
                      selectedCat === 'all'
                        ? isLight
                          ? '#00422B'
                          : '#91C4A8'
                        : palette.textSecondary,
                  }}
                  className="text-xs font-semibold"
                >
                  All
                </Text>
                <Text
                  style={{
                    color:
                      selectedCat === 'all'
                        ? isLight
                          ? '#00422B'
                          : '#91C4A8'
                        : palette.textMuted,
                    fontVariant: ['tabular-nums'],
                  }}
                  className="text-xs font-semibold"
                >
                  {visibleInAllCount}
                </Text>
              </Pressable>

              {categories.map((c) => {
                const active = selectedCat === c.id;
                const isHiddenInAll = hiddenSet.has(c.id);
                const count = projects.filter(
                  (p) => !p.is_archived && !folderSet.has(p.id) && p.category_id === c.id
                ).length;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setSelectedCat(c.id)}
                    onLongPress={() => {
                      setEditingCat(c);
                      setCatModalOpen(true);
                    }}
                    style={{
                      backgroundColor: active
                        ? isLight
                          ? '#B7EBCE'
                          : '#21523C'
                        : isLight
                          ? '#E3EAE3'
                          : '#242C27',
                      borderColor: active ? c.color || palette.fgEmerald : palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="flex-row items-center gap-1.5 px-3.5 py-1.5 rounded-full"
                  >
                    <Text className="text-xs">{c.icon || '📂'}</Text>
                    <Text
                      style={{
                        color: active
                          ? isLight
                            ? '#00422B'
                            : '#91C4A8'
                          : palette.textSecondary,
                      }}
                      className="text-xs font-semibold"
                    >
                      {c.name}
                    </Text>
                    {isHiddenInAll ? <EyeOff size={11} color="#F59E0B" /> : null}
                    <Text
                      style={{
                        color: active
                          ? isLight
                            ? '#00422B'
                            : '#91C4A8'
                          : palette.textMuted,
                        fontVariant: ['tabular-nums'],
                      }}
                      className="text-xs font-semibold"
                    >
                      {count}
                    </Text>
                  </Pressable>
                );
              })}

              {/* General chip for uncategorized chats */}
              {generalChatCount > 0 ? (
                <Pressable
                  onPress={() => setSelectedCat('none')}
                  style={{
                    backgroundColor:
                      selectedCat === 'none'
                        ? isLight
                          ? '#B7EBCE'
                          : '#21523C'
                        : isLight
                          ? '#E3EAE3'
                          : '#242C27',
                    borderColor:
                      selectedCat === 'none' ? palette.fgEmerald : palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center gap-1.5 px-3.5 py-1.5 rounded-full"
                >
                  <Text
                    style={{
                      color:
                        selectedCat === 'none'
                          ? isLight
                            ? '#00422B'
                            : '#91C4A8'
                          : palette.textSecondary,
                    }}
                    className="text-xs font-semibold"
                  >
                    General
                  </Text>
                  <Text
                    style={{
                      color:
                        selectedCat === 'none'
                          ? isLight
                            ? '#00422B'
                            : '#91C4A8'
                          : palette.textMuted,
                      fontVariant: ['tabular-nums'],
                    }}
                    className="text-xs font-semibold"
                  >
                    {generalChatCount}
                  </Text>
                </Pressable>
              ) : null}

              {/* Dashed + Category Chip */}
              <Pressable
                onPress={() => {
                  setEditingCat(null);
                  setCatModalOpen(true);
                }}
                style={{
                  backgroundColor: isLight ? '#E8F0E9' : '#1A211D',
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                }}
                className="flex-row items-center gap-1 px-3 py-1.5 rounded-full"
              >
                <FolderPlus size={13} color={palette.fgEmerald} />
                <Text style={{ color: palette.fgEmerald }} className="text-xs font-semibold">
                  Category
                </Text>
              </Pressable>
            </View>
          </ScrollView>

          {categories.length > 0 ? (
            <Pressable
              onPress={() => setCatDropdownOpen((v) => !v)}
              style={{
                backgroundColor: isLight ? '#E3EAE3' : '#242C27',
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="w-8 h-8 rounded-full items-center justify-center"
              accessibilityLabel="Manage categories"
            >
              <ChevronDown size={15} color={palette.textSecondary} />
            </Pressable>
          ) : null}
        </View>
        ) : null}
      </View>

      {/* Main Content Surface */}
      {hubMode === 'saves' ? (
        <LinksBoardPanel
          messages={allMessages}
          projects={projects}
          folderProjectIds={folderProjectIds}
          linkMeta={linkMeta}
          palette={palette}
          isLight={isLight}
          accent={getHubTabAccent('saves', hubTabColors, isLight)}
          searchOpen={savesSearchOpen}
          onCloseSearch={() => setSavesSearchOpen(false)}
          bottomInset={insets.bottom}
          onUpdateLinkMeta={(msgId, next) => setLinkMetaForMessage(msgId, next)}
          onAddFolder={() => {
            setEditingProj(null);
            setProjDefaultFolder(true);
            setProjLockType(true);
            setProjModalOpen(true);
          }}
          onEditFolder={(folder) => showProjectActions(folder)}
          onRestoreFolder={(folder) => updateProject(folder.id, { is_archived: false })}
          onQuickSave={async (folderId, text) => {
            await sendMessage(folderId, { content: text, status: 'note' });
            toast('Saved for later');
          }}
          onDeleteMessage={async (messageId) => {
            await deleteMessage(messageId);
            toast('Removed');
          }}
          onScroll={handleListScroll}
          onOpenProject={(projectId, highlightId) =>
          router.push(
            highlightId
              ? ({ pathname: '/chat/[id]', params: { id: projectId, highlightId } } as any)
              : (`/chat/${projectId}` as any)
          )
        }
        />
      ) : hubMode === 'spend' ? (
        <ExpensesPanel
          expenses={expenses}
          moneyAccounts={moneyAccounts}
          moneyAccountGroups={moneyAccountGroups}
          customMoneyCategories={customMoneyCategories}
          moneySubcategories={moneySubcategories}
          moneyTags={moneyTags}
          spendDailyNotes={spendDailyNotes}
          defaultCurrency={defaultCurrency}
          messages={allMessages}
          projects={projects}
          palette={palette}
          isLight={isLight}
          accent={getHubTabAccent('spend', hubTabColors, isLight)}
          searchOpen={spendSearchOpen}
          onCloseSearch={() => setSpendSearchOpen(false)}
          bottomInset={insets.bottom}
          settingsOpen={spendSettingsOpen}
          onCloseSettings={() => setSpendSettingsOpen(false)}
          onOpenSettings={() => setSpendSettingsOpen(true)}
          onSaveExpenses={saveExpenses}
          onSaveAccounts={saveMoneyAccounts}
          onSaveAccountGroups={saveMoneyAccountGroups}
          onSaveCustomCategories={saveCustomMoneyCategories}
          onSaveSubcategories={saveMoneySubcategories}
          onSaveMoneyTags={saveMoneyTags}
          onSaveSpendDailyNotes={saveSpendDailyNotes}
          onSaveDefaultCurrency={saveDefaultCurrency}
          onScroll={handleListScroll}
          onToast={toast}
        />
      ) : (
      <View style={{ flex: 1, backgroundColor: 'transparent' }}>
        {/* Manage Categories Dropdown */}
        {catDropdownOpen ? (
          <View
            style={{
              backgroundColor: palette.glassElevated,
              borderColor: palette.glassBorder,
              borderWidth: 1,
            }}
            className="mx-4 mt-2.5 p-2.5 rounded-2xl gap-1"
          >
            <Text
              style={{ color: palette.textMuted }}
              className="text-xs font-bold uppercase px-2 mb-1"
            >
              Manage Categories (tap to edit)
            </Text>
            {categories.map((c) => {
              const hidden = hiddenSet.has(c.id);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => {
                    setCatDropdownOpen(false);
                    setEditingCat(c);
                    setCatModalOpen(true);
                  }}
                  className="flex-row items-center justify-between px-2.5 py-2 rounded-xl"
                >
                  <View className="flex-row items-center gap-2">
                    <Text>{c.icon || '📂'}</Text>
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                      {c.name}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1.5">
                    {hidden ? (
                      <Text style={{ color: '#F59E0B' }} className="text-xs font-semibold">
                        Hidden from All
                      </Text>
                    ) : null}
                    <ChevronRight size={14} color={palette.textMuted} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Notes Numbers-First Hero KPI Strip (matches Spend hierarchy) */}
        <View className="px-4 pt-3 pb-2 gap-2">
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => openSmart('pending')}
              style={{
                flex: 1,
                backgroundColor: isLight ? 'rgba(245,158,11,0.12)' : 'rgba(245,158,11,0.12)',
                borderColor: 'rgba(245,158,11,0.28)',
                borderWidth: 1,
              }}
              className="rounded-2xl p-2 items-center"
            >
              <Text style={{ color: isLight ? '#B45309' : '#FDE68A' }} className="text-xs font-semibold uppercase" numberOfLines={1}>
                Pending
              </Text>
              <Text
                style={{ color: isLight ? '#B45309' : '#FDE68A', fontVariant: ['tabular-nums'] }}
                className="text-2xl font-extrabold mt-0.5"
              >
                {smartCounts.pending}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => openSmart('reminders')}
              style={{
                flex: 1,
                backgroundColor: isLight ? 'rgba(14,165,233,0.1)' : 'rgba(14,165,233,0.12)',
                borderColor: 'rgba(14,165,233,0.28)',
                borderWidth: 1,
              }}
              className="rounded-2xl p-2 items-center"
            >
              <Text style={{ color: palette.fgSky }} className="text-xs font-semibold uppercase" numberOfLines={1}>
                Remind
              </Text>
              <Text
                style={{ color: palette.fgSky, fontVariant: ['tabular-nums'] }}
                className="text-2xl font-extrabold mt-0.5"
              >
                {smartCounts.reminders}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSelectedCat('all')}
              style={{
                flex: 1,
                backgroundColor: getHubTabAccent('chats', hubTabColors, isLight).soft,
                borderColor: getHubTabAccent('chats', hubTabColors, isLight).border,
                borderWidth: 1,
              }}
              className="rounded-2xl p-2 items-center"
            >
              <Text
                style={{ color: getHubTabAccent('chats', hubTabColors, isLight).fg }}
                className="text-xs font-semibold uppercase"
                numberOfLines={1}
              >
                Threads
              </Text>
              <Text
                style={{
                  color: getHubTabAccent('chats', hubTabColors, isLight).fg,
                  fontVariant: ['tabular-nums'],
                }}
                className="text-2xl font-extrabold mt-0.5"
              >
                {activeProjects.length}
              </Text>
            </Pressable>
          </View>
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => openSmart('starred')}
              style={{
                flex: 1,
                backgroundColor: palette.glassBg,
                borderColor: palette.glassBorder,
                borderWidth: 1,
              }}
              className="flex-row items-center justify-center gap-1.5 py-1.5 px-3 rounded-full"
            >
              <Star size={13} color="#EAB308" />
              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                Starred
              </Text>
              <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                {smartCounts.starred}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => openSmart('voice')}
              style={{
                flex: 1,
                backgroundColor: palette.glassBg,
                borderColor: palette.glassBorder,
                borderWidth: 1,
              }}
              className="flex-row items-center justify-center gap-1.5 py-1.5 px-3 rounded-full"
            >
              <Mic size={13} color={palette.fgEmerald} />
              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                Voice
              </Text>
              <Text style={{ color: palette.textPrimary, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
                {smartCounts.voice}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Smart Views 2x2 Dropdown */}
        {smartMenuOpen ? (
          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="mx-4 mb-2.5 p-2.5 rounded-2xl flex-row flex-wrap gap-2"
          >
            {(
              [
                { id: 'pending', label: 'Pending', count: smartCounts.pending, color: '#F59E0B', Icon: Clock },
                { id: 'reminders', label: 'Reminders', count: smartCounts.reminders, color: '#10B981', Icon: AlarmClock },
                { id: 'starred', label: 'Starred', count: smartCounts.starred, color: '#EAB308', Icon: Star },
                { id: 'voice', label: 'Voice Notes', count: smartCounts.voice, color: '#38BDF8', Icon: Mic },
              ] as const
            ).map(({ id, label, count, color, Icon }) => (
              <Pressable
                key={id}
                onPress={() => openSmart(id)}
                style={{
                  width: '48.3%',
                  backgroundColor: isLight ? '#E8F0E9' : '#1A211D',
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="flex-row items-center justify-between px-3 py-2.5 rounded-xl"
              >
                <View className="flex-row items-center gap-2">
                  <Icon size={15} color={color} />
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    {label}
                  </Text>
                </View>
                <Text
                  style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }}
                  className="text-xs font-bold"
                >
                  {count}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Project List */}
        <FlatList
          data={activeProjects}
          keyExtractor={(item) => item.id}
          renderItem={renderProject}
          onScroll={handleListScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 84, paddingTop: 2 }}
          refreshControl={
            <RefreshControl
              refreshing={syncing}
              onRefresh={() => refreshWorkspace()}
              tintColor={palette.accent}
            />
          }
          ListEmptyComponent={
            <View className="items-center justify-center py-16 px-8">
              <Text className="text-4xl mb-2">💬</Text>
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                {filterQuery.trim() ? 'No matching projects found' : 'No projects here yet'}
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                {filterQuery.trim()
                  ? 'Try a different keyword or search across all tasks.'
                  : 'Tap + below to start your first task chat thread.'}
              </Text>
            </View>
          }
          ListFooterComponent={
            archivedProjects.length > 0 ? (
              <View className="mt-2 px-4">
                <Pressable
                  onPress={() => setShowArchived((v) => !v)}
                  style={{
                    backgroundColor: isLight ? '#E8F0E9' : '#161D19',
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center justify-between px-3.5 py-2.5 rounded-2xl mb-2"
                >
                  <View className="flex-row items-center gap-2">
                    <Archive size={15} color={palette.textSecondary} />
                    <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                      Archived ({archivedProjects.length})
                    </Text>
                  </View>
                  <ChevronRight
                    size={15}
                    color={palette.textSecondary}
                    style={{ transform: [{ rotate: showArchived ? '90deg' : '0deg' }] }}
                  />
                </Pressable>
                {showArchived
                  ? archivedProjects.map((p) => (
                      <View key={p.id} className="-mx-4 opacity-80">
                        {renderProject({ item: p })}
                      </View>
                    ))
                  : null}
              </View>
            ) : null
          }
        />

        {/* WhatsApp-Style Floating Action Button (Fabric-safe) */}
        <FloatingActionButton
          onPress={() => setFabMenuOpen(true)}
          accessibilityLabel="New project or folder"
          backgroundColor={getHubTabAccent('chats', hubTabColors, isLight).solidBg}
          iconColor={getHubTabAccent('chats', hubTabColors, isLight).onSolid}
          bottom={Math.max(insets.bottom, 16) + 14}
        />
      </View>
      )}

      {/* Contextual Top Three-Dot Menu */}
      <ThemedActionSheet
        visible={topMenuOpen}
        palette={palette}
        title={
          hubMode === 'spend'
            ? 'Spend Options'
            : hubMode === 'saves'
              ? 'Saves Options'
              : 'Notes Options'
        }
        onClose={() => setTopMenuOpen(false)}
        actions={[
          ...(hubMode === 'chats'
            ? [
                {
                  label: 'New Project',
                  subtitle: 'Tasks, reminders & voice notes',
                  icon: CheckSquare,
                  accent: true,
                  onPress: () => {
                    setEditingProj(null);
                    setProjDefaultFolder(false);
                    setProjLockType(false);
                    setProjModalOpen(true);
                  },
                },
              ]
            : hubMode === 'saves'
              ? [
                  {
                    label: 'Add Folder',
                    subtitle: 'Save reels, shopping links & notes for later',
                    icon: FolderPlus,
                    iconColor: getHubTabAccent('saves', hubTabColors, isLight).fg,
                    onPress: () => {
                      setEditingProj(null);
                      setProjDefaultFolder(true);
                      setProjLockType(true);
                      setProjModalOpen(true);
                    },
                  },
                ]
              : [
                  {
                    label: 'Spend Settings',
                    subtitle: 'Groups, accounts, categories & currency',
                    icon: Wallet,
                    iconColor: '#F59E0B',
                    onPress: () => setSpendSettingsOpen(true),
                  },
                ]),
          {
            label: 'Reorder Tabs & Startup',
            subtitle: 'Move Spend, Notes or Saves & pick opening tab',
            icon: ArrowLeftRight,
            iconColor: palette.fgEmerald,
            onPress: () => {
              setHeaderCollapsed(false);
              dismissNavTip();
              setNavEditMode(true);
            },
          },
          {
            label: 'Global Settings',
            subtitle: 'Storage Manager, Cloud Sync, Theme & Security',
            icon: Settings,
            onPress: () => setSettingsOpen(true),
          },
        ]}
      />

      {/* WhatsApp-Style Quick Create Sheet */}
      <ThemedActionSheet
        visible={fabMenuOpen}
        palette={palette}
        title="Create New"
        subtitle="Start a task project, saved link folder, or category"
        onClose={() => setFabMenuOpen(false)}
        actions={[
          {
            label: 'New Project',
            subtitle: 'Tasks, checklists, voice notes & reminders',
            icon: CheckSquare,
            accent: true,
            onPress: () => {
              setEditingProj(null);
              setProjDefaultFolder(false);
              setProjLockType(false);
              setProjModalOpen(true);
            },
          },
          {
            label: 'New Folder',
            subtitle: 'Save reels, shopping links & videos for later',
            icon: Bookmark,
            iconColor: palette.fgSky,
            onPress: () => {
              setEditingProj(null);
              setProjDefaultFolder(true);
              setProjLockType(false);
              setProjModalOpen(true);
            },
          },
          {
            label: 'New Category',
            subtitle: 'Group projects & folders into tabs',
            icon: FolderPlus,
            onPress: () => {
              setEditingCat(null);
              setCatModalOpen(true);
            },
          },
        ]}
      />

      {/* Themed Project / Folder Options Sheet */}
      <ThemedActionSheet
        visible={actionProject !== null}
        palette={palette}
        title={actionProject?.name || ''}
        subtitle={
          actionProject
            ? folderSet.has(actionProject.id)
              ? `Saved Folder · ${actionProject.message_count ?? actionProject.total_tasks ?? 0} saved`
              : `${actionProject.pending_count || 0} pending · ${actionProject.done_count || 0} done`
            : undefined
        }
        headerIcon={
          actionProject ? (
            <View
              style={{
                backgroundColor: `${actionProject.color || '#10B981'}26`,
              }}
              className="w-10 h-10 rounded-full items-center justify-center"
            >
              <Text className="text-lg">{actionProject.icon || '📁'}</Text>
            </View>
          ) : undefined
        }
        onClose={() => setActionProject(null)}
        actions={
          actionProject
            ? [
                {
                  label: folderSet.has(actionProject.id)
                    ? 'Edit Folder Details'
                    : 'Edit Project Details',
                  subtitle: 'Rename, change type, category or visibility',
                  icon: Edit3,
                  onPress: () => {
                    setEditingProj(actionProject);
                    setProjDefaultFolder(folderSet.has(actionProject.id));
                    setProjLockType(false);
                    setProjModalOpen(true);
                  },
                },
                {
                  label: actionProject.is_pinned ? 'Unpin' : 'Pin to Top',
                  icon: Pin,
                  accent: !actionProject.is_pinned,
                  onPress: () =>
                    updateProject(actionProject.id, { is_pinned: !actionProject.is_pinned }),
                },
                {
                  label: actionProject.is_archived
                    ? 'Restore from Archive'
                    : folderSet.has(actionProject.id)
                      ? 'Archive Folder'
                      : 'Archive Project',
                  icon: Archive,
                  onPress: () =>
                    updateProject(actionProject.id, { is_archived: !actionProject.is_archived }),
                },
                {
                  label: folderSet.has(actionProject.id) ? 'Clear Folder' : 'Clear Chat',
                  icon: Eraser,
                  iconColor: '#F59E0B',
                  onPress: () =>
                    setConfirmState({
                      title: folderSet.has(actionProject.id) ? 'Clear folder?' : 'Clear chat?',
                      message: `Delete all saved items inside "${actionProject.name}"?`,
                      confirmLabel: 'Clear',
                      danger: true,
                      onConfirm: async () => {
                        await clearProjectMessages(actionProject.id);
                        toast(folderSet.has(actionProject.id) ? 'Folder cleared' : 'Chat cleared');
                      },
                    }),
                },
                {
                  label: folderSet.has(actionProject.id) ? 'Delete Folder' : 'Delete Project',
                  icon: Trash2,
                  danger: true,
                  onPress: () =>
                    setConfirmState({
                      title: folderSet.has(actionProject.id) ? 'Delete folder?' : 'Delete project?',
                      message: `Permanently delete "${actionProject.name}" and all its items?`,
                      confirmLabel: 'Delete',
                      danger: true,
                      onConfirm: async () => {
                        await deleteProject(actionProject.id);
                        toast(
                          folderSet.has(actionProject.id) ? 'Folder deleted' : 'Project deleted'
                        );
                      },
                    }),
                },
              ]
            : []
        }
      />

      <ThemedConfirmModal
        visible={confirmState !== null}
        palette={palette}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        danger={confirmState?.danger}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const fn = confirmState?.onConfirm;
          setConfirmState(null);
          if (fn) await fn();
        }}
      />

      {/* Modals */}
      <GlobalSearchModal
        visible={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenProject={(projectId, highlightId) =>
          router.push(
            highlightId
              ? ({ pathname: '/chat/[id]', params: { id: projectId, highlightId } } as any)
              : (`/chat/${projectId}` as any)
          )
        }
      />
      <SettingsModal
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onOpenCloud={() => setCloudOpen(true)}
        onOpenStorage={() => setStorageOpen(true)}
        onOpenWallpaper={() => setWallpaperOpen(true)}
      />
      <CloudSyncModal visible={cloudOpen} onClose={() => setCloudOpen(false)} />
      <StorageAnalyzerModal visible={storageOpen} onClose={() => setStorageOpen(false)} />
      <WallpaperModal visible={wallpaperOpen} onClose={() => setWallpaperOpen(false)} />
      <CategoryModal
        visible={catModalOpen}
        editingCategory={editingCat}
        onClose={() => setCatModalOpen(false)}
      />
      <ProjectModal
        visible={projModalOpen}
        editingProject={editingProj}
        defaultCategoryId={selectedCat}
        defaultIsFolder={projDefaultFolder}
        lockThreadType={projLockType}
        onClose={() => {
          setProjModalOpen(false);
          setEditingProj(null);
          setProjLockType(false);
        }}
      />
    </SafeAreaView>
  );
}
