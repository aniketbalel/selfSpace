import React, { useEffect, useMemo, useState } from 'react';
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
import { Bookmark, FolderPlus, MessageSquare, Plus, Share2, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { STATUS_STICKERS } from '../lib/constants';
import { formatSharedText } from '../lib/helpers';
import {
  discardNativeSharedFiles,
  hydrateSharedFiles,
  type CompressedImageResult,
} from '../lib/nativeBridge';
import { extractFirstUrl } from '../lib/superFeatures';
import type { TaskStatus } from '../lib/types';

interface ShareTargetModalProps {
  onOpenProject: (projectId: string) => void;
}

export function ShareTargetModal({ onOpenProject }: ShareTargetModalProps) {
  const insets = useSafeAreaInsets();
  const {
    pendingShare,
    clearPendingShare,
    projects,
    folderProjectIds,
    createProject,
    palette,
    isLight,
    sendMessage,
    toast,
  } = useTaskChat();

  const [destMode, setDestMode] = useState<'saves' | 'chats'>('saves');
  const [text, setText] = useState('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [status, setStatus] = useState<TaskStatus>('pending');
  const [images, setImages] = useState<CompressedImageResult[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);

  const folderSet = useMemo(() => new Set(folderProjectIds), [folderProjectIds]);
  const chatProjects = useMemo(
    () => projects.filter((p) => !p.is_archived && !folderSet.has(p.id)),
    [projects, folderSet]
  );
  const saveFolders = useMemo(
    () => projects.filter((p) => !p.is_archived && folderSet.has(p.id)),
    [projects, folderSet]
  );
  const visibleTargets = destMode === 'saves' ? saveFolders : chatProjects;

  useEffect(() => {
    if (!pendingShare) return;
    const formatted = formatSharedText(pendingShare);
    setText(formatted);
    setNewFolderOpen(false);
    setNewFolderName('');
    // Default smartly to Saves for links/reels, or Chats if user has no folders yet
    const hasLink = Boolean(extractFirstUrl(formatted));
    const initialMode: 'saves' | 'chats' = hasLink || saveFolders.length > 0 ? 'saves' : 'chats';
    setDestMode(initialMode);
    setStatus(initialMode === 'saves' ? 'note' : 'pending');
    const pool = initialMode === 'saves' ? saveFolders : chatProjects;
    setSelectedProjectId(pool[0]?.id || '');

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

  useEffect(() => {
    if (!pendingShare) return;
    const stillValid = visibleTargets.some((p) => p.id === selectedProjectId);
    if (!stillValid) {
      setSelectedProjectId(visibleTargets[0]?.id || '');
    }
  }, [pendingShare, destMode, visibleTargets, selectedProjectId]);

  if (!pendingShare) return null;

  async function handleDismiss() {
    if (pendingShare?.files?.length) {
      await discardNativeSharedFiles(pendingShare.files.map((f) => f.id));
    }
    setImages([]);
    clearPendingShare();
  }

  async function handleCreateFolder() {
    if (!newFolderName.trim() || creatingFolder) return;
    setCreatingFolder(true);
    try {
      const created = await createProject({
        name: newFolderName.trim(),
        icon: '🔖',
        color: '#0ea5e9',
        isFolder: true,
      });
      setSelectedProjectId(created.id);
      setNewFolderName('');
      setNewFolderOpen(false);
      toast(`Created folder "${created.name}"`);
    } catch (err: any) {
      toast(String(err?.message || 'Could not create folder'));
    } finally {
      setCreatingFolder(false);
    }
  }

  async function handleSave() {
    if (!selectedProjectId) {
      toast(destMode === 'saves' ? 'Select or create a folder first' : 'Select a chat project first');
      return;
    }
    setSaving(true);
    try {
      const effectiveStatus: TaskStatus = destMode === 'saves' ? 'note' : status;
      if (images.length > 0) {
        for (let i = 0; i < images.length; i++) {
          const img = images[i];
          await sendMessage(selectedProjectId, {
            content: i === 0 ? text.trim() : '',
            status: effectiveStatus,
            attachmentUri: img.uri,
            attachmentName: img.name,
            attachmentMime: img.mime,
            attachmentSize: img.size,
          });
        }
      } else if (text.trim()) {
        await sendMessage(selectedProjectId, { content: text.trim(), status: effectiveStatus });
      }
      toast(
        destMode === 'saves'
          ? 'Saved to your Saves folder'
          : images.length > 1
            ? `Saved ${images.length} photos to chat`
            : 'Saved to reminder chat'
      );
      const target = selectedProjectId;
      setImages([]);
      clearPendingShare();
      if (destMode === 'chats') {
        onOpenProject(target);
      }
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save shared item'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={handleDismiss}>
      <KeyboardAvoidingView behavior="padding" className="flex-1 bg-black/65 justify-end">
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
              <Share2 size={18} color={destMode === 'saves' ? palette.fgSky : palette.accent} />
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                Save to SelfSpace
              </Text>
            </View>
            <Pressable onPress={handleDismiss} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          {/* Choose Destination: Chats vs Saves */}
          <View
            style={{
              backgroundColor: palette.bgInputField,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="flex-row p-1 rounded-2xl mb-3 gap-1"
          >
            <Pressable
              onPress={() => {
                setDestMode('saves');
                setStatus('note');
              }}
              style={{
                backgroundColor: destMode === 'saves' ? '#0284c7' : 'transparent',
              }}
              className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl"
            >
              <Bookmark size={15} color={destMode === 'saves' ? '#fff' : palette.textSecondary} />
              <Text
                style={{ color: destMode === 'saves' ? '#fff' : palette.textSecondary }}
                className="text-xs font-bold"
              >
                Saves ({saveFolders.length})
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setDestMode('chats');
                setStatus('pending');
              }}
              style={{
                backgroundColor: destMode === 'chats' ? palette.accent : 'transparent',
              }}
              className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl"
            >
              <MessageSquare size={15} color={destMode === 'chats' ? '#fff' : palette.textSecondary} />
              <Text
                style={{ color: destMode === 'chats' ? '#fff' : palette.textSecondary }}
                className="text-xs font-bold"
              >
                Chats ({chatProjects.length})
              </Text>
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
                    <Image
                      key={i}
                      source={{ uri: img.uri }}
                      style={{ width: 88, height: 88, borderRadius: 12 }}
                      resizeMode="cover"
                    />
                  ))}
                </View>
              </ScrollView>
            ) : null}

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1">
              {destMode === 'saves' ? 'Link / Note for Later' : 'Reminder / Task Note'}
            </Text>
            <TextInput
              value={text}
              onChangeText={setText}
              multiline
              placeholder={
                destMode === 'saves'
                  ? 'Add a note about this link, reel, or item…'
                  : 'Add reminder or task note…'
              }
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
                minHeight: 70,
                textAlignVertical: 'top',
              }}
              className="rounded-xl p-3 text-sm mb-3"
            />

            {destMode === 'chats' ? (
              <>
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
              </>
            ) : null}

            <View className="flex-row items-center justify-between mb-1.5">
              <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold">
                {destMode === 'saves' ? 'Choose Folder' : 'Choose Chat Project'}
              </Text>
              {destMode === 'saves' ? (
                <Pressable
                  onPress={() => setNewFolderOpen((v) => !v)}
                  className="flex-row items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15"
                >
                  <FolderPlus size={12} color={palette.fgSky} />
                  <Text style={{ color: palette.fgSky }} className="text-[11px] font-bold">
                    New Folder
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {destMode === 'saves' && newFolderOpen ? (
              <View className="flex-row items-center gap-2 mb-2.5">
                <TextInput
                  value={newFolderName}
                  onChangeText={setNewFolderName}
                  onSubmitEditing={handleCreateFolder}
                  placeholder="e.g. Shopping, Reels, Watch Later"
                  placeholderTextColor={palette.textMuted}
                  autoFocus
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.fgSky,
                    borderWidth: 1,
                    flex: 1,
                  }}
                  className="rounded-xl px-3 py-2 text-xs"
                />
                <Pressable
                  onPress={handleCreateFolder}
                  disabled={creatingFolder}
                  style={{ backgroundColor: '#0284c7' }}
                  className="w-9 h-9 rounded-xl items-center justify-center"
                >
                  <Plus size={16} color="#fff" strokeWidth={2.5} />
                </Pressable>
              </View>
            ) : null}

            <View className="gap-1.5 mb-4">
              {visibleTargets.length === 0 ? (
                <View
                  style={{
                    backgroundColor: palette.bgHeader,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="p-3 rounded-xl items-center"
                >
                  <Text style={{ color: palette.textMuted }} className="text-xs text-center">
                    {destMode === 'saves'
                      ? 'No folders yet — tap "New Folder" above to create one.'
                      : 'No chat projects yet.'}
                  </Text>
                </View>
              ) : (
                visibleTargets.map((p) => {
                  const active = selectedProjectId === p.id;
                  const activeColor = destMode === 'saves' ? '#0ea5e9' : palette.accent;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => setSelectedProjectId(p.id)}
                      style={{
                        backgroundColor: active ? `${activeColor}22` : palette.bgHeader,
                        borderColor: active ? activeColor : palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="flex-row items-center gap-2.5 p-2.5 rounded-xl"
                    >
                      <Text className="text-lg">{p.icon || (destMode === 'saves' ? '🔖' : '📁')}</Text>
                      <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold flex-1">
                        {p.name}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>

            <Pressable
              onPress={handleSave}
              disabled={saving || loadingFiles || !selectedProjectId}
              style={{
                backgroundColor: destMode === 'saves' ? '#0284c7' : palette.accent,
                opacity: saving || loadingFiles || !selectedProjectId ? 0.6 : 1,
              }}
              className="py-3.5 rounded-xl items-center justify-center"
            >
              <Text className="text-white text-sm font-bold">
                {saving
                  ? 'Saving…'
                  : destMode === 'saves'
                    ? 'Save to Folder'
                    : 'Save to Chat'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
