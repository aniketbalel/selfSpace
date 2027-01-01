import React, { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Archive, Bookmark, Check, CheckSquare, Download, Eye, EyeOff, Trash2, X } from 'lucide-react-native';
import { PROJECT_COLORS, PROJECT_ICONS } from '../lib/constants';
import { useTaskChat } from '../context/TaskChatContext';
import type { Project } from '../lib/types';
import { TaskChatLogo } from './TaskChatLogo';
import { ThemedBottomSheet, ThemedConfirmModal } from './ThemedSheet';

const FOLDER_ICONS = ['🔖', '🛍️', '🎬', '🔗', '📌', '🗂️', '💡', '📚', '🎧', '🍔', '✈️', '🏷️', '🎵', '📰', '🏠', '🎯'];

interface ProjectModalProps {
  visible: boolean;
  editingProject?: Project | null;
  defaultCategoryId?: string | null;
  defaultIsFolder?: boolean;
  lockThreadType?: boolean;
  onClose: () => void;
  onDeleted?: () => void;
}

export function ProjectModal({
  visible,
  editingProject,
  defaultCategoryId = null,
  defaultIsFolder = false,
  lockThreadType = false,
  onClose,
  onDeleted,
}: ProjectModalProps) {
  const {
    palette,
    categories,
    allMessages,
    hiddenCategoryIds,
    hiddenProjectIds,
    folderProjectIds,
    createProject,
    updateProject,
    deleteProject,
    clearProjectMessages,
    toast,
  } = useTaskChat();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [icon, setIcon] = useState('📁');
  const [color, setColor] = useState('#10b981');
  const [isPinned, setIsPinned] = useState(false);
  const [showInAll, setShowInAll] = useState(true);
  const [isFolder, setIsFolder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'clear' | 'clear_done' | 'delete' | null>(null);
  const initKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) {
      initKeyRef.current = null;
      setConfirmMode(null);
      return;
    }
    const key = editingProject?.id || (defaultIsFolder ? '__new_folder__' : '__new_project__');
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;
    if (editingProject) {
      setName(editingProject.name || '');
      setDescription(editingProject.description || '');
      setCategoryId(editingProject.category_id || null);
      setIcon(editingProject.icon || '📁');
      setColor(editingProject.color || '#10b981');
      setIsPinned(Boolean(editingProject.is_pinned));
      setShowInAll(!hiddenProjectIds.includes(editingProject.id));
      setIsFolder(folderProjectIds.includes(editingProject.id));
    } else {
      setName('');
      setDescription('');
      setCategoryId(
        defaultCategoryId && defaultCategoryId !== 'all' && defaultCategoryId !== 'none'
          ? defaultCategoryId
          : null
      );
      setIcon(defaultIsFolder ? '🔖' : '📁');
      setColor(defaultIsFolder ? '#0ea5e9' : '#10b981');
      setIsPinned(false);
      setShowInAll(true);
      setIsFolder(defaultIsFolder);
    }
  }, [visible, editingProject, defaultCategoryId, defaultIsFolder, hiddenProjectIds, folderProjectIds]);

  async function handleSave() {
    if (!name.trim()) {
      toast(isFolder ? 'Enter a folder name' : 'Enter a project name');
      return;
    }
    setSaving(true);
    try {
      if (editingProject) {
        await updateProject(editingProject.id, {
          name: name.trim(),
          description: description.trim(),
          category_id: categoryId,
          icon,
          color,
          is_pinned: isPinned,
          showInAll,
          isFolder,
        });
        toast(isFolder ? 'Folder updated' : 'Project updated');
      } else {
        await createProject({
          name: name.trim(),
          description: description.trim(),
          category_id: categoryId,
          icon,
          color,
          is_pinned: isPinned,
          showInAll,
          isFolder,
        });
        toast(isFolder ? 'Folder created' : 'Project created');
      }
      onClose();
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save'));
    } finally {
      setSaving(false);
    }
  }

  function handleClearChat() {
    if (!editingProject) return;
    setConfirmMode('clear');
  }

  function handleDelete() {
    if (!editingProject) return;
    setConfirmMode('delete');
  }

  async function handleExportChat() {
    if (!editingProject) return;
    try {
      const msgs = allMessages.filter((m) => m.project_id === editingProject.id);
      const lines = msgs.map(
        (m) =>
          `[${m.created_at}] [${m.status.toUpperCase()}] ${
            m.type === 'voice' ? `(Voice ${Math.round((m.duration_ms || 0) / 1000)}s) ` : ''
          }${m.content || m.attachment_name || ''}`
      );
      const dest = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}selfspace-${editingProject.name.replace(/[^a-z0-9]/gi, '_')}.txt`;
      await FileSystem.writeAsStringAsync(dest, `${editingProject.name}\n\n${lines.join('\n')}`);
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

  async function executeConfirm() {
    if (!editingProject) return;
    const mode = confirmMode;
    setConfirmMode(null);
    if (mode === 'clear_done') {
      await clearProjectMessages(editingProject.id, { onlyDone: true });
      toast('Cleared completed tasks');
      onClose();
    } else if (mode === 'clear') {
      await clearProjectMessages(editingProject.id);
      toast(isFolder ? 'Folder cleared' : 'Chat cleared');
      onClose();
    } else if (mode === 'delete') {
      await deleteProject(editingProject.id);
      toast(isFolder ? 'Folder deleted' : 'Project deleted');
      onClose();
      onDeleted?.();
    }
  }

  const iconChoices = isFolder ? FOLDER_ICONS : PROJECT_ICONS;
  const parentCategoryHidden =
    !isFolder && Boolean(categoryId) && hiddenCategoryIds.includes(categoryId as string);
  const savedCount = editingProject
    ? (editingProject.message_count ?? editingProject.total_tasks ?? 0)
    : 0;

  return (
    <>
      <ThemedBottomSheet
        visible={visible}
        palette={palette}
        onClose={onClose}
        title={
          editingProject
            ? isFolder
              ? 'Folder Details'
              : 'Project Details'
            : isFolder
              ? 'New Saved Folder'
              : 'New Project'
        }
        maxHeightClass="max-h-[90%]"
        headerRight={
          <Pressable onPress={onClose} hitSlop={8}>
            <X size={20} color={palette.textSecondary} />
          </Pressable>
        }
      >
        <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
          {/* 4-Stat Bar + Logo preview when editing */}
          {editingProject ? (
            <View className="mb-4 gap-2.5">
              <View className="flex-row items-center gap-3">
                <View
                  style={{ backgroundColor: `${color}24`, borderColor: `${color}55`, borderWidth: 1 }}
                  className="w-11 h-11 rounded-2xl items-center justify-center overflow-hidden"
                >
                  {!icon || icon === '📁' ? (
                    <TaskChatLogo size={32} />
                  ) : (
                    <Text className="text-2xl">{icon}</Text>
                  )}
                </View>
                <View className="flex-1 min-w-0">
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-bold" numberOfLines={1}>
                    {editingProject.name}
                  </Text>
                  <Text style={{ color: palette.textMuted }} className="text-[11px]">
                    {isFolder ? 'Saved Folder' : 'Task Project'}
                  </Text>
                </View>
              </View>
              {isFolder ? (
                <View
                  style={{
                    backgroundColor: 'rgba(14,165,233,0.12)',
                    borderColor: 'rgba(14,165,233,0.35)',
                    borderWidth: 1,
                  }}
                  className="flex-row items-center justify-between px-3.5 py-2.5 rounded-xl"
                >
                  <View className="flex-row items-center gap-2">
                    <Bookmark size={15} color={palette.fgSky} />
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                      Saved Folder
                    </Text>
                  </View>
                  <Text
                    style={{ color: palette.fgSky, fontVariant: ['tabular-nums'] }}
                    className="text-xs font-bold"
                  >
                    {savedCount} {savedCount === 1 ? 'saved item' : 'saved items'}
                  </Text>
                </View>
              ) : (
                <View className="flex-row gap-1.5">
                  {[
                    { label: 'Total', value: editingProject.total_tasks || 0, color: palette.textPrimary },
                    { label: 'Active', value: editingProject.pending_count || 0, color: palette.fgAmber },
                    { label: 'Done', value: editingProject.done_count || 0, color: palette.fgEmerald },
                    { label: 'Voice', value: editingProject.voice_count || 0, color: palette.fgSky },
                  ].map((s) => (
                    <View
                      key={s.label}
                      style={{
                        backgroundColor: palette.bgHeader,
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="flex-1 py-2 rounded-xl items-center"
                    >
                      <Text
                        style={{ color: s.color, fontVariant: ['tabular-nums'] }}
                        className="text-sm font-bold"
                      >
                        {s.value}
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold">
                        {s.label}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}
            {/* Project vs Folder Segmented Selector */}
            {!lockThreadType ? (
              <>
                <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
                  Thread Type
                </Text>
                <View
                  style={{
                    backgroundColor: palette.bgInputField,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row p-1 rounded-2xl mb-4 gap-1"
                >
                  <Pressable
                    onPress={() => {
                      setIsFolder(false);
                      if (!editingProject) {
                        if (icon === '🔖') setIcon('📁');
                        if (color === '#0ea5e9') setColor('#10b981');
                      }
                    }}
                    style={{
                      backgroundColor: !isFolder ? palette.accent : 'transparent',
                    }}
                    className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl"
                  >
                    <CheckSquare size={15} color={!isFolder ? palette.accentFg : palette.textSecondary} />
                    <Text
                      style={{ color: !isFolder ? palette.accentFg : palette.textSecondary }}
                      className="text-xs font-bold"
                    >
                      Task Project
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setIsFolder(true);
                      if (!editingProject) {
                        if (icon === '📁') setIcon('🔖');
                        if (color === '#10b981') setColor('#0ea5e9');
                      }
                    }}
                    style={{
                      backgroundColor: isFolder ? '#0284c7' : 'transparent',
                    }}
                    className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl"
                  >
                    <Bookmark size={15} color={isFolder ? '#fff' : palette.textSecondary} />
                    <Text
                      style={{ color: isFolder ? '#fff' : palette.textSecondary }}
                      className="text-xs font-bold"
                    >
                      Saved Folder
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : null}

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
              {isFolder ? 'Folder Name' : 'Project Name'}
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder={
                isFolder
                  ? 'e.g. Shopping Links, Reels, Watch Later'
                  : 'e.g. Website Launch, Groceries'
              }
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="rounded-xl px-3.5 py-3 text-sm mb-3"
            />

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
              Description (optional)
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={
                isFolder
                  ? 'Reels, product links, articles saved for later'
                  : 'Short goal or note'
              }
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="rounded-xl px-3.5 py-2.5 text-sm mb-4"
            />

            {!isFolder ? (
              <>
                <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
                  Category
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
                  <View className="flex-row gap-2">
                    <Pressable
                      onPress={() => setCategoryId(null)}
                      style={{
                        backgroundColor: categoryId === null ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                        borderColor: categoryId === null ? palette.accent : 'transparent',
                        borderWidth: 1,
                      }}
                      className="px-3 py-2 rounded-xl"
                    >
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                        None
                      </Text>
                    </Pressable>
                    {categories.map((c) => (
                      <Pressable
                        key={c.id}
                        onPress={() => setCategoryId(c.id)}
                        style={{
                          backgroundColor:
                            categoryId === c.id ? `${c.color}30` : palette.bgActive,
                          borderColor: categoryId === c.id ? c.color : 'transparent',
                          borderWidth: 1,
                        }}
                        className="flex-row items-center gap-1.5 px-3 py-2 rounded-xl"
                      >
                        <Text>{c.icon || '📂'}</Text>
                        <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                          {c.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
              </>
            ) : null}

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Icon
            </Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {iconChoices.map((em) => (
                <Pressable
                  key={em}
                  onPress={() => setIcon(em)}
                  style={{
                    backgroundColor: icon === em ? `${color}30` : palette.bgActive,
                    borderColor: icon === em ? color : 'transparent',
                    borderWidth: 1.5,
                  }}
                  className="w-10 h-10 rounded-xl items-center justify-center"
                >
                  <Text className="text-lg">{em}</Text>
                </Pressable>
              ))}
            </View>

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Accent Color
            </Text>
            <View className="flex-row flex-wrap gap-2.5 mb-4">
              {PROJECT_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setColor(c)}
                  style={{
                    backgroundColor: c,
                    borderColor: color === c ? palette.textPrimary : 'transparent',
                    borderWidth: color === c ? 2.5 : 0,
                  }}
                  className="w-8 h-8 rounded-full"
                />
              ))}
            </View>

            {!isFolder ? (
              <>
                <View
                  style={{
                    backgroundColor: palette.bgHeader,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                    opacity: parentCategoryHidden ? 0.65 : 1,
                  }}
                  className="flex-row items-center justify-between p-3 rounded-xl mb-3"
                >
                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                    {!parentCategoryHidden && showInAll ? (
                      <Eye size={18} color={palette.accent} />
                    ) : (
                      <EyeOff size={18} color={palette.fgAmber} />
                    )}
                    <View className="flex-1">
                      <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold">
                        Show in &quot;All&quot; tab
                      </Text>
                      <Text style={{ color: palette.textMuted }} className="text-[11px]">
                        {parentCategoryHidden
                          ? 'Hidden from All because its category is hidden.'
                          : showInAll
                            ? 'Visible in both All and its category tab'
                            : 'Hidden from All — visible only inside its category tab'}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={parentCategoryHidden ? false : showInAll}
                    disabled={parentCategoryHidden}
                    onValueChange={setShowInAll}
                    trackColor={{ false: '#475569', true: '#10b981' }}
                    thumbColor="#fff"
                  />
                </View>

                <View
                  style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="flex-row items-center justify-between p-3 rounded-xl mb-4"
                >
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold">
                    Pin to top
                  </Text>
                  <Switch
                    value={isPinned}
                    onValueChange={setIsPinned}
                    trackColor={{ false: '#475569', true: '#10b981' }}
                    thumbColor="#fff"
                  />
                </View>
              </>
            ) : null}

            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={{ backgroundColor: isFolder ? '#0284c7' : palette.accent }}
              className="py-3.5 rounded-xl items-center justify-center mb-3"
            >
              <Text
                style={{ color: isFolder ? '#fff' : palette.accentFg }}
                className="text-sm font-bold"
              >
                {saving
                  ? 'Saving...'
                  : editingProject
                    ? isFolder
                      ? 'Save Folder'
                      : 'Save Project'
                    : isFolder
                      ? 'Create Folder'
                      : 'Create Project'}
              </Text>
            </Pressable>

            {editingProject ? (
              <View className="gap-2 pb-6">
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={handleExportChat}
                    style={{
                      backgroundColor: palette.bgHeader,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="flex-1 py-2.5 rounded-xl flex-row items-center justify-center gap-1.5"
                  >
                    <Download size={14} color={palette.fgSky} />
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                      Export (.txt)
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={async () => {
                      await updateProject(editingProject.id, {
                        is_archived: !editingProject.is_archived,
                      });
                      toast(editingProject.is_archived ? 'Restored' : 'Archived');
                      onClose();
                    }}
                    style={{
                      backgroundColor: palette.bgHeader,
                      borderColor: palette.borderSubtle,
                      borderWidth: 1,
                    }}
                    className="flex-1 py-2.5 rounded-xl flex-row items-center justify-center gap-1.5"
                  >
                    <Archive size={14} color={palette.textSecondary} />
                    <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                      {editingProject.is_archived ? 'Unarchive' : 'Archive'}
                    </Text>
                  </Pressable>
                </View>
                {!isFolder ? (
                  <Pressable
                    onPress={() => setConfirmMode('clear_done')}
                    className="py-2.5 rounded-xl bg-emerald-500/15 flex-row items-center justify-center gap-1.5"
                  >
                    <Check size={14} color={palette.fgEmerald} />
                    <Text style={{ color: palette.fgEmerald }} className="text-xs font-bold">
                      Clear Done Tasks
                    </Text>
                  </Pressable>
                ) : null}
                <View className="flex-row gap-2">
                  <Pressable
                    onPress={handleClearChat}
                    className="flex-1 py-2.5 rounded-xl bg-amber-500/15 items-center justify-center"
                  >
                    <Text style={{ color: palette.fgAmber }} className="text-xs font-bold">
                      {isFolder ? 'Clear Folder' : 'Clear Chat'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleDelete}
                    className="flex-1 py-2.5 rounded-xl bg-rose-500/15 flex-row items-center justify-center gap-1.5"
                  >
                    <Trash2 size={14} color={palette.fgRose} />
                    <Text style={{ color: palette.fgRose }} className="text-xs font-bold">
                      {isFolder ? 'Delete Folder' : 'Delete Project'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View className="h-4" />
            )}
          </ScrollView>
      </ThemedBottomSheet>
      <ThemedConfirmModal
        visible={confirmMode !== null}
        palette={palette}
        title={
          confirmMode === 'clear_done'
            ? 'Clear done tasks?'
            : confirmMode === 'clear'
              ? isFolder
                ? 'Clear folder?'
                : 'Clear chat?'
              : isFolder
                ? 'Delete folder?'
                : 'Delete project?'
        }
        message={
          confirmMode === 'clear_done'
            ? `Remove all completed tasks inside "${editingProject?.name || ''}"?`
            : confirmMode === 'clear'
              ? `Delete all saved items and media inside "${editingProject?.name || ''}"?`
              : `Permanently delete "${editingProject?.name || ''}" and all its items?`
        }
        confirmLabel={
          confirmMode === 'clear_done' ? 'Clear Done' : confirmMode === 'clear' ? 'Clear All' : 'Delete'
        }
        danger
        onCancel={() => setConfirmMode(null)}
        onConfirm={executeConfirm}
      />
    </>
  );
}
