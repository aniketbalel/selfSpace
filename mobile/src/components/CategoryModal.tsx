import React, { useEffect, useRef, useState } from 'react';
import {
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
import { CATEGORY_ICONS, PROJECT_COLORS } from '../lib/constants';
import { useTaskChat } from '../context/TaskChatContext';
import type { Category } from '../lib/types';
import { ThemedConfirmModal } from './ThemedSheet';

interface CategoryModalProps {
  visible: boolean;
  editingCategory?: Category | null;
  onClose: () => void;
}

export function CategoryModal({ visible, editingCategory, onClose }: CategoryModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, hiddenCategoryIds, createCategory, updateCategory, deleteCategory, toast } =
    useTaskChat();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('📂');
  const [color, setColor] = useState('#10b981');
  const [showInAll, setShowInAll] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const initKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!visible) {
      initKeyRef.current = null;
      setConfirmDeleteOpen(false);
      return;
    }
    const key = editingCategory?.id || '__new__';
    if (initKeyRef.current === key) return;
    initKeyRef.current = key;
    if (editingCategory) {
      setName(editingCategory.name || '');
      setIcon(editingCategory.icon || '📂');
      setColor(editingCategory.color || '#10b981');
      setShowInAll(!hiddenCategoryIds.includes(editingCategory.id));
    } else {
      setName('');
      setIcon('📂');
      setColor('#10b981');
      setShowInAll(true);
    }
  }, [visible, editingCategory, hiddenCategoryIds]);

  async function handleSave() {
    if (!name.trim()) {
      toast('Enter a category name');
      return;
    }
    setSaving(true);
    try {
      if (editingCategory) {
        await updateCategory(editingCategory.id, {
          name: name.trim(),
          icon,
          color,
          showInAll,
        });
        toast('Category updated');
      } else {
        await createCategory({
          name: name.trim(),
          icon,
          color,
          showInAll,
        });
        toast('Category created');
      }
      onClose();
    } catch (err: any) {
      toast(String(err?.message || 'Failed to save category'));
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!editingCategory) return;
    setConfirmDeleteOpen(true);
  }

  async function executeDelete() {
    if (!editingCategory) return;
    setConfirmDeleteOpen(false);
    await deleteCategory(editingCategory.id);
    toast('Category deleted');
    onClose();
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
          className="rounded-t-3xl max-h-[88%]"
        >
          <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              {editingCategory ? 'Edit Category' : 'New Category'}
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-1.5">
              Category Name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="e.g. Office, Clients, Personal"
              placeholderTextColor={palette.textMuted}
              style={{
                backgroundColor: palette.bgInputField,
                color: palette.textPrimary,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="rounded-xl px-3.5 py-3 text-sm mb-4"
            />

            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Icon
            </Text>
            <View className="flex-row flex-wrap gap-2 mb-4">
              {CATEGORY_ICONS.map((em) => (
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
              Color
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
              className="flex-row items-center justify-between p-3 rounded-xl mb-5"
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
                    Hide projects here from the All view (still visible inside this category).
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

            <View className="flex-row gap-2 pb-6">
              {editingCategory ? (
                <Pressable
                  onPress={handleDelete}
                  className="px-4 py-3 rounded-xl bg-rose-500/20 flex-row items-center justify-center gap-1.5"
                >
                  <Trash2 size={16} color="#fb7185" />
                  <Text className="text-rose-400 text-sm font-bold">Delete</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={handleSave}
                disabled={saving}
                style={{ backgroundColor: palette.accent }}
                className="flex-1 py-3 rounded-xl items-center justify-center"
              >
                <Text className="text-white text-sm font-bold">
                  {saving ? 'Saving…' : editingCategory ? 'Save Changes' : 'Create Category'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <ThemedConfirmModal
        visible={confirmDeleteOpen}
        palette={palette}
        title="Delete category?"
        message={`Projects & folders inside "${editingCategory?.name || ''}" will remain uncategorized.`}
        confirmLabel="Delete"
        danger
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={executeDelete}
      />
    </Modal>
  );
}
