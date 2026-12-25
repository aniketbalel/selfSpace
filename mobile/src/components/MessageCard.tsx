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
  SmilePlus,
  Square,
  Star,
  Trash2,
  X,
} from 'lucide-react-native';
import { STATUS_MAP, STATUS_STICKERS, formatRemindBadge, formatTime } from '../lib/constants';
import type { ThemePalette } from '../lib/constants';
import { isImageAttachment, uuid } from '../lib/helpers';
import type { ChecklistItem, Message, Project, TaskStatus } from '../lib/types';
import { VoicePlayer } from './VoicePlayer';

interface MessageCardProps {
  message: Message;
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
  onOpenStickerPicker: (msg: Message) => void;
  onToggleReaction: (id: string, stickerId: string) => void;
  onMoveMessage?: (id: string, targetProjectId: string) => void;
  onRetry?: (msg: Message) => void;
  onOpenProject?: (projectId: string) => void;
  onToast?: (msg: string) => void;
}

export function MessageCard({
  message,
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
  const [newCheckText, setNewCheckText] = useState('');

  const statusMeta = STATUS_MAP[message.status] || STATUS_MAP.pending;
  const bubbleBg =
    message.status === 'done'
      ? palette.bgBubbleDone
      : message.status === 'due'
        ? palette.bgBubbleDue
        : palette.bgBubble;

  const isImg =
    message.type === 'file' &&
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

  function toggleChecklistItem(itemId: string) {
    const next = checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c));
    onUpdate(message.id, { checklist: next });
  }

  function addChecklistItem() {
    const txt = newCheckText.trim();
    if (!txt) return;
    onUpdate(message.id, {
      checklist: [...checklist, { id: uuid(), text: txt, done: false }],
    });
    setNewCheckText('');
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
              message.status === 'due'
                ? 'rgba(244,63,94,0.35)'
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

              <Pressable
                onPress={() => {
                  const nextStatus: TaskStatus = message.status === 'done' ? 'pending' : 'done';
                  onStatusChange(message.id, nextStatus);
                }}
                style={{
                  backgroundColor: isLight ? statusMeta.lightBg : statusMeta.darkBg,
                  borderColor: isLight ? statusMeta.lightBorder : statusMeta.darkBorder,
                  borderWidth: 1,
                }}
                className="flex-row items-center gap-1 px-2 py-0.5 rounded-full"
              >
                <Text className="text-[10px]">{statusMeta.emoji}</Text>
                <Text
                  style={{ color: isLight ? statusMeta.lightText : statusMeta.darkText }}
                  className="text-[10px] font-bold"
                >
                  {statusMeta.shortLabel}
                </Text>
              </Pressable>

              {message.remind_at && message.status !== 'done' && message.status !== 'not_happened' ? (
                <View
                  style={{ backgroundColor: 'rgba(245,158,11,0.16)' }}
                  className="flex-row items-center gap-1 px-1.5 py-0.5 rounded-full"
                >
                  <AlarmClock size={10} color="#f59e0b" />
                  <Text style={{ color: palette.fgAmber }} className="text-[10px] font-semibold">
                    {formatRemindBadge(message.remind_at)}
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

          {/* Reply preview */}
          {message.reply_to ? (
            <View
              style={{
                backgroundColor: palette.surfaceElevated,
                borderLeftColor: palette.accent,
                borderLeftWidth: 3,
              }}
              className="rounded-lg px-2.5 py-1.5 mb-2"
            >
              <Text style={{ color: palette.textSecondary }} className="text-[11px]" numberOfLines={2}>
                {message.reply_to.content ||
                  (message.reply_to.type === 'voice'
                    ? '🎤 Voice note'
                    : message.reply_to.attachment_name || 'Attachment')}
              </Text>
            </View>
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
                textDecorationLine: message.status === 'done' ? 'line-through' : 'none',
                opacity: message.status === 'done' ? 0.72 : 1,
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
          {checklist.length > 0 ? (
            <View className="mt-2 gap-1.5">
              {checklist.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => toggleChecklistItem(item.id)}
                  className="flex-row items-center gap-2"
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
              ))}
              <View className="flex-row items-center gap-1.5 mt-1">
                <TextInput
                  value={newCheckText}
                  onChangeText={setNewCheckText}
                  placeholder="Add subtask…"
                  placeholderTextColor={palette.textMuted}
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
              </View>
            </View>
          ) : null}

          {/* Sticker reactions */}
          {(message.reactions || []).length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5 mt-2">
              {message.reactions!.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => onToggleReaction(message.id, r.id)}
                  style={{
                    backgroundColor: `${r.color}22`,
                    borderColor: `${r.color}55`,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center gap-1 px-2 py-0.5 rounded-full"
                >
                  <Text className="text-[11px]">{r.emoji}</Text>
                  <Text style={{ color: palette.textPrimary }} className="text-[10px] font-semibold">
                    {r.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Footer: timestamp & pending/offline/failed status */}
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

      {/* Action Sheet Modal */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable className="flex-1 bg-black/55 justify-end" onPress={() => setMenuOpen(false)}>
          <Pressable
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderTopWidth: 1,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
            className="rounded-t-3xl p-4"
          >
            <View
              style={{ backgroundColor: palette.borderSubtle }}
              className="w-10 h-1 rounded-full self-center mb-3 opacity-80"
            />

            {/* Status row */}
            <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2">
              Change Status
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
              <View className="flex-row gap-2">
                {STATUS_STICKERS.map((st) => {
                  const active = message.status === st.id;
                  return (
                    <Pressable
                      key={st.id}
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
                      }}
                      className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl"
                    >
                      <Text>{st.emoji}</Text>
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                        {st.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {/* Quick actions */}
            <View className="gap-1">
              {onReply ? (
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    onReply(message);
                  }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <Reply size={18} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    Reply
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  onOpenStickerPicker(message);
                }}
                className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
              >
                <SmilePlus size={18} color={palette.textPrimary} />
                <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                  Add Sticker / Tag
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  setReminderModalOpen(true);
                }}
                className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
              >
                <AlarmClock size={18} color="#f59e0b" />
                <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                  {message.remind_at ? 'Edit / Clear Reminder' : 'Set Reminder / Alarm'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  onUpdate(message.id, { is_starred: !message.is_starred });
                }}
                className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
              >
                <Star size={18} color="#f59e0b" fill={message.is_starred ? '#f59e0b' : 'none'} />
                <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                  {message.is_starred ? 'Unstar' : 'Star Task'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  onUpdate(message.id, { is_pinned: !message.is_pinned });
                }}
                className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
              >
                <Pin size={18} color={palette.accent} />
                <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                  {message.is_pinned ? 'Unpin' : 'Pin to Top'}
                </Text>
              </Pressable>

              {message.type !== 'voice' ? (
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    setEditDraft(message.content || '');
                    setEditing(true);
                  }}
                  className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
                >
                  <FileText size={18} color={palette.textPrimary} />
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                    Edit Text
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  if (checklist.length === 0) {
                    onUpdate(message.id, {
                      checklist: [{ id: uuid(), text: 'Subtask 1', done: false }],
                    });
                  }
                }}
                className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl"
              >
                <CheckSquare size={18} color={palette.accent} />
                <Text style={{ color: palette.textPrimary }} className="text-sm font-medium">
                  Add Subtask Checklist
                </Text>
              </Pressable>

              {onMoveMessage && projects.length > 1 ? (
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    setMoveOpen(true);
                  }}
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
            <Pressable
              onPress={() => setLightboxOpen(false)}
              className="absolute top-12 right-4 z-10 p-2 rounded-full bg-white/15"
            >
              <X size={24} color="#fff" />
            </Pressable>
            <Image
              source={{ uri: message.attachment_url! }}
              style={{ width: '96%', height: '80%' }}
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
