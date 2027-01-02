import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import {
  ArrowDown,
  ArrowLeft,
  Bookmark,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  Info,
  Mic,
  MoreVertical,
  Palette,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { AmbientBackdrop } from '../../src/components/AmbientBackdrop';
import { ChatComposer } from '../../src/components/ChatComposer';
import { ChatWallpaperLayer } from '../../src/components/ChatWallpaperLayer';
import { MessageCard } from '../../src/components/MessageCard';
import { ProjectModal } from '../../src/components/ProjectModal';
import { StatusIcon } from '../../src/components/StatusIcon';
import { StickerPickerModal } from '../../src/components/StickerPickerModal';
import { ThemedActionSheet, ThemedConfirmModal, type ConfirmState } from '../../src/components/ThemedSheet';
import { WallpaperModal } from '../../src/components/WallpaperModal';
import { useTaskChat } from '../../src/context/TaskChatContext';
import { formatDateDivider, getDateKey } from '../../src/lib/constants';
import { filterProjectMessages } from '../../src/lib/helpers';
import { getHubTabAccent } from '../../src/lib/superFeatures';
import type { Message, TaskStatus } from '../../src/lib/types';

const DARK_ACCENTS = new Set(['#ef4444', '#6366f1', '#8b5cf6', '#ec4899', '#e11d48', '#0284c7']);
function getContrastFg(hex: string) {
  return DARK_ACCENTS.has(String(hex || '').toLowerCase()) ? '#ffffff' : '#020617';
}

export default function ProjectChatScreen() {
  const { id, highlightId } = useLocalSearchParams<{ id: string; highlightId?: string }>();
  const router = useRouter();
  const listRef = useRef<FlatList<Message>>(null);

  const {
    palette,
    isLight,
    prefs,
    hubTabColors,
    projects,
    folderProjectIds,
    allMessages,
    defaultRemindType,
    sendMessage,
    retryFailedMessage,
    updateMessage,
    toggleReaction,
    moveMessage,
    deleteMessage,
    deleteMessagesBulk,
    updateMessagesStatusBulk,
    clearProjectMessages,
    deleteProject,
    toast,
  } = useTaskChat();

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [inChatQuery, setInChatQuery] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [stickerTarget, setStickerTarget] = useState<Message | null>(null);
  const [projModalOpen, setProjModalOpen] = useState(false);
  const [wallpaperOpen, setWallpaperOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pinsExpanded, setPinsExpanded] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const isNearBottomRef = useRef(true);
  const initialScrolledRef = useRef(false);
  const prevCountRef = useRef(0);

  useEffect(() => {
    initialScrolledRef.current = false;
    prevCountRef.current = 0;
    isNearBottomRef.current = true;
    setShowScrollBottom(false);
    setSearchOpen(false);
    setInChatQuery('');
    setReplyTo(null);
    setSelectMode(false);
    setSelectedIds([]);
    setStatusFilter('all');
    setTypeFilter('');
    setPinnedOnly(false);
    setPinsExpanded(false);
  }, [id]);

  const project = useMemo(() => projects.find((p) => p.id === id) || null, [projects, id]);
  const isFolder = Boolean(project && folderProjectIds.includes(project.id));
  const accentColor = project?.color || (isFolder ? '#0ea5e9' : '#10b981');
  const activeChipFg = getContrastFg(accentColor);
  const savedCount = project ? (project.message_count ?? project.total_tasks ?? 0) : 0;

  const rawProjectMessages = useMemo(
    () => allMessages.filter((m) => m.project_id === id),
    [allMessages, id]
  );

  const filteredMessages = useMemo(
    () =>
      filterProjectMessages(rawProjectMessages, {
        status: statusFilter,
        type: typeFilter,
        pinned: pinnedOnly,
        q: inChatQuery,
      }),
    [rawProjectMessages, statusFilter, typeFilter, pinnedOnly, inChatQuery]
  );

  const handleListScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
    const distance = contentSize.height - contentOffset.y - layoutMeasurement.height;
    const near = distance < 140;
    isNearBottomRef.current = near;
    setShowScrollBottom(!near && filteredMessages.length > 4);
  };

  const pinnedMessages = useMemo(
    () => rawProjectMessages.filter((m) => m.is_pinned),
    [rawProjectMessages]
  );
  const pinnedCount = pinnedMessages.length;

  function jumpToMessage(targetId: string) {
    const idx = filteredMessages.findIndex((m) => m.id === targetId);
    if (idx >= 0) {
      setHighlightedId(targetId);
      try {
        listRef.current?.scrollToIndex({ index: idx, animated: true, viewPosition: 0.45 });
      } catch {
        // fallback handled by onScrollToIndexFailed
      }
      setTimeout(() => setHighlightedId((cur) => (cur === targetId ? null : cur)), 1800);
    } else if (statusFilter !== 'all' || typeFilter || pinnedOnly || inChatQuery) {
      setStatusFilter('all');
      setTypeFilter('');
      setPinnedOnly(false);
      setInChatQuery('');
      setHighlightedId(targetId);
      setTimeout(() => setHighlightedId((cur) => (cur === targetId ? null : cur)), 1800);
    }
  }

  useEffect(() => {
    if (!highlightId || filteredMessages.length === 0) return;
    const t = setTimeout(() => {
      jumpToMessage(String(highlightId));
    }, 260);
    return () => clearTimeout(t);
  }, [highlightId, id, filteredMessages.length]);

  function toggleSelect(msgId: string) {
    setSelectedIds((prev) =>
      prev.includes(msgId) ? prev.filter((x) => x !== msgId) : [...prev, msgId]
    );
  }

  async function handleExportChat() {
    setMenuOpen(false);
    if (!project) return;
    try {
      const lines = rawProjectMessages.map(
        (m) =>
          `[${m.created_at}] [${m.status.toUpperCase()}] ${
            m.type === 'voice' ? `(Voice ${Math.round((m.duration_ms || 0) / 1000)}s) ` : ''
          }${m.content || m.attachment_name || ''}`
      );
      const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}selfspace-${project.name.replace(/[^a-z0-9]/gi, '_')}.txt`;
      await FileSystem.writeAsStringAsync(dest, `${project.name}\n\n${lines.join('\n')}`);
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(dest, { mimeType: 'text/plain' });
      } else {
        toast('Exported chat to cache');
      }
    } catch {
      toast('Failed to export chat');
    }
  }

  function handleClearChat(onlyDone = false) {
    setMenuOpen(false);
    if (!project) return;
    setConfirmState({
      title: onlyDone ? 'Clear done tasks?' : isFolder ? 'Clear folder?' : 'Clear all tasks?',
      message: onlyDone
        ? `Remove all completed tasks in "${project.name}"?`
        : `Remove all items and media inside "${project.name}"?`,
      confirmLabel: 'Clear',
      danger: true,
      onConfirm: async () => {
        await clearProjectMessages(project.id, { onlyDone });
        toast(onlyDone ? 'Cleared completed tasks' : isFolder ? 'Folder cleared' : 'Chat cleared');
      },
    });
  }

  function handleDeleteProject() {
    setMenuOpen(false);
    if (!project) return;
    setConfirmState({
      title: isFolder ? 'Delete folder?' : 'Delete project?',
      message: `Permanently delete "${project.name}" and all its items?`,
      confirmLabel: 'Delete',
      danger: true,
      onConfirm: async () => {
        await deleteProject(project.id);
        toast(isFolder ? 'Folder deleted' : 'Project deleted');
        router.back();
      },
    });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.bgApp }}>
      <AmbientBackdrop color={getHubTabAccent(isFolder ? 'saves' : 'chats', hubTabColors, isLight).dot} isLight={isLight} />
      {/* Header with 3px accent top bar + 40x40 ringed avatar + inline Done/Saved pill */}
      <View
        style={{
          backgroundColor: palette.glassHeader,
          borderTopColor: accentColor,
          borderTopWidth: 3,
          borderBottomColor: `${accentColor}44`,
          borderBottomWidth: 1,
        }}
        className="px-2 py-2 flex-row items-center justify-between gap-2"
      >
        <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
          <Pressable onPress={() => router.back()} className="p-2" hitSlop={8}>
            <ArrowLeft size={21} color={palette.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => setProjModalOpen(true)}
            className="flex-row items-center gap-2.5 flex-1 min-w-0"
          >
            <View
              style={{
                backgroundColor: `${accentColor}24`,
                borderColor: `${accentColor}58`,
                borderWidth: 1,
              }}
              className="w-10 h-10 rounded-full items-center justify-center shrink-0"
            >
              <Text className="text-lg">{project?.icon || (isFolder ? '🔖' : '📁')}</Text>
            </View>
            <View className="flex-1 min-w-0">
              <View className="flex-row items-center gap-1.5">
                <Text
                  style={{ color: palette.textPrimary }}
                  className="text-base font-bold flex-shrink"
                  numberOfLines={1}
                >
                  {project?.name || 'Project'}
                </Text>
                {project && (isFolder || (project.total_tasks || 0) > 0) ? (
                  <View
                    style={{
                      backgroundColor: isFolder ? 'rgba(168,85,247,0.18)' : `${accentColor}24`,
                    }}
                    className="px-2 py-0.5 rounded-md shrink-0"
                  >
                    <Text
                      style={{
                        color: isFolder ? (isLight ? '#7E22CE' : '#C084FC') : accentColor,
                        fontVariant: ['tabular-nums'],
                      }}
                      className="text-xs font-bold"
                    >
                      {isFolder
                        ? `${savedCount} Saved`
                        : `${project.done_count || 0}/${project.total_tasks || 0} Done`}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ color: palette.textSecondary }} className="text-xs" numberOfLines={1}>
                {project?.description ||
                  (project
                    ? isFolder
                      ? `${savedCount} saved links, reels & notes · Tap for info`
                      : `${project.pending_count || 0} active · ${project.voice_count || 0} voice · Tap for info`
                    : 'Tap for details')}
              </Text>
            </View>
          </Pressable>
        </View>

        <View className="flex-row items-center">
          <Pressable
            onPress={() => {
              setSearchOpen((v) => {
                if (v) setInChatQuery('');
                return !v;
              });
            }}
            className="p-2"
            hitSlop={8}
          >
            {searchOpen ? (
              <X size={19} color={palette.textPrimary} />
            ) : (
              <Search size={19} color={palette.textPrimary} />
            )}
          </Pressable>
          <Pressable onPress={() => setMenuOpen(true)} className="p-2" hitSlop={8}>
            <MoreVertical size={20} color={palette.textPrimary} />
          </Pressable>
        </View>
      </View>

      {/* In-Chat Search Bar */}
      {searchOpen ? (
        <View
          style={{
            backgroundColor: palette.bgHeader,
            borderBottomColor: palette.borderSubtle,
            borderBottomWidth: 1,
          }}
          className="px-3 py-2 flex-row items-center gap-2"
        >
          <View
            style={{ backgroundColor: palette.bgInputField }}
            className="flex-1 flex-row items-center px-3 rounded-xl"
          >
            <Search size={14} color={palette.textSecondary} />
            <TextInput
              value={inChatQuery}
              onChangeText={setInChatQuery}
              placeholder="Search inside this chat…"
              placeholderTextColor={palette.textMuted}
              autoFocus
              style={{ color: palette.textPrimary, flex: 1, paddingVertical: 7, marginLeft: 7, fontSize: 13 }}
            />
            {inChatQuery ? (
              <Pressable onPress={() => setInChatQuery('')} hitSlop={8}>
                <X size={14} color={palette.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* Bulk Select Bar OR Filter Chips */}
      {selectMode ? (
        <View
          style={{
            backgroundColor: 'rgba(16,185,129,0.14)',
            borderBottomColor: 'rgba(16,185,129,0.32)',
            borderBottomWidth: 1,
          }}
          className="flex-row items-center justify-between px-3 py-2 gap-2"
        >
          <View className="flex-row items-center gap-2">
            <Text style={{ color: palette.fgEmerald, fontVariant: ['tabular-nums'] }} className="text-xs font-bold">
              {selectedIds.length} selected
            </Text>
            <Pressable
              onPress={() => {
                const allSel =
                  filteredMessages.length > 0 &&
                  filteredMessages.every((m) => selectedIds.includes(m.id));
                setSelectedIds(allSel ? [] : filteredMessages.map((m) => m.id));
              }}
              style={{ backgroundColor: palette.surfaceElevated }}
              className="px-2 py-1 rounded-lg"
            >
              <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                {filteredMessages.length > 0 &&
                filteredMessages.every((m) => selectedIds.includes(m.id))
                  ? 'Unselect All'
                  : 'Select All'}
              </Text>
            </Pressable>
          </View>
          <View className="flex-row items-center gap-1.5">
            {!isFolder ? (
              <Pressable
                disabled={selectedIds.length === 0}
                onPress={async () => {
                  if (selectedIds.length) {
                    await updateMessagesStatusBulk(selectedIds, 'done');
                    toast(`Marked ${selectedIds.length} done`);
                  }
                  setSelectMode(false);
                  setSelectedIds([]);
                }}
                style={{ opacity: selectedIds.length === 0 ? 0.4 : 1 }}
                className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600"
              >
                <Check size={13} color="#fff" />
                <Text className="text-white text-xs font-bold">Done</Text>
              </Pressable>
            ) : null}
            <Pressable
              disabled={selectedIds.length === 0}
              onPress={() => {
                if (!selectedIds.length) return;
                setConfirmState({
                  title: 'Delete selected?',
                  message: `Permanently delete ${selectedIds.length} selected item(s)?`,
                  confirmLabel: 'Delete',
                  danger: true,
                  onConfirm: async () => {
                    await deleteMessagesBulk(selectedIds);
                    setSelectMode(false);
                    setSelectedIds([]);
                  },
                });
              }}
              style={{ opacity: selectedIds.length === 0 ? 0.4 : 1 }}
              className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20"
            >
              <Trash2 size={13} color="#fb7185" />
              <Text style={{ color: palette.fgRose }} className="text-xs font-bold">Delete</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectMode(false);
                setSelectedIds([]);
              }}
              className="p-1.5"
            >
              <X size={16} color={palette.textSecondary} />
            </Pressable>
          </View>
        </View>
      ) : (
        <View
          style={{ backgroundColor: palette.glassHeader, borderBottomColor: palette.glassBorder, borderBottomWidth: 1 }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 6, gap: 6 }}>
            {(isFolder
              ? [{ id: 'all', label: 'All' }]
              : [
                  { id: 'all', label: 'All' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'working', label: 'Working' },
                  { id: 'due', label: 'Due' },
                  { id: 'done', label: 'Done' },
                  { id: 'not_happened', label: 'Not Happened' },
                ]
            ).map((chip) => {
              const active = statusFilter === chip.id && !typeFilter && !pinnedOnly;
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => {
                    setStatusFilter(chip.id);
                    setTypeFilter('');
                    setPinnedOnly(false);
                  }}
                  style={{
                    backgroundColor: active ? accentColor : palette.bgActive,
                    borderColor: active ? accentColor : palette.borderSubtle,
                    borderWidth: 1,
                    minHeight: 34,
                  }}
                  className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg"
                >
                  {chip.id !== 'all' ? (
                    <StatusIcon
                      status={chip.id}
                      size={12}
                      color={active ? activeChipFg : palette.textSecondary}
                    />
                  ) : null}
                  <Text
                    style={{ color: active ? activeChipFg : palette.textSecondary }}
                    className="text-xs font-semibold"
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => {
                setTypeFilter((v) => (v === 'voice' ? '' : 'voice'));
                setStatusFilter('all');
                setPinnedOnly(false);
              }}
              style={{
                backgroundColor: typeFilter === 'voice' ? accentColor : palette.bgActive,
                borderColor: typeFilter === 'voice' ? accentColor : palette.borderSubtle,
                borderWidth: 1,
                minHeight: 34,
              }}
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg"
            >
              <Mic size={12} color={typeFilter === 'voice' ? activeChipFg : palette.textSecondary} />
              <Text
                style={{ color: typeFilter === 'voice' ? activeChipFg : palette.textSecondary }}
                className="text-xs font-semibold"
              >
                Voice
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setPinnedOnly((v) => !v);
                setStatusFilter('all');
                setTypeFilter('');
              }}
              style={{
                backgroundColor: pinnedOnly ? accentColor : palette.bgActive,
                borderColor: pinnedOnly ? accentColor : palette.borderSubtle,
                borderWidth: 1,
                minHeight: 34,
              }}
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg"
            >
              <Pin size={12} color={pinnedOnly ? activeChipFg : palette.textSecondary} />
              <Text
                style={{ color: pinnedOnly ? activeChipFg : palette.textSecondary }}
                className="text-xs font-semibold"
              >
                Pinned{pinnedCount > 0 ? ` (${pinnedCount})` : ''}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      )}

      {/* Collapsible Pinned Messages Banner */}
      {pinnedMessages.length > 0 ? (
        <View
          style={{
            backgroundColor: 'rgba(16,185,129,0.1)',
            borderBottomColor: 'rgba(16,185,129,0.22)',
            borderBottomWidth: 1,
          }}
          className="px-3 py-1.5"
        >
          <Pressable
            onPress={() =>
              pinnedMessages.length === 1
                ? jumpToMessage(pinnedMessages[0].id)
                : setPinsExpanded((v) => !v)
            }
            className="flex-row items-center justify-between gap-2"
          >
            <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
              <Pin size={13} color={palette.fgEmerald} />
              <Text
                style={{ color: palette.fgEmerald }}
                className="text-xs font-semibold flex-1"
                numberOfLines={1}
              >
                {pinnedMessages.length === 1
                  ? `Pinned: ${pinnedMessages[0].content || 'Voice task'}`
                  : `${pinnedMessages.length} Pinned Tasks`}
              </Text>
            </View>
            {pinnedMessages.length > 1 ? (
              pinsExpanded ? (
                <ChevronUp size={15} color={palette.fgEmerald} />
              ) : (
                <ChevronDown size={15} color={palette.fgEmerald} />
              )
            ) : null}
          </Pressable>
          {pinsExpanded && pinnedMessages.length > 1 ? (
            <View className="mt-1.5 gap-1 pl-5">
              {pinnedMessages.map((pm) => (
                <Pressable key={pm.id} onPress={() => jumpToMessage(pm.id)}>
                  <Text style={{ color: palette.textPrimary }} className="text-xs" numberOfLines={1}>
                    {pm.content ? `• ${pm.content}` : '• Voice note'}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Chat Area with Wallpaper + KeyboardAvoidingView */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <View style={{ flex: 1, position: 'relative' }}>
          <ChatWallpaperLayer prefs={prefs} isLight={isLight} />
          <FlatList
            ref={listRef}
            data={filteredMessages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ paddingVertical: 10 }}
            onScroll={handleListScroll}
            scrollEventThrottle={100}
            onScrollToIndexFailed={(info) => {
              setTimeout(() => {
                listRef.current?.scrollToOffset({
                  offset: Math.max(0, info.averageItemLength * info.index - 80),
                  animated: true,
                });
              }, 120);
            }}
            onContentSizeChange={() => {
              if (filteredMessages.length === 0) {
                prevCountRef.current = 0;
                return;
              }
              const addedNew = filteredMessages.length > prevCountRef.current;
              prevCountRef.current = filteredMessages.length;
              if (highlightId) {
                initialScrolledRef.current = true;
                return;
              }
              if (!initialScrolledRef.current) {
                initialScrolledRef.current = true;
                listRef.current?.scrollToEnd({ animated: false });
              } else if (addedNew && isNearBottomRef.current) {
                listRef.current?.scrollToEnd({ animated: true });
              }
            }}
            renderItem={({ item, index }) => {
              const curKey = getDateKey(item.created_at);
              const prevKey = index > 0 ? getDateKey(filteredMessages[index - 1].created_at) : '';
              const showDivider = Boolean(curKey && curKey !== prevKey);
              return (
                <View
                  style={
                    highlightedId === item.id
                      ? { backgroundColor: 'rgba(16,185,129,0.18)', borderRadius: 14 }
                      : undefined
                  }
                >
                  {showDivider ? (
                    <View className="items-center my-2">
                      <View
                        style={{
                          backgroundColor: palette.glassHeader,
                          borderColor: palette.glassBorder,
                          borderWidth: 1,
                        }}
                        className="px-3 py-1 rounded-full"
                      >
                        <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                          {formatDateDivider(item.created_at)}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <MessageCard
                    message={item}
                    isFolder={isFolder}
                    palette={palette}
                    isLight={isLight}
                    selectMode={selectMode}
                    selected={selectedIds.includes(item.id)}
                    projects={projects}
                    onToggleSelect={toggleSelect}
                    onStatusChange={(mid, nextStatus: TaskStatus) =>
                      updateMessage(mid, { status: nextStatus })
                    }
                    onUpdate={updateMessage}
                    onDelete={deleteMessage}
                    onReply={(msg) => setReplyTo(msg)}
                    onJumpToMessage={jumpToMessage}
                    onOpenStickerPicker={(msg) => setStickerTarget(msg)}
                    onToggleReaction={toggleReaction}
                    onMoveMessage={moveMessage}
                    onRetry={retryFailedMessage}
                    onToast={toast}
                  />
                </View>
              );
            }}
            ListEmptyComponent={
              <View className="items-center justify-center py-16 px-6">
                <View
                  style={{
                    backgroundColor: palette.bgModal,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="w-full max-w-[310px] rounded-2xl p-6 items-center"
                >
                  <Text className="text-3xl mb-2">{project?.icon || (isFolder ? '🔖' : '💬')}</Text>
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-bold text-center">
                    {statusFilter !== 'all' || typeFilter || pinnedOnly || inChatQuery
                      ? 'No matching tasks for this filter'
                      : isFolder
                        ? `Start saving items to ${project?.name || 'this folder'}`
                        : `Start adding tasks to ${project?.name || 'this project'}`}
                  </Text>
                  <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1.5 leading-4">
                    {isFolder
                      ? 'Paste reels, shopping links, articles, photos, or notes to save for later.'
                      : 'Send a text task, drop a voice note, or schedule a reminder below.'}
                  </Text>
                </View>
              </View>
            }
          />
          {showScrollBottom ? (
            <Pressable
              onPress={() => {
                isNearBottomRef.current = true;
                setShowScrollBottom(false);
                listRef.current?.scrollToEnd({ animated: true });
              }}
              accessibilityLabel="Scroll to latest"
              style={{
                position: 'absolute',
                right: 14,
                bottom: 14,
                backgroundColor: palette.bgHeader,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                elevation: 5,
              }}
              className="w-10 h-10 rounded-full items-center justify-center"
            >
              <ArrowDown size={19} color={palette.textPrimary} />
            </Pressable>
          ) : null}
        </View>

        <ChatComposer
          key={id || 'chat-composer'}
          projectName={project?.name}
          isFolder={isFolder}
          accentColor={accentColor}
          palette={palette}
          isLight={isLight}
          defaultRemindType={defaultRemindType}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onSend={async (payload) => {
            if (!id) return;
            isNearBottomRef.current = true;
            await sendMessage(id, payload);
            setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
          }}
          onToast={toast}
        />
      </KeyboardAvoidingView>

      {/* Themed Overflow Action Sheet */}
      <ThemedActionSheet
        visible={menuOpen}
        palette={palette}
        title={project?.name || (isFolder ? 'Folder Options' : 'Project Options')}
        subtitle={
          project
            ? isFolder
              ? `Saved Folder · ${savedCount} saved`
              : `${project.pending_count || 0} pending · ${project.done_count || 0} done`
            : undefined
        }
        headerIcon={
          <View
            style={{ backgroundColor: `${project?.color || (isFolder ? '#0284c7' : '#10b981')}28` }}
            className="w-10 h-10 rounded-full items-center justify-center"
          >
            <Text className="text-lg">{project?.icon || (isFolder ? '🔖' : '📁')}</Text>
          </View>
        }
        onClose={() => setMenuOpen(false)}
        actions={[
          {
            label: isFolder ? 'Folder Info & Edit' : 'Project Info & Edit',
            subtitle: 'Rename, change type, category or visibility',
            icon: isFolder ? Bookmark : Info,
            onPress: () => setProjModalOpen(true),
          },
          {
            label: 'Wallpaper & Theme',
            icon: Palette,
            onPress: () => setWallpaperOpen(true),
          },
          {
            label: isFolder ? 'Select Items' : 'Select Tasks',
            icon: CheckSquare,
            onPress: () => {
              setSelectMode(true);
              setSelectedIds([]);
            },
          },
          {
            label: 'Export Chat (.txt)',
            icon: Download,
            onPress: handleExportChat,
          },
          ...(!isFolder
            ? [
                {
                  label: 'Clear Done Tasks',
                  icon: Check,
                  onPress: () => handleClearChat(true),
                },
              ]
            : []),
          {
            label: isFolder ? 'Clear Folder' : 'Clear All Chat',
            icon: Trash2,
            danger: true,
            onPress: () => handleClearChat(false),
          },
          {
            label: isFolder ? 'Delete Folder' : 'Delete Project',
            icon: Trash2,
            danger: true,
            onPress: handleDeleteProject,
          },
        ]}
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

      <StickerPickerModal
        visible={Boolean(stickerTarget)}
        targetMessage={stickerTarget}
        onClose={() => setStickerTarget(null)}
      />
      <ProjectModal
        visible={projModalOpen}
        editingProject={project}
        onClose={() => setProjModalOpen(false)}
        onDeleted={() => router.back()}
      />
      <WallpaperModal visible={wallpaperOpen} onClose={() => setWallpaperOpen(false)} />
    </SafeAreaView>
  );
}
