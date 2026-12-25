import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import {
  AlarmClock,
  Bell,
  Image as ImageIcon,
  Mic,
  Paperclip,
  Pause,
  Play,
  Send,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react-native';
import {
  STATUS_STICKERS,
  formatDurationMs,
  formatRemindBadge,
  reminderPresetIso,
} from '../lib/constants';
import type { ThemePalette } from '../lib/constants';
import { compressImageUri, type CompressedImageResult } from '../lib/nativeBridge';
import type { CreateMessagePayload, Message, RemindType, TaskStatus } from '../lib/types';
import { ReminderModal } from './ReminderModal';

interface PendingAttachment {
  uri: string;
  name: string;
  mime: string;
  size: number;
  isImage: boolean;
}

interface ChatComposerProps {
  palette: ThemePalette;
  isLight: boolean;
  defaultRemindType: RemindType;
  replyTo?: Message | null;
  onCancelReply?: () => void;
  onSend: (payload: CreateMessagePayload) => Promise<void> | void;
  onToast?: (msg: string) => void;
}

export function ChatComposer({
  palette,
  isLight,
  defaultRemindType,
  replyTo,
  onCancelReply,
  onSend,
  onToast,
}: ChatComposerProps) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [remindAt, setRemindAt] = useState<string | null>(null);
  const [remindType, setRemindType] = useState<RemindType>(defaultRemindType || 'alarm');
  const [remindOpen, setRemindOpen] = useState(false);
  const [customRemindOpen, setCustomRemindOpen] = useState(false);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [attachment, setAttachment] = useState<PendingAttachment | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const waveRef = useRef<number[]>([]);

  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recState = useAudioRecorderState(recorder, 200);

  useEffect(() => {
    setRemindType(defaultRemindType || 'alarm');
  }, [defaultRemindType]);

  useEffect(() => {
    if (!isRecording || isPaused) return;
    const rawDb = recState.metering;
    const amp =
      typeof rawDb === 'number' && Number.isFinite(rawDb)
        ? Math.max(14, Math.min(100, Math.round(((rawDb + 60) / 60) * 86 + 14)))
        : Math.max(18, Math.min(95, 25 + Math.round(Math.random() * 55)));
    waveRef.current.push(amp);
    if (waveRef.current.length > 48) waveRef.current.shift();
  }, [isRecording, isPaused, recState.durationMillis, recState.metering]);

  async function startRecording() {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        onToast?.('Microphone permission denied');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      waveRef.current = [];
      recorder.record();
      setIsRecording(true);
      setIsPaused(false);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    } catch (err: any) {
      onToast?.(String(err?.message || 'Unable to start voice recording'));
    }
  }

  function togglePauseRecording() {
    if (!isRecording) return;
    try {
      if (isPaused) {
        recorder.record();
        setIsPaused(false);
      } else {
        recorder.pause();
        setIsPaused(true);
      }
    } catch {
      // ignore if pause unsupported on device
    }
  }

  async function cancelRecording() {
    try {
      await recorder.stop();
    } catch {
      // ignore
    }
    setIsRecording(false);
    setIsPaused(false);
    waveRef.current = [];
    await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
  }

  async function sendRecording() {
    const durationMs = Math.max(300, recState.durationMillis || 0);
    const wave = [...waveRef.current];
    try {
      await recorder.stop();
      const uri = recorder.uri;
      setIsRecording(false);
      setIsPaused(false);
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      if (!uri) {
        onToast?.('Recording failed — no audio saved');
        return;
      }
      const info = await FileSystem.getInfoAsync(uri).catch(() => null);
      const size = info && 'size' in info && typeof info.size === 'number' ? info.size : 0;
      await onSend({
        content: text.trim(),
        status,
        remind_at: remindAt,
        remind_type: remindAt ? remindType : null,
        reply_to_id: replyTo?.id || null,
        reply_to_preview: replyTo
          ? {
              id: replyTo.id,
              project_id: replyTo.project_id,
              type: replyTo.type,
              content: replyTo.content,
              duration_ms: replyTo.duration_ms,
              status: replyTo.status,
              attachment_name: replyTo.attachment_name,
            }
          : null,
        audioUri: uri,
        audioMime: 'audio/mp4',
        audioSize: size,
        duration_ms: durationMs,
        waveform: wave,
      });
      setText('');
      setRemindAt(null);
      setRemindOpen(false);
      onCancelReply?.();
    } catch (err: any) {
      setIsRecording(false);
      onToast?.(String(err?.message || 'Could not send voice note'));
    }
  }

  async function pickPhoto(useCamera: boolean) {
    setAttachMenuOpen(false);
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        onToast?.(useCamera ? 'Camera permission required' : 'Gallery permission required');
        return;
      }
      const res = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.9 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.9 });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      const compressed: CompressedImageResult = await compressImageUri(
        asset.uri,
        asset.fileName || 'photo.jpg',
        1600,
        0.78,
        { width: asset.width, height: asset.height }
      );
      setAttachment({
        uri: compressed.uri,
        name: compressed.name,
        mime: compressed.mime,
        size: compressed.size,
        isImage: true,
      });
    } catch {
      onToast?.('Failed to pick photo');
    }
  }

  async function pickDocument() {
    setAttachMenuOpen(false);
    try {
      const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.length) return;
      const asset = res.assets[0];
      setAttachment({
        uri: asset.uri,
        name: asset.name || 'attachment',
        mime: asset.mimeType || 'application/octet-stream',
        size: asset.size || 0,
        isImage: Boolean(asset.mimeType?.startsWith('image/')),
      });
    } catch {
      onToast?.('Failed to pick file');
    }
  }

  async function handleSend() {
    const cleanText = text.trim();
    if (!cleanText && !attachment) return;
    const payload: CreateMessagePayload = {
      content: cleanText,
      status,
      remind_at: remindAt,
      remind_type: remindAt ? remindType : null,
      reply_to_id: replyTo?.id || null,
      reply_to_preview: replyTo
        ? {
            id: replyTo.id,
            project_id: replyTo.project_id,
            type: replyTo.type,
            content: replyTo.content,
            duration_ms: replyTo.duration_ms,
            status: replyTo.status,
            attachment_name: replyTo.attachment_name,
          }
        : null,
      attachmentUri: attachment?.uri || null,
      attachmentName: attachment?.name || null,
      attachmentMime: attachment?.mime || null,
      attachmentSize: attachment?.size || 0,
    };
    setText('');
    setAttachment(null);
    setRemindAt(null);
    setRemindOpen(false);
    onCancelReply?.();
    await onSend(payload);
  }

  const hasSendable = text.trim().length > 0 || Boolean(attachment);

  return (
    <View
      style={{
        backgroundColor: palette.bgInput,
        borderTopColor: palette.borderSubtle,
        borderTopWidth: 1,
        paddingBottom: Math.max(insets.bottom, 6),
      }}
    >
      {/* Reply Preview */}
      {replyTo ? (
        <View
          style={{ backgroundColor: palette.bgHeader, borderLeftColor: palette.accent, borderLeftWidth: 3 }}
          className="flex-row items-center justify-between px-3 py-2 mx-2 mt-2 rounded-lg"
        >
          <View className="flex-1 pr-2">
            <Text style={{ color: palette.accent }} className="text-[11px] font-bold">
              Replying to task
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-xs" numberOfLines={1}>
              {replyTo.content ||
                (replyTo.type === 'voice' ? 'Voice note' : replyTo.attachment_name || 'Attachment')}
            </Text>
          </View>
          <Pressable onPress={onCancelReply} hitSlop={8}>
            <X size={16} color={palette.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Attachment Preview */}
      {attachment ? (
        <View
          style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
          className="flex-row items-center gap-2.5 mx-2 mt-2 p-2 rounded-xl"
        >
          {attachment.isImage ? (
            <Image source={{ uri: attachment.uri }} style={{ width: 44, height: 44, borderRadius: 8 }} />
          ) : (
            <View className="w-11 h-11 rounded-lg bg-emerald-500/15 items-center justify-center">
              <Paperclip size={18} color={palette.accent} />
            </View>
          )}
          <View className="flex-1">
            <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold" numberOfLines={1}>
              {attachment.name}
            </Text>
            <Text style={{ color: palette.textMuted }} className="text-[10px]">
              {attachment.isImage ? 'Compressed photo ready' : 'File ready to attach'}
            </Text>
          </View>
          <Pressable onPress={() => setAttachment(null)} hitSlop={8}>
            <X size={18} color={palette.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Attachment menu */}
      {attachMenuOpen ? (
        <View className="flex-row gap-2 px-3 pt-2">
          <Pressable
            onPress={() => pickPhoto(false)}
            style={{ backgroundColor: palette.bgActive }}
            className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
          >
            <ImageIcon size={15} color="#10b981" />
            <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
              Gallery
            </Text>
          </Pressable>
          <Pressable
            onPress={() => pickPhoto(true)}
            style={{ backgroundColor: palette.bgActive }}
            className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
          >
            <ImageIcon size={15} color="#0ea5e9" />
            <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
              Camera
            </Text>
          </Pressable>
          <Pressable
            onPress={pickDocument}
            style={{ backgroundColor: palette.bgActive }}
            className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
          >
            <Paperclip size={15} color="#f59e0b" />
            <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
              File
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Reminder preset panel */}
      {remindOpen ? (
        <View
          style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
          className="mx-2 mt-2 p-2.5 rounded-xl"
        >
          <View className="flex-row items-center justify-between mb-2">
            <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
              Reminder & Alert Mode
            </Text>
            {remindAt ? (
              <Pressable onPress={() => setRemindAt(null)}>
                <Text className="text-xs text-rose-400 font-semibold">Clear</Text>
              </Pressable>
            ) : null}
          </View>
          <View className="flex-row flex-wrap gap-1.5 mb-2">
            {[
              { id: '15m', label: '+15m' },
              { id: '1h', label: '+1h' },
              { id: '3h', label: '+3h' },
              { id: 'tonight', label: 'Tonight 8pm' },
              { id: 'tomorrow_9', label: 'Tomorrow 9am' },
            ].map((p) => (
              <Pressable
                key={p.id}
                onPress={() => setRemindAt(reminderPresetIso(p.id))}
                style={{ backgroundColor: palette.bgActive }}
                className="px-2.5 py-1.5 rounded-lg"
              >
                <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">
                  {p.label}
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => {
                setRemindOpen(false);
                setCustomRemindOpen(true);
              }}
              style={{
                backgroundColor: 'rgba(245,158,11,0.16)',
                borderColor: 'rgba(245,158,11,0.4)',
                borderWidth: 1,
              }}
              className="px-2.5 py-1.5 rounded-lg"
            >
              <Text style={{ color: palette.fgAmber }} className="text-[11px] font-bold">
                Custom…
              </Text>
            </Pressable>
          </View>
          <View className="flex-row gap-1.5">
            {(
              [
                { id: 'alarm', label: 'Alarm', Icon: AlarmClock },
                { id: 'notification', label: 'Notify', Icon: Bell },
                { id: 'in_app', label: 'In-App', Icon: Smartphone },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = remindType === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setRemindType(id)}
                  style={{
                    backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                    borderColor: active ? palette.accent : 'transparent',
                    borderWidth: 1,
                  }}
                  className="flex-1 flex-row items-center justify-center gap-1 py-1.5 rounded-lg"
                >
                  <Icon size={13} color={active ? palette.accent : palette.textSecondary} />
                  <Text
                    style={{ color: active ? palette.accent : palette.textPrimary }}
                    className="text-[11px] font-semibold"
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Mobile compact strip: Remind LEFT + Status tags scrollable RIGHT */}
      <View className="flex-row items-center px-2 pt-2 gap-1.5">
        <Pressable
          onPress={() => setRemindOpen((v) => !v)}
          style={{
            backgroundColor: remindAt ? 'rgba(245,158,11,0.18)' : palette.bgActive,
            borderColor: remindAt ? '#f59e0b' : 'transparent',
            borderWidth: 1,
          }}
          className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
        >
          <AlarmClock size={12} color={remindAt ? '#f59e0b' : palette.textSecondary} />
          <Text
            style={{ color: remindAt ? palette.fgAmber : palette.textPrimary }}
            className="text-[11px] font-semibold"
          >
            {remindAt ? formatRemindBadge(remindAt) : 'Remind'}
          </Text>
        </Pressable>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="flex-1">
          <View className="flex-row gap-1.5">
            {STATUS_STICKERS.filter((s) => ['pending', 'working', 'due', 'note'].includes(s.id)).map(
              (st) => {
                const active = status === st.id;
                return (
                  <Pressable
                    key={st.id}
                    onPress={() => setStatus(st.id)}
                    style={{
                      backgroundColor: active
                        ? isLight
                          ? st.lightBg
                          : st.darkBg
                        : palette.bgActive,
                      borderColor: active ? st.dotColor : 'transparent',
                      borderWidth: 1,
                    }}
                    className="flex-row items-center gap-1 px-2.5 py-1 rounded-full"
                  >
                    <Text className="text-[11px]">{st.emoji}</Text>
                    <Text
                      style={{
                        color: active
                          ? isLight
                            ? st.lightText
                            : st.darkText
                          : palette.textSecondary,
                      }}
                      className="text-[11px] font-semibold"
                    >
                      {st.shortLabel}
                    </Text>
                  </Pressable>
                );
              }
            )}
          </View>
        </ScrollView>
      </View>

      {/* Main input / voice recording bar */}
      {isRecording ? (
        <View className="flex-row items-center gap-2 px-3 py-2.5">
          <Pressable
            onPress={cancelRecording}
            className="w-10 h-10 rounded-full bg-rose-500/20 items-center justify-center"
          >
            <Trash2 size={18} color="#fb7185" />
          </Pressable>
          <View
            style={{ backgroundColor: palette.bgInputField }}
            className="flex-1 flex-row items-center justify-between px-3 py-2.5 rounded-full"
          >
            <View className="flex-row items-center gap-2">
              <View
                className={`w-2.5 h-2.5 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-rose-500'}`}
              />
              <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                {formatDurationMs(recState.durationMillis || 0)}
              </Text>
            </View>
            <Text style={{ color: palette.textSecondary }} className="text-xs">
              {isPaused ? 'Paused' : 'Recording…'}
            </Text>
          </View>
          <Pressable
            onPress={togglePauseRecording}
            style={{ backgroundColor: palette.bgActive }}
            className="w-10 h-10 rounded-full items-center justify-center"
          >
            {isPaused ? (
              <Play size={16} color={palette.accent} fill={palette.accent} />
            ) : (
              <Pause size={16} color={palette.fgAmber} />
            )}
          </Pressable>
          <Pressable
            onPress={sendRecording}
            style={{ backgroundColor: palette.accent }}
            className="w-11 h-11 rounded-full items-center justify-center"
          >
            <Send size={18} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <View className="flex-row items-end gap-2 px-2 py-2">
          <Pressable
            onPress={() => setAttachMenuOpen((v) => !v)}
            style={{ backgroundColor: palette.bgActive }}
            className="w-10 h-10 rounded-full items-center justify-center"
          >
            <Paperclip size={18} color={palette.textSecondary} />
          </Pressable>

          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Write a task… (Enter for new line)"
            placeholderTextColor={palette.textMuted}
            multiline
            maxLength={5000}
            style={{
              flex: 1,
              backgroundColor: palette.bgInputField,
              color: palette.textPrimary,
              borderRadius: 22,
              paddingHorizontal: 14,
              paddingVertical: 10,
              maxHeight: 110,
              fontSize: 15,
            }}
          />

          {hasSendable ? (
            <Pressable
              onPress={handleSend}
              style={{ backgroundColor: palette.accent }}
              className="w-11 h-11 rounded-full items-center justify-center"
            >
              <Send size={18} color="#fff" />
            </Pressable>
          ) : (
            <Pressable
              onPress={startRecording}
              style={{ backgroundColor: palette.accent }}
              className="w-11 h-11 rounded-full items-center justify-center"
            >
              <Mic size={20} color="#fff" />
            </Pressable>
          )}
        </View>
      )}
      <ReminderModal
        visible={customRemindOpen}
        initialRemindAt={remindAt}
        initialRemindType={remindType}
        title="Schedule Task Reminder"
        onSave={(nextIso, nextType) => {
          setRemindAt(nextIso);
          setRemindType(nextType);
        }}
        onClose={() => setCustomRemindOpen(false)}
      />
    </View>
  );
}
