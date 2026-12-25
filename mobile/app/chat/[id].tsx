import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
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
  ArrowLeft,
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  Info,
  MoreVertical,
  Palette,
  Pin,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { ChatComposer } from '../../src/components/ChatComposer';
import { ChatWallpaperLayer } from '../../src/components/ChatWallpaperLayer';
import { MessageCard } from '../../src/components/MessageCard';
import { ProjectModal } from '../../src/components/ProjectModal';
import { StickerPickerModal } from '../../src/components/StickerPickerModal';
import { WallpaperModal } from '../../src/components/WallpaperModal';
import { useTaskChat } from '../../src/context/TaskChatContext';
import { formatDateDivider, getDateKey } from '../../src/lib/constants';
import { filterProjectMessages } from '../../src/lib/helpers';
import type { Message, TaskStatus } from '../../src/lib/types';

export default function ProjectChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const listRef = useRef<FlatList<Message>>(null);

  const {
    palette,
    isLight,
    prefs,
    projects,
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
  }, [id]);

  const project = useMemo(() => projects.find((p) => p.id === id) || null, [projects, id]);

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

  const pinnedCount = useMemo(
    () => rawProjectMessages.filter((m) => m.is_pinned).length,
    [rawProjectMessages]
  );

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
      const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}taskchat-${project.name.replace(/[^a-z0-9]/gi, '_')}.txt`;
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
    Alert.alert(
      onlyDone ? 'Clear done tasks?' : 'Clear all tasks?',
      onlyDone
        ? `Remove all completed tasks in "${project.name}"?`
        : `Remove all tasks and media inside "${project.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await clearProjectMessages(project.id, { onlyDone });
            toast(onlyDone ? 'Cleared completed tasks' : 'Chat cleared');
          },
        },
      ]
    );
  }

  function handleDeleteProject() {
    setMenuOpen(false);
    if (!project) return;
    Alert.alert('Delete project?', `Permanently delete "${project.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteProject(project.id);
          toast('Project deleted');
          router.back();
        },
      },
    ]);
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.bgHeader }}>
      {/* Header */}
      <View
        style={{
          backgroundColor: palette.bgHeader,
          borderBottomColor: palette.borderSubtle,
          borderBottomWidth: 1,
        }}
        className="px-2 py-2 flex-row items-center justify-between gap-2"
      >
        <View className="flex-row items-center gap-2 flex-1">
          <Pressable onPress={() => router.back()} className="p-2" hitSlop={8}>
            <ArrowLeft size={21} color={palette.textPrimary} />
          </Pressable>
          <Pressable
            onPress={() => setProjModalOpen(true)}
            className="flex-row items-center gap-2.5 flex-1"
          >
            <View
              style={{ backgroundColor: `${project?.color || '#10b981'}28` }}
              className="w-9 h-9 rounded-full items-center justify-center"
            >
              <Text className="text-lg">{project?.icon || '📁'}</Text>
            </View>
            <View className="flex-1">
              <Text
                style={{ color: palette.textPrimary }}
                className="text-[15px] font-bold"
                numberOfLines={1}
              >
                {project?.name || 'Project'}
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-[11px]" numberOfLines={1}>
                {project
                  ? `${project.pending_count || 0} pending · ${project.done_count || 0} done`
                  : 'Tap for details'}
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
          style={{ backgroundColor: palette.bgHeader, borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
          className="flex-row items-center justify-between px-3 py-2"
        >
          <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
            {selectedIds.length} selected
          </Text>
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={async () => {
                if (selectedIds.length) {
                  await updateMessagesStatusBulk(selectedIds, 'done');
                  toast(`Marked ${selectedIds.length} done`);
                }
                setSelectMode(false);
                setSelectedIds([]);
              }}
              className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600"
            >
              <Check size={13} color="#fff" />
              <Text className="text-white text-xs font-bold">Done</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (!selectedIds.length) return;
                Alert.alert('Delete selected?', `Delete ${selectedIds.length} task(s)?`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                      await deleteMessagesBulk(selectedIds);
                      setSelectMode(false);
                      setSelectedIds([]);
                    },
                  },
                ]);
              }}
              className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20"
            >
              <Trash2 size={13} color="#fb7185" />
              <Text className="text-rose-400 text-xs font-bold">Delete</Text>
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
          style={{ backgroundColor: palette.bgHeader, borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 6, gap: 6 }}>
            {[
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Pending' },
              { id: 'working', label: 'Working' },
              { id: 'done', label: 'Done' },
              { id: 'due', label: 'Due' },
              { id: 'not_happened', label: 'Not Happened' },
            ].map((chip) => {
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
                    backgroundColor: active ? 'rgba(16,185,129,0.22)' : palette.bgActive,
                    borderColor: active ? palette.accent : 'transparent',
                    borderWidth: 1,
                  }}
                  className="px-3 py-1 rounded-full"
                >
                  <Text
                    style={{ color: active ? palette.fgEmerald : palette.textSecondary }}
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
                backgroundColor: typeFilter === 'voice' ? 'rgba(14,165,233,0.22)' : palette.bgActive,
                borderColor: typeFilter === 'voice' ? '#0ea5e9' : 'transparent',
                borderWidth: 1,
              }}
              className="px-3 py-1 rounded-full"
            >
              <Text
                style={{ color: typeFilter === 'voice' ? palette.fgSky : palette.textSecondary }}
                className="text-xs font-semibold"
              >
                🎤 Voice
              </Text>
            </Pressable>
            {pinnedCount > 0 ? (
              <Pressable
                onPress={() => {
                  setPinnedOnly((v) => !v);
                  setStatusFilter('all');
                  setTypeFilter('');
                }}
                style={{
                  backgroundColor: pinnedOnly ? 'rgba(16,185,129,0.22)' : palette.bgActive,
                  borderColor: pinnedOnly ? palette.accent : 'transparent',
                  borderWidth: 1,
                }}
                className="flex-row items-center gap-1 px-3 py-1 rounded-full"
              >
                <Pin size={11} color={palette.accent} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                  {pinnedCount}
                </Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      )}

      {/* Chat Area with Wallpaper + KeyboardAvoidingView */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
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
            onContentSizeChange={() => {
              if (filteredMessages.length === 0) {
                prevCountRef.current = 0;
                return;
              }
              const addedNew = filteredMessages.length > prevCountRef.current;
              prevCountRef.current = filteredMessages.length;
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
                <View>
                  {showDivider ? (
                    <View className="items-center my-2">
                      <View
                        style={{
                          backgroundColor: isLight
                            ? 'rgba(255,255,255,0.88)'
                            : 'rgba(17,27,33,0.82)',
                          borderColor: palette.borderSubtle,
                          borderWidth: 1,
                        }}
                        className="px-3 py-1 rounded-full"
                      >
                        <Text style={{ color: palette.textSecondary }} className="text-[11px] font-semibold">
                          {formatDateDivider(item.created_at)}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <MessageCard
                    message={item}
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
              <View className="items-center justify-center py-20 px-8">
                <Text className="text-3xl mb-2">{project?.icon || '💬'}</Text>
                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                  No tasks match this filter
                </Text>
                <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                  Send a text task, voice note, or compressed photo below.
                </Text>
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
              <ChevronDown size={20} color={palette.textPrimary} />
            </Pressable>
          ) : null}
        </View>

        <ChatComposer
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

      {/* Overflow Menu */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable className="flex-1 bg-black/45" onPress={() => setMenuOpen(false)}>
          <View
            style={{
              position: 'absolute',
              top: Platform.OS === 'ios' ? 92 : 52,
              right: 12,
              width: 215,
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-2xl p-1.5 shadow-xl"
          >
            {[
              { label: 'Project Info', Icon: Info, onPress: () => { setMenuOpen(false); setProjModalOpen(true); } },
              { label: 'Wallpaper & Theme', Icon: Palette, onPress: () => { setMenuOpen(false); setWallpaperOpen(true); } },
              { label: 'Select Tasks', Icon: CheckSquare, onPress: () => { setMenuOpen(false); setSelectMode(true); setSelectedIds([]); } },
              { label: 'Export Chat (.txt)', Icon: Download, onPress: handleExportChat },
              { label: 'Clear Done Tasks', Icon: Check, onPress: () => handleClearChat(true) },
              { label: 'Clear All Chat', Icon: Trash2, onPress: () => handleClearChat(false), danger: true },
              { label: 'Delete Project', Icon: Trash2, onPress: handleDeleteProject, danger: true },
            ].map(({ label, Icon, onPress, danger }) => (
              <Pressable
                key={label}
                onPress={onPress}
                className="flex-row items-center gap-2.5 px-3 py-2.5 rounded-xl"
              >
                <Icon size={16} color={danger ? '#fb7185' : palette.textPrimary} />
                <Text
                  style={{ color: danger ? '#fb7185' : palette.textPrimary }}
                  className="text-xs font-semibold"
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>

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
