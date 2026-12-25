import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Share2, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { STATUS_STICKERS } from '../lib/constants';
import { formatSharedText } from '../lib/helpers';
import {
  discardNativeSharedFiles,
  hydrateSharedFiles,
  type CompressedImageResult,
} from '../lib/nativeBridge';
import type { TaskStatus } from '../lib/types';

interface ShareTargetModalProps {
  onOpenProject: (projectId: string) => void;
}

export function ShareTargetModal({ onOpenProject }: ShareTargetModalProps) {
  const insets = useSafeAreaInsets();
  const { pendingShare, clearPendingShare, projects, palette, isLight, sendMessage, toast } =
    useTaskChat();
  const [text, setText] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [images, setImages] = useState<CompressedImageResult[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeProjects = projects.filter((p) => !p.is_archived);

  useEffect(() => {
    if (!pendingShare) return;
    setText(formatSharedText(pendingShare));
    setStatus('pending');
    if (activeProjects.length > 0) {
      setSelectedProjectId(activeProjects[0].id);
    } else {
      setSelectedProjectId('');
    }
    if (pendingShare.files?.length > 0) {
      setLoadingFiles(true);
      hydrateSharedFiles(pendingShare.files)
        .then((res) => setImages(res))
        .finally(() => setLoadingFiles(false));
    } else {
      setImages([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingShare]);

  // Cold-start race fix: auto-select first project once projects finish loading
  useEffect(() => {
    if (!pendingShare || activeProjects.length === 0) return;
    const stillValid = activeProjects.some((p) => p.id === selectedProjectId);
    if (!selectedProjectId || !stillValid) {
      setSelectedProjectId(activeProjects[0].id);
    }
  }, [pendingShare, activeProjects, selectedProjectId]);

  if (!pendingShare) return null;

  async function handleDismiss() {
    if (pendingShare?.files?.length) {
      await discardNativeSharedFiles(pendingShare.files.map((f) => f.id));
    }
    setImages([]);
    clearPendingShare();
  }

  async function handleSave() {
    if (!selectedProjectId) {
      toast('Select a project first');
      return;
    }
    setSaving(true);
    try {
      if (images.length > 0) {
        for (let i = 0; i < images.length; i++) {
          const img = images[i];
          await sendMessage(selectedProjectId, {
            content: i === 0 ? text.trim() : '',
            status,
            attachmentUri: img.uri,
            attachmentName: img.name,
            attachmentMime: img.mime,
            attachmentSize: img.size,
          });
        }
      } else if (text.trim()) {
        await sendMessage(selectedProjectId, { content: text.trim(), status });
      }
      toast(
        images.length > 1
          ? `Saved ${images.length} shared photos`
          : 'Saved shared item to project'
      );
      const target = selectedProjectId;
      setImages([]);
      clearPendingShare();
      onOpenProject(target);
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save shared item'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={handleDismiss}>
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 bg-black/65 justify-end"
      >
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[90%] p-4"
        >
          <View className="flex-row items-center justify-between mb-3">
            <View className="flex-row items-center gap-2">
              <Share2 size={18} color={palette.accent} />
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Save to TaskChat
              </Text>
            </View>
            <Pressable onPress={handleDismiss} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            {loadingFiles ? (
              <View className="py-4 flex-row items-center gap-2">
                <ActivityIndicator size="small" color={palette.accent} />
                <Text style={{ color: palette.textSecondary }} className="text-xs">
                  Compressing shared images…
                </Text>
              </View>
            ) : images.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
                <View className="flex-row gap-2">
                  {images.map((img, i) => (
                    <View key={i} className="relative">
                      <Image
                        source={{ uri: img.uri }}
                        style={{ width: 88, height: 88, borderRadius: 12 }}
                        resizeMode="cover"
                      />
                    </View>
                  ))}
                </View>
              </ScrollView>
            ) : null}

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1">
              Note / Link
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder="Add caption or task note…"
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                minHeight: 74,
                textAlignVertical: 'top',
              }}
              className="rounded-xl p-3 text-sm mb-3"
            />

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
              Status Tag
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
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
                        className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-full"
                      >
                        <Text className="text-xs">{st.emoji}</Text>
                        <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                          {st.shortLabel}
                        </Text>
                      </Pressable>
                    );
                  }
                )}
              </View>
            </ScrollView>

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
              Choose Project
            </Text>
            <View className="gap-1.5 mb-4">
              {activeProjects.map((p) => {
                const active = selectedProjectId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setSelectedProjectId(p.id)}
                    style={{
                      backgroundColor: active ? 'rgba(16,185,129,0.16)' : palette.bgHeader,
                      borderColor: active ? palette.accent : palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="flex-row items-center gap-2.5 p-2.5 rounded-xl"
                  >
                    <Text className="text-lg">{p.icon || '📁'}</Text>
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold flex-1">
                      {p.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={handleSave}
              disabled={saving || loadingFiles}
              style={{ backgroundColor: palette.accent }}
              className="py-3.5 rounded-xl items-center justify-center"
            >
              <Text className="text-white text-sm font-bold">
                {saving ? 'Saving…' : 'Save to Project'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
