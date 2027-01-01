import React, { useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTaskChat } from '../context/TaskChatContext';
import { LinkPreviewCard } from './LinkPreviewCard';
import { ReminderModal } from './ReminderModal';
import { ThemedConfirmModal } from './ThemedSheet';
import {
  AlarmClock,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Copy,
  FileText,
  FolderInput,
  MoreHorizontal,
  Pin,
  RefreshCw,
  Reply,
  Share2,
  SmilePlus,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  STATUS_MAP,
  STATUS_STICKERS,
  formatDueLabel,
  formatRemindBadge,
  formatTime,
  isOverdueDate,
  isReminderDue,
  offsetIsoDate,
  todayIsoDate,
} from '../lib/constants';
import type { ThemePalette } from '../lib/constants';
import { isImageAttachment, uuid } from '../lib/helpers';
import type { ChecklistItem, Message, Project, TaskStatus } from '../lib/types';
import { StatusIcon } from './StatusIcon';
import { VoicePlayer } from './VoicePlayer';

interface MessageCardProps {
  message: Message;
  isFolder?: boolean;
  palette: ThemePalette;
  isLight: boolean;
  showProjectBadge?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  projects?: Project[];
  onToggleSelect?: (id: string) => void;
  onStatusChange: (id: string, status: TaskStatus) => void;
  onUpdate: (id: string, patch: Record<string, any>) => void;
  onDelete: (id: string) => void;
  onReply?: (msg: Message) => void;
  onJumpToMessage?: (id: string) => void;
  onOpenStickerPicker: (msg: Message) => void;
  onToggleReaction: (id: string, stickerId: string) => void;
  onMoveMessage?: (id: string, targetProjectId: string) => void;
  onRetry?: (msg: Message) => void;
  onOpenProject?: (projectId: string) => void;
  onToast?: (msg: string) => void;
}

