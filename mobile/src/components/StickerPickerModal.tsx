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
import { PROJECT_COLORS, STICKER_QUICK_EMOJIS } from '../lib/constants';
import { useTaskChat } from '../context/TaskChatContext';
import type { Message } from '../lib/types';

interface StickerPickerModalProps {
  visible: boolean;
  targetMessage: Message | null;
  onClose: () => void;
}

export function StickerPickerModal({ visible, targetMessage, onClose }: StickerPickerModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, stickers, toggleReaction, createSticker, deleteSticker, toast } = useTaskChat();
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
        behavior="padding"
        className="flex-1 bg-black/60 justify-end"
      >
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 20),
          }}
          className="rounded-t-3xl p-4 max-h-[82%]"
        >
          <View className="flex-row items-center justify-between mb-3">
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              Stickers & Tags
            </Text>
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
                          onClose();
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
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
