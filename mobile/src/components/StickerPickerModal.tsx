import React, { useState } from 'react';
import {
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
import { Plus, Trash2, X } from 'lucide-react-native';
import { STATUS_STICKERS } from '../lib/constants';
import { PROJECT_COLORS, STICKER_QUICK_EMOJIS } from '../lib/constants';
import { useTaskChat } from '../context/TaskChatContext';
import type { Message, TaskStatus } from '../lib/types';
import { StatusIcon } from './StatusIcon';

interface StickerPickerModalProps {
  visible: boolean;
  targetMessage: Message | null;
  onClose: () => void;
}

export function StickerPickerModal({ visible, targetMessage, onClose }: StickerPickerModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, isLight, stickers, toggleReaction, createSticker, deleteSticker, updateMessage, toast } = useTaskChat();
  const [creating, setCreating] = useState(false);
  const [emoji, setEmoji] = useState('🔥');
  const [label, setLabel] = useState('');
  const [color, setColor] = useState('#10b981');

  const activeIds = new Set((targetMessage?.reactions || []).map((r) => r.id));

  async function handleCreate() {
    if (!label.trim()) {
      toast('Enter a tag label');
      return;
    }
    try {
      const created = await createSticker({ emoji, label: label.trim(), color });
      if (targetMessage) await toggleReaction(targetMessage.id, created.id);
      setLabel('');
      setCreating(false);
      toast('Sticker tag created');
    } catch (err: any) {
      toast(String(err?.message || 'Could not create sticker'));
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 bg-black/60 justify-end"
      >
        <Pressable
          onPress={onClose}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 20),
          }}
          className="rounded-t-3xl px-4 pt-2.5 pb-4 max-h-[84%]"
        >
          <View className="items-center mb-2">
            <View style={{ backgroundColor: palette.borderSubtle }} className="w-10 h-1 rounded-full opacity-80" />
          </View>
          <View
            style={{ borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
            className="flex-row items-center justify-between pb-3 mb-3"
          >
            <View>
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                React with Task Sticker
              </Text>
              <Text style={{ color: palette.textMuted }} className="text-[11px]">
                Set task status or attach stickers (multi-select)
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={() => setCreating((v) => !v)}
                style={{ backgroundColor: palette.bgActive }}
                className="flex-row items-center gap-1 px-2.5 py-1.5 rounded-lg"
              >
                <Plus size={14} color={palette.accent} />
                <Text style={{ color: palette.accent }} className="text-xs font-bold">
                  New
                </Text>
              </Pressable>
              <Pressable onPress={onClose} hitSlop={8}>
                <X size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled">
            {/* Task Status Row */}
            {targetMessage ? (
              <View className="mb-4">
                <Text style={{ color: palette.textSecondary }} className="text-[10px] font-bold uppercase tracking-wider mb-2">
                  Task Status
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {STATUS_STICKERS.map((s) => {
                    const active = targetMessage.status === s.id;
                    const tint = isLight ? s.lightText : s.darkText;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={async () => {
                          await updateMessage(targetMessage.id, { status: s.id as TaskStatus });
                          onClose();
                        }}
                        style={{
                          backgroundColor: active ? (isLight ? s.lightBg : s.darkBg) : palette.bgActive,
                          borderColor: active ? s.dotColor : palette.borderSubtle,
                          borderWidth: active ? 1.5 : 1,
                        }}
                        className="flex-row items-center gap-1.5 px-2.5 py-2 rounded-xl"
                      >
                        <StatusIcon status={s.id as TaskStatus} size={13} color={tint} />
                        <Text style={{ color: active ? tint : palette.textPrimary }} className="text-xs font-semibold">
                          {s.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <Text style={{ color: palette.textSecondary }} className="text-[10px] font-bold uppercase tracking-wider mb-2">
              Stickers &amp; Reactions (multi-select)
            </Text>
            {creating ? (
              <View
                style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                className="rounded-2xl p-3 mb-4"
              >
                <TextInput
                  value={label}
                  onChangeText={setLabel}
                  placeholder="Label (e.g. Waiting, Client)"
                  placeholderTextColor={palette.textMuted}
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="rounded-xl px-3 py-2.5 text-sm mb-3"
                />
                <View className="flex-row flex-wrap gap-1.5 mb-3">
                  {STICKER_QUICK_EMOJIS.map((em) => (
                    <Pressable
                      key={em}
                      onPress={() => setEmoji(em)}
                      style={{
                        backgroundColor: emoji === em ? `${color}30` : palette.bgActive,
                        borderColor: emoji === em ? color : 'transparent',
                        borderWidth: 1,
                      }}
                      className="w-9 h-9 rounded-lg items-center justify-center"
                    >
                      <Text>{em}</Text>
                    </Pressable>
                  ))}
                </View>
                <View className="flex-row gap-2 mb-3">
                  {PROJECT_COLORS.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => setColor(c)}
                      style={{
                        backgroundColor: c,
                        borderColor: color === c ? '#fff' : 'transparent',
                        borderWidth: color === c ? 2 : 0,
                      }}
                      className="w-6 h-6 rounded-full"
                    />
                  ))}
                </View>
                <Pressable onPress={handleCreate} className="py-2.5 rounded-xl bg-emerald-600 items-center">
                  <Text className="text-white text-xs font-bold">Create & Apply</Text>
                </Pressable>
              </View>
            ) : null}

            <View className="flex-row flex-wrap gap-2">
              {stickers.map((st) => {
                const active = activeIds.has(st.id);
                return (
                  <View key={st.id} className="flex-row items-center">
                    <Pressable
                      onPress={async () => {
                        if (targetMessage) {
                          await toggleReaction(targetMessage.id, st.id);
                        }
                      }}
                      style={{
                        backgroundColor: active ? `${st.color}30` : palette.bgActive,
                        borderColor: active ? st.color : 'transparent',
                        borderWidth: 1.5,
                      }}
                      className="flex-row items-center gap-1.5 px-3 py-2 rounded-full"
                    >
                      <Text>{st.emoji}</Text>
                      <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                        {st.label}
                      </Text>
                      {!st.is_builtin ? (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation?.();
                            deleteSticker(st.id);
                          }}
                          hitSlop={6}
                          className="ml-1"
                        >
                          <Trash2 size={11} color="#fb7185" />
                        </Pressable>
                      ) : null}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          <Pressable
            onPress={onClose}
            style={{ backgroundColor: palette.accent }}
            className="mt-3 py-3 rounded-2xl items-center"
          >
            <Text style={{ color: palette.accentFg }} className="text-sm font-bold">
              Done
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