export function MessageCard({
  message,
  isFolder = false,
  palette,
  isLight,
  showProjectBadge = false,
  selectMode = false,
  selected = false,
  projects = [],
  onToggleSelect,
  onStatusChange,
  onUpdate,
  onDelete,
  onReply,
  onJumpToMessage,
  onOpenStickerPicker,
  onToggleReaction,
  onMoveMessage,
  onRetry,
  onOpenProject,
  onToast,
}: MessageCardProps) {
  const insets = useSafeAreaInsets();
  const { getRemindTypeForMessage, linkMeta, setLinkMetaForMessage } = useTaskChat();
  const [menuOpen, setMenuOpen] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content || '');
  const [moveOpen, setMoveOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [newCheckText, setNewCheckText] = useState('');

  const statusMeta = STATUS_MAP[message.status] || STATUS_MAP.pending;
  const overdue = isOverdueDate(message.due_at, message.status);
  const remindDue = isReminderDue(message.remind_at, message.status);
  const isDone = message.status === 'done';
  const isQueuedOffline = Boolean(message.__queuedOffline);
  const bubbleBg =
    message.status === 'done'
      ? palette.bgBubbleDone
      : message.status === 'due' || overdue || remindDue
        ? palette.bgBubbleDue
        : palette.bgBubble;

  const isImg =
    Boolean(message.attachment_url) &&
    isImageAttachment(message.attachment_mime, message.attachment_name);

  const checklist: ChecklistItem[] = Array.isArray(message.checklist) ? message.checklist : [];

  function handleLongPress() {
    if (selectMode && onToggleSelect) {
      onToggleSelect(message.id);
    } else {
      setMenuOpen(true);
    }
  }

  function toggleChecklistItem(itemId: string | undefined, idx: number) {
    const next = checklist.map((c, i) =>
      (c.id && itemId ? c.id === itemId : i === idx) ? { ...c, done: !c.done } : c
    );
    onUpdate(message.id, { checklist: next });
  }

  function removeChecklistItem(idx: number) {
    const next = checklist.filter((_, i) => i !== idx);
    onUpdate(message.id, { checklist: next });
  }

  function addChecklistItem() {
    const txt = newCheckText.trim();
    if (!txt) return;
    onUpdate(message.id, {
      checklist: [...checklist, { id: uuid(), text: txt, done: false }],
    });
    setNewCheckText('');
    setAddingChecklist(false);
  }

  async function handleCopy() {
    setMenuOpen(false);
    const txt = message.content || message.attachment_name || '';
    if (txt) {
      await Clipboard.setStringAsync(txt);
      onToast?.('Copied to clipboard');
    }
  }

  async function handleOpenAttachment() {
    const url = message.attachment_url;
    if (!url) return;
    try {
      if (url.startsWith('file://')) {
        const canShare = await Sharing.isAvailableAsync();
        if (canShare) {
          await Sharing.shareAsync(url);
          return;
        }
      }
      await Linking.openURL(url);
    } catch {
      onToast?.('Cannot open attachment');
    }
  }

  function handleSaveEdit() {
    setEditing(false);
    if (editDraft.trim() !== (message.content || '').trim()) {
      onUpdate(message.id, { content: editDraft.trim() });
    }
  }

  const urls = (message.content || '').match(/https?:\/\/[^\s]+/gi) || [];

  return (
    <Pressable
      onPress={selectMode && onToggleSelect ? () => onToggleSelect(message.id) : undefined}
      onLongPress={handleLongPress}
      delayLongPress={240}
      className="px-3 py-1"
      style={selected ? { backgroundColor: 'rgba(16, 185, 129, 0.16)' } : undefined}
    >
      <View className="flex-row items-start gap-2">
        {selectMode ? (
          <View className="pt-2">
            {selected ? (
              <CheckSquare size={20} color="#10b981" />
            ) : (
              <Square size={20} color={palette.textSecondary} />
            )}
          </View>
        ) : null}

        <View
          style={{
            backgroundColor: bubbleBg,
            borderColor:
              message.status === 'due' || overdue || remindDue
                ? 'rgba(244,63,94,0.38)'
                : message.status === 'done'
                  ? 'rgba(16,185,129,0.28)'
                  : palette.borderSubtle,
            borderWidth: 1,
            flex: 1,
            maxWidth: '94%',
            alignSelf: 'flex-start',
          }}
          className="rounded-2xl rounded-tl-md px-3 py-2.5"
        >
          {/* Top row: project badge / status pill / flags / menu */}
          <View className="flex-row items-center justify-between gap-2 mb-1.5">
            <View className="flex-row items-center gap-1.5 flex-wrap flex-1">
              {showProjectBadge && message.project_name ? (
                <Pressable
                  onPress={() => onOpenProject?.(message.project_id)}
                  style={{ backgroundColor: palette.surfaceElevated }}
                  className="px-2 py-0.5 rounded-full flex-row items-center gap-1"
                >
                  <Text className="text-[10px]">{message.project_icon || '📁'}</Text>
                  <Text style={{ color: palette.textPrimary }} className="text-[10px] font-semibold">
                    {message.project_name}
                  </Text>
                </Pressable>
              ) : null}

              {message.remind_at && message.status !== 'done' && message.status !== 'not_happened' ? (
                <View
                  style={{
                    backgroundColor: remindDue
                      ? 'rgba(245,158,11,0.22)'
                      : 'rgba(14,165,233,0.16)',
                    borderColor: remindDue ? 'rgba(245,158,11,0.45)' : 'transparent',
                    borderWidth: remindDue ? 1 : 0,
                  }}
                  className="flex-row items-center gap-1 px-1.5 py-0.5 rounded-full"
                >
                  <AlarmClock size={10} color={remindDue ? '#f59e0b' : palette.fgSky} />
                  <Text
                    style={{ color: remindDue ? palette.fgAmber : palette.fgSky }}
                    className="text-[10px] font-semibold"
                  >
                    {formatRemindBadge(message.remind_at)}
                  </Text>
                </View>
              ) : null}

              {message.due_at ? (
                <View
                  style={{
                    backgroundColor: overdue
                      ? 'rgba(244,63,94,0.2)'
                      : 'rgba(245,158,11,0.16)',
                  }}
                  className="flex-row items-center gap-1 px-1.5 py-0.5 rounded-full"
                >
                  <Calendar size={10} color={overdue ? palette.fgRose : palette.fgAmber} />
                  <Text
                    style={{ color: overdue ? palette.fgRose : palette.fgAmber }}
                    className="text-[10px] font-semibold"
                  >
                    {overdue ? `Overdue (${formatDueLabel(message.due_at)})` : formatDueLabel(message.due_at)}
                  </Text>
                </View>
              ) : null}

              {message.is_pinned ? <Pin size={11} color={palette.accent} /> : null}
              {message.is_starred ? <Star size={11} color="#f59e0b" fill="#f59e0b" /> : null}
            </View>

            {!selectMode ? (
              <Pressable onPress={() => setMenuOpen(true)} hitSlop={8}>
                <MoreHorizontal size={16} color={palette.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          {/* Clickable Reply preview */}
          {message.reply_to ? (
            <Pressable
              onPress={() => message.reply_to?.id && onJumpToMessage?.(message.reply_to.id)}
              style={{
                backgroundColor: palette.surfaceElevated,
                borderLeftColor: palette.accent,
                borderLeftWidth: 3,
              }}
              className="rounded-lg px-2.5 py-1.5 mb-2"
            >
              <Text style={{ color: palette.fgEmerald }} className="text-[10px] font-semibold mb-0.5">
                {message.reply_to.type === 'voice' ? 'Voice note' : 'Replying to task'}
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-[11px]" numberOfLines={2}>
                {message.reply_to.content ||
                  (message.reply_to.type === 'voice'
                    ? '🎤 Voice note'
                    : message.reply_to.attachment_name || 'Attachment')}
              </Text>
            </Pressable>
          ) : null}

          {/* Voice player */}
          {message.type === 'voice' ? (
            <VoicePlayer
              uri={message.audio_url}
              durationMs={message.duration_ms}
              waveform={message.waveform}
              palette={palette}
            />
          ) : null}

          {/* Image attachment */}
          {isImg ? (
            <Pressable onPress={() => setLightboxOpen(true)} className="mb-2 overflow-hidden rounded-xl">
              <Image
                source={{ uri: message.attachment_url! }}
                style={{ width: '100%', height: 210, borderRadius: 12 }}
                resizeMode="cover"
              />
            </Pressable>
          ) : message.type === 'file' && message.attachment_name ? (
            <Pressable
              onPress={handleOpenAttachment}
              style={{ backgroundColor: palette.surfaceElevated }}
              className="flex-row items-center gap-2.5 p-2.5 rounded-xl mb-2"
            >
              <FileText size={20} color={palette.accent} />
              <Text style={{ color: palette.textPrimary }} className="text-xs font-medium flex-1" numberOfLines={1}>
                {message.attachment_name}
              </Text>
            </Pressable>
          ) : null}

          {/* Content / Edit box */}
          {editing ? (
            <View className="mt-1">
              <TextInput
                value={editDraft}
                onChangeText={setEditDraft}
                multiline
                autoFocus
                style={{
                  backgroundColor: palette.bgInputField,
                  color: palette.textPrimary,
                  borderColor: palette.accent,
                  borderWidth: 1,
                }}
                className="rounded-xl p-2.5 text-sm"
              />
              <View className="flex-row justify-end gap-2 mt-2">
                <Pressable
                  onPress={() => setEditing(false)}
                  style={{ backgroundColor: palette.bgActive }}
                  className="px-3 py-1.5 rounded-lg"
                >
                  <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                    Cancel
                  </Text>
                </Pressable>
                <Pressable onPress={handleSaveEdit} className="px-3 py-1.5 rounded-lg bg-emerald-600">
                  <Text className="text-white text-xs font-bold">Save</Text>
                </Pressable>
              </View>
            </View>
          ) : message.content ? (
            <Text
              style={{
                color: palette.textPrimary,
                textDecorationLine: !isFolder && message.status === 'done' ? 'line-through' : 'none',
                opacity: !isFolder && message.status === 'done' ? 0.72 : 1,
              }}
              className="text-[14px] leading-5"
              selectable
            >
              {message.content}
            </Text>
          ) : null}

          {/* Rich Link Preview Card (Reels, YouTube, Amazon, Flipkart, Web) */}
          {urls.length > 0 && !editing ? (
            <View className="gap-1.5 mt-1">
              {urls.slice(0, 1).map((u, idx) => (
                <LinkPreviewCard
                  key={`${message.id}-url-${idx}`}
                  url={u}
                  palette={palette}
                  isLight={isLight}
                  meta={linkMeta[message.id]}
                  compact
                  onChangeMeta={(next) => setLinkMetaForMessage(message.id, next)}
                />
              ))}
            </View>
          ) : null}

          {/* Checklist */}
          {checklist.length > 0 || addingChecklist ? (
            <View className="mt-2 gap-1.5">
              {checklist.map((item, idx) => (
                <View key={item.id || `chk-${idx}`} className="flex-row items-center gap-2">
                  <Pressable
                    onPress={() => toggleChecklistItem(item.id, idx)}
                    className="flex-row items-center gap-2 flex-1 min-w-0"
                  >
                    {item.done ? (
                      <CheckSquare size={15} color="#10b981" />
                    ) : (
                      <Square size={15} color={palette.textSecondary} />
                    )}
                    <Text
                      style={{
                        color: item.done ? palette.textMuted : palette.textPrimary,
                        textDecorationLine: item.done ? 'line-through' : 'none',
                      }}
                      className="text-xs flex-1"
                    >
                      {item.text}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => removeChecklistItem(idx)}
                    hitSlop={8}
                    accessibilityLabel="Remove step"
                    className="p-0.5"
                  >
                    <X size={13} color={palette.textMuted} />
                  </Pressable>
                </View>
              ))}
              <View className="flex-row items-center gap-1.5 mt-1">
                <TextInput
                  value={newCheckText}
                  onChangeText={setNewCheckText}
                  placeholder="Add subtask…"
                  placeholderTextColor={palette.textMuted}
                  autoFocus={addingChecklist}
                  onSubmitEditing={addChecklistItem}
                  returnKeyType="done"
                  style={{
                    backgroundColor: palette.surfaceElevated,
                    color: palette.textPrimary,
                    flex: 1,
                    fontSize: 12,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 8,
                  }}
                />
                <Pressable onPress={addChecklistItem} className="px-2 py-1 rounded-lg bg-emerald-600">
                  <Text className="text-white text-[10px] font-bold">Add</Text>
                </Pressable>
                {addingChecklist && !newCheckText.trim() ? (
                  <Pressable onPress={() => setAddingChecklist(false)} hitSlop={8} className="p-1">
                    <X size={14} color={palette.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* Sticker reactions & footer */}
          <View className="flex-row items-center justify-end gap-1.5 mt-1.5">
            {message.__pending ? (
              <View className="flex-row items-center gap-1">
                <Clock size={10} color={palette.textMuted} />
                <Text style={{ color: palette.textMuted }} className="text-[10px]">
                  {message.__pendingLabel || 'Saving…'}
                </Text>
              </View>
            ) : message.__queuedOffline ? (
              <View className="flex-row items-center gap-1">
                <Clock size={10} color="#f59e0b" />
                <Text style={{ color: palette.fgAmber }} className="text-[10px]">
                  Queued offline
                </Text>
              </View>
            ) : message.__failed ? (
              <Pressable
                onPress={() => onRetry?.(message)}
                className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20"
              >
                <RefreshCw size={10} color="#fb7185" />
                <Text className="text-rose-400 text-[10px] font-semibold">Retry</Text>
              </Pressable>
            ) : null}
            {message.edited_at ? (
              <Text style={{ color: palette.textMuted }} className="text-[10px]">
                edited
              </Text>
            ) : null}
            <Text style={{ color: palette.textMuted }} className="text-[10px]">
              {formatTime(message.created_at)}
            </Text>
            {!message.__pending && !message.__failed && !message.__queuedOffline ? (
              <Check size={11} color={palette.accent} />
            ) : null}
          </View>
        </View>
      </View>

      {/* Beside/Below-card Quick-Done + Status Pill + Reactions + SmilePlus strip (matches Web) */}
      {!message.__pending && !message.__failed && !selectMode ? (
        <View
          className="flex-row flex-wrap items-center gap-1.5 mt-1 pl-1"
          style={{ opacity: isQueuedOffline ? 0.5 : 1 }}
        >
          {!isFolder ? (
            <>
              <Pressable
                disabled={isQueuedOffline}
                onPress={() => onStatusChange(message.id, isDone ? 'pending' : 'done')}
                hitSlop={6}
                accessibilityLabel={isDone ? 'Mark as pending' : 'Mark as done'}
                style={{
                  backgroundColor: isDone ? '#10b981' : palette.bgBubble,
                  borderColor: isDone ? '#34d399' : palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="w-7 h-7 rounded-full items-center justify-center"
              >
                <Check size={13} color={isDone ? '#020617' : palette.textSecondary} strokeWidth={2.6} />
              </Pressable>

              <Pressable
                disabled={isQueuedOffline}
                onPress={() => onOpenStickerPicker(message)}
                style={{
                  backgroundColor: isLight ? statusMeta.lightBg : statusMeta.darkBg,
                  borderColor: isLight ? statusMeta.lightBorder : statusMeta.darkBorder,
                  borderWidth: 1,
                }}
                className="flex-row items-center gap-1 px-2.5 py-1 rounded-md"
              >
                <StatusIcon
                  status={message.status || 'pending'}
                  size={11}
                  color={isLight ? statusMeta.lightText : statusMeta.darkText}
                />
                <Text
                  style={{ color: isLight ? statusMeta.lightText : statusMeta.darkText }}
                  className="text-[11px] font-semibold"
                >
                  {statusMeta.shortLabel}
                </Text>
              </Pressable>
            </>
          ) : null}

          {(message.reactions || []).map((r) => (
            <Pressable
              key={r.id}
              disabled={isQueuedOffline}
              onPress={() => onToggleReaction(message.id, r.id)}
              style={{
                backgroundColor: `${r.color || '#64748b'}22`,
                borderColor: `${r.color || '#64748b'}55`,
                borderWidth: 1,
              }}
              className="flex-row items-center gap-1 px-2 py-1 rounded-full"
            >
              <Text className="text-[11px]">{r.emoji}</Text>
              <Text style={{ color: palette.textPrimary }} className="text-[10px] font-semibold">
                {r.label}
              </Text>
            </Pressable>
          ))}

          <Pressable
            disabled={isQueuedOffline}
            onPress={() => onOpenStickerPicker(message)}
            hitSlop={6}
            accessibilityLabel="React with sticker"
            style={{
              backgroundColor: palette.bgBubble,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="w-7 h-7 rounded-full items-center justify-center"
          >
            <SmilePlus size={13} color={palette.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Action Sheet Modal */}
      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable className="flex-1 bg-black/55 justify-end" onPress={() => setMenuOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation?.()}
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
            className="rounded-t-3xl p-4 max-h-[82%]"
          >
            <View
              style={{ backgroundColor: palette.borderSubtle }}
              className="w-10 h-1 rounded-full self-center mb-3 opacity-80"
            />

            <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
              {/* Status row */}
              <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2">
                Change Status
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                <View className="flex-row gap-2">
                  {STATUS_STICKERS.map((st) => {
                    const active = message.status === st.id;
                    const tint = isLight ? st.lightText : st.darkText;
                    return (
                      <Pressable
                        key={st.id}
                        disabled={isQueuedOffline}
                        onPress={() => {
                          setMenuOpen(false);
                          onStatusChange(message.id, st.id);
                        }}
                        style={{
                          backgroundColor: active
                            ? isLight
                              ? st.lightBg
                              : st.darkBg
                            : palette.bgActive,
                          borderColor: active ? st.dotColor : 'transparent',
                          borderWidth: 1,
                          opacity: isQueuedOffline ? 0.45 : 1,
                        }}
                        className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl"
                      >
                        <StatusIcon status={st.id} size={13} color={tint} />
                        <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                          {st.shortLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>

              {/* Set Due Date quick row */}
              <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-1.5">
                Set Due Date
              </Text>
              <View className="flex-row flex-wrap gap-1.5 mb-3">
                {[
                  { label: 'Today', value: todayIsoDate() },
                  { label: 'Tomorrow', value: offsetIsoDate(1) },
                  { label: '+7 Days', value: offsetIsoDate(7) },
                ].map((opt) => (
                  <Pressable
                    key={opt.label}
                    disabled={isQueuedOffline}
                    onPress={() => {
                      setMenuOpen(false);
                      onUpdate(message.id, { due_at: opt.value });
                      onToast?.(`Due set to ${opt.label}`);
                    }}
                    style={{
                      backgroundColor: message.due_at === opt.value ? 'rgba(245,158,11,0.22)' : palette.bgActive,
                      borderColor: message.due_at === opt.value ? '#f59e0b' : 'transparent',
                      borderWidth: 1,
                      opacity: isQueuedOffline ? 0.45 : 1,
                    }}
                    className="px-3 py-1.5 rounded-lg"
                  >
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
                {message.due_at ? (
                  <Pressable
                    disabled={isQueuedOffline}
                    onPress={() => {
                      setMenuOpen(false);
                      onUpdate(message.id, { due_at: null });
                      onToast?.('Due date cleared');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-rose-500/15"
                  >
                    <Text style={{ color: palette.fgRose }} className="text-xs font-semibold">
                      Clear
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Quick actions */}
              <View className="gap-1">
                {onReply ? (
                  <Pressable
                    disabled={isQueuedOffline}
                    onPress={() => {
                      setMenuOpen(false);
                      onReply(message);
                    }}
                    style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                    className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                  >
                    <Reply size={18} color={palette.textPrimary} />
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                      Reply
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable
                  disabled={isQueuedOffline}
                  onPress={() => {
                    setMenuOpen(false);
                    onOpenStickerPicker(message);
                  }}
                  style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <SmilePlus size={18} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    Add Sticker / Tag
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isQueuedOffline}
                  onPress={() => {
                    setMenuOpen(false);
                    setReminderModalOpen(true);
                  }}
                  style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <AlarmClock size={18} color="#f59e0b" />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    {message.remind_at ? 'Edit / Clear Reminder' : 'Set Reminder / Alarm'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isQueuedOffline}
                  onPress={() => {
                    setMenuOpen(false);
                    onUpdate(message.id, { is_starred: !message.is_starred });
                  }}
                  style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <Star size={18} color="#f59e0b" fill={message.is_starred ? '#f59e0b' : 'none'} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    {message.is_starred ? 'Unstar' : 'Star Task'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isQueuedOffline}
                  onPress={() => {
                    setMenuOpen(false);
                    onUpdate(message.id, { is_pinned: !message.is_pinned });
                  }}
                  style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <Pin size={18} color={palette.accent} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    {message.is_pinned ? 'Unpin' : 'Pin to Top'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isQueuedOffline}
                  onPress={() => {
                    setMenuOpen(false);
                    setEditDraft(message.content || '');
                    setEditing(true);
                  }}
                  style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <FileText size={18} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    {message.type === 'voice'
                      ? message.content
                        ? 'Edit Caption'
                        : 'Add Note'
                      : 'Edit Text'}
                  </Text>
                </Pressable>

                <Pressable
                  disabled={isQueuedOffline}
                  onPress={() => {
                    setMenuOpen(false);
                    setAddingChecklist(true);
                  }}
                  style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <CheckSquare size={18} color={palette.accent} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    Add Subtask Checklist
                  </Text>
                </Pressable>

                {onMoveMessage && projects.length > 1 ? (
                  <Pressable
                    disabled={isQueuedOffline}
                    onPress={() => {
                      setMenuOpen(false);
                      setMoveOpen(true);
                    }}
                    style={{ opacity: isQueuedOffline ? 0.45 : 1 }}
                    className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                  >
                    <FolderInput size={18} color={palette.textPrimary} />
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                      Move to Project
                    </Text>
                  </Pressable>
                ) : null}

                <Pressable onPress={handleCopy} className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl">
                  <Copy size={18} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    Copy Text
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    setConfirmDeleteOpen(true);
                  }}
                  style={({ pressed }) => ({
                    backgroundColor: pressed
                      ? isLight
                        ? 'rgba(220,38,38,0.08)'
                        : 'rgba(251,113,133,0.12)'
                      : 'transparent',
                  })}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <Trash2 size={18} color={isLight ? '#DC2626' : '#FB7185'} />
                  <Text
                    style={{ color: isLight ? '#DC2626' : '#FB7185' }}
                    className="text-sm font-semibold"
                  >
                    Delete
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
            <Pressable
              onPress={() => setMenuOpen(false)}
              style={({ pressed }) => ({
                backgroundColor: pressed ? palette.bgActive : palette.bgHover,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              })}
              className="mt-2 py-2.5 rounded-2xl items-center justify-center"
            >
              <Text style={{ color: palette.textSecondary }} className="text-sm font-semibold">
                Cancel
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Move Project Modal */}
      <Modal visible={moveOpen} transparent animationType="fade" onRequestClose={() => setMoveOpen(false)}>
        <Pressable className="flex-1 bg-black/60 justify-center p-5" onPress={() => setMoveOpen(false)}>
          <Pressable
            style={{ backgroundColor: palette.bgModal, borderColor: palette.borderSubtle, borderWidth: 1 }}
            className="rounded-2xl p-4 max-h-96"
          >
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold mb-3">
              Move task to…
            </Text>
            <ScrollView>
              {projects
                .filter((p) => !p.is_archived && p.id !== message.project_id)
                .map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      setMoveOpen(false);
                      onMoveMessage?.(message.id, p.id);
                    }}
                    className="flex-row items-center gap-3 py-2.5 px-2 rounded-xl"
                  >
                    <Text className="text-lg">{p.icon || '📁'}</Text>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-medium flex-1">
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Image Lightbox */}
      {isImg ? (
        <Modal visible={lightboxOpen} transparent animationType="fade" onRequestClose={() => setLightboxOpen(false)}>
          <View className="flex-1 bg-black/95 items-center justify-center">
            <View
              style={{
                position: 'absolute',
                top: Math.max(insets.top, 12) + 6,
                left: 14,
                right: 14,
                zIndex: 10,
              }}
              className="flex-row items-center justify-between gap-3"
            >
              <Text className="text-white text-sm font-medium flex-1" numberOfLines={1}>
                {message.attachment_name || 'Photo'}
              </Text>
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={handleOpenAttachment}
                  className="p-2 rounded-full bg-white/15"
                  accessibilityLabel="Share photo"
                >
                  <Share2 size={19} color="#fff" />
                </Pressable>
                <Pressable
                  onPress={() => setLightboxOpen(false)}
                  className="p-2 rounded-full bg-white/15"
                  accessibilityLabel="Close preview"
                >
                  <X size={21} color="#fff" />
                </Pressable>
              </View>
            </View>
            <Image
              source={{ uri: message.attachment_url! }}
              style={{ width: '96%', height: '78%' }}
              resizeMode="contain"
            />
            {message.content ? (
              <Text className="text-white text-sm text-center px-6 mt-3">{message.content}</Text>
            ) : null}
          </View>
        </Modal>
      ) : null}
      <ReminderModal
        visible={reminderModalOpen}
        initialRemindAt={message.remind_at || null}
        initialRemindType={getRemindTypeForMessage(message.id)}
        title={message.remind_at ? 'Edit Reminder' : 'Set Reminder'}
        onSave={(nextIso, nextType) => {
          onUpdate(message.id, {
            remind_at: nextIso,
            reminded_at: null,
            remind_type: nextType,
          });
          onToast?.(nextIso ? 'Reminder updated' : 'Reminder cleared');
        }}
        onClose={() => setReminderModalOpen(false)}
      />
      <ThemedConfirmModal
        visible={confirmDeleteOpen}
        palette={palette}
        title="Delete item?"
        message="This permanently removes this item and any attached media."
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete(message.id);
        }}
      />
    </Pressable>
  );
}
