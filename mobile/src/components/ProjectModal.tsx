import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Eye, EyeOff, Trash2, X } from 'lucide-react-native';
import { PROJECT_COLORS, PROJECT_ICONS } from '../lib/constants';
import { useTaskChat } from '../context/TaskChatContext';
import type { Project } from '../lib/types';

interface ProjectModalProps {
  visible: boolean;
  editingProject?: Project | null;
  defaultCategoryId?: string | null;
  onClose: () => void;
  onDeleted?: () => void;
}

export function ProjectModal({
  visible,
  editingProject,
  defaultCategoryId = null,
  onClose,
  onDeleted,
}: ProjectModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, categories, hiddenProjectIds, createProject, updateProject, deleteProject, clearProjectMessages, toast } =
    useTaskChat();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [icon, setIcon] = useState('📁');
  const [color, setColor] = useState('#10b981');
  const [isPinned, setIsPinned] = useState(false);
  const [showInAll, setShowInAll] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (editingProject) {
      setName(editingProject.name || '');
      setDescription(editingProject.description || '');
      setCategoryId(editingProject.category_id || null);
      setIcon(editingProject.icon || '📁');
      setColor(editingProject.color || '#10b981');
      setIsPinned(Boolean(editingProject.is_pinned));
      setShowInAll(!hiddenProjectIds.includes(editingProject.id));
    } else {
      setName('');
      setDescription('');
      setCategoryId(
        defaultCategoryId && defaultCategoryId !== 'all' ? defaultCategoryId : null
      );
      setIcon('📁');
      setColor('#10b981');
      setIsPinned(false);
      setShowInAll(true);
    }
  }, [visible, editingProject, defaultCategoryId, hiddenProjectIds]);

  async function handleSave() {
    if (!name.trim()) {
      toast('Enter a project name');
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
        });
        toast('Project updated');
      } else {
        await createProject({
          name: name.trim(),
          description: description.trim(),
          category_id: categoryId,
          icon,
          color,
          is_pinned: isPinned,
          showInAll,
        });
        toast('Project created');
      }
      onClose();
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save project'));
    } finally {
      setSaving(false);
    }
  }

  function handleClearChat() {
    if (!editingProject) return;
    Alert.alert(
      'Clear chat?',
      `Delete all tasks and media inside "${editingProject.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All',
          style: 'destructive',
          onPress: async () => {
            await clearProjectMessages(editingProject.id);
            toast('Chat cleared');
            onClose();
          },
        },
      ]
    );
  }

  function handleDelete() {
    if (!editingProject) return;
    Alert.alert(
      'Delete project?',
      `Permanently delete "${editingProject.name}" and all its tasks?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteProject(editingProject.id);
            toast('Project deleted');
            onClose();
            onDeleted?.();
          },
        },
      ]
    );
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior="padding"
        className="flex-1 bg-black/60 justify-end"
      >
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[90%]"
        >
          <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              {editingProject ? 'Project Details' : 'New Project'}
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
              Project Name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Website Launch, Groceries"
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
              placeholder="Short goal or note"
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="rounded-xl px-3.5 py-2.5 text-sm mb-4"
            />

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

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Icon
            </Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {PROJECT_ICONS.map((em) => (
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
                    borderColor: color === c ? '#fff' : 'transparent',
                    borderWidth: color === c ? 2.5 : 0,
                  }}
                  className="w-8 h-8 rounded-full"
                />
              ))}
            </View>

            <View
              style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="flex-row items-center justify-between p-3 rounded-xl mb-3"
            >
              <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                {showInAll ? (
                  <Eye size={18} color={palette.accent} />
                ) : (
                  <EyeOff size={18} color={palette.fgAmber} />
                )}
                <View className="flex-1">
                  <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold">
                    Show in &quot;All&quot; tab
                  </Text>
                  <Text style={{ color: palette.textMuted }} className="text-[11px]">
                    {showInAll
                      ? 'Visible in both All and its category tab'
                      : 'Hidden from All — visible only inside its category tab'}
                  </Text>
                </View>
              </View>
              <Switch
                value={showInAll}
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

            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={{ backgroundColor: palette.accent }}
              className="py-3.5 rounded-xl items-center justify-center mb-3"
            >
              <Text className="text-white text-sm font-bold">
                {saving ? 'Saving…' : editingProject ? 'Save Project' : 'Create Project'}
              </Text>
            </Pressable>

            {editingProject ? (
              <View className="flex-row gap-2 pb-6">
                <Pressable
                  onPress={handleClearChat}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500/15 items-center justify-center"
                >
                  <Text style={{ color: palette.fgAmber }} className="text-xs font-bold">
                    Clear Chat
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleDelete}
                  className="flex-1 py-2.5 rounded-xl bg-rose-500/15 flex-row items-center justify-center gap-1.5"
                >
                  <Trash2 size={14} color="#fb7185" />
                  <Text className="text-rose-400 text-xs font-bold">Delete Project</Text>
                </Pressable>
              </View>
            ) : (
              <View className="h-4" />
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
