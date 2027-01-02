import React, { useMemo, useState } from 'react';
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
import { Search, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { STATUS_MAP, formatDurationMs, formatTime } from '../lib/constants';
import { computeSmartViewMessages } from '../lib/helpers';

interface GlobalSearchModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenProject: (projectId: string, highlightId?: string) => void;
}

export function GlobalSearchModal({ visible, onClose, onOpenProject }: GlobalSearchModalProps) {
  const insets = useSafeAreaInsets();
  const { palette, isLight, projects, allMessages, folderProjectIds } = useTaskChat();
  const [query, setQuery] = useState('');

  const folderSet = useMemo(
    () => new Set(Array.isArray(folderProjectIds) ? folderProjectIds : []),
    [folderProjectIds]
  );

  // Scoped strictly to Notes (never returns Saves folders or Spend items!)
  const noteProjects = useMemo(
    () => projects.filter((p) => !folderSet.has(p.id)),
    [projects, folderSet]
  );

  const matchingProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return noteProjects.filter((p) => !p.is_archived).slice(0, 8);
    return noteProjects.filter(
      (p) =>
        !p.is_archived &&
        (p.name.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q))
    );
  }, [noteProjects, query]);

  const matchingMessages = useMemo(() => {
    if (!query.trim()) return [];
    const noteMsgs = allMessages.filter((m) => !folderSet.has(m.project_id));
    return computeSmartViewMessages('search', noteProjects, noteMsgs, query.trim()).slice(0, 30);
  }, [noteProjects, allMessages, folderSet, query]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, backgroundColor: palette.bgApp }}
      >
        <View
          style={{
            backgroundColor: palette.bgHeader,
            borderBottomColor: palette.borderSubtle,
            borderBottomWidth: 1,
            paddingTop: Math.max(insets.top, 12) + 6,
          }}
          className="px-3 pb-3 flex-row items-center gap-2"
        >
          <View
            style={{ backgroundColor: palette.bgInputField }}
            className="flex-1 flex-row items-center px-3 rounded-xl"
          >
            <Search size={16} color={palette.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search projects & tasks…"
              placeholderTextColor={palette.textMuted}
              autoFocus
              style={{ color: palette.textPrimary, flex: 1, paddingVertical: 10, marginLeft: 8 }}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8}>
                <X size={16} color={palette.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable onPress={onClose} className="px-2 py-2">
            <Text style={{ color: palette.accent }} className="text-sm font-bold">
              Close
            </Text>
          </Pressable>
        </View>

        <ScrollView className="flex-1 p-3" keyboardShouldPersistTaps="handled">
          {matchingProjects.length > 0 ? (
            <View className="mb-4">
              <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2 px-1">
                Projects
              </Text>
              {matchingProjects.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    onClose();
                    onOpenProject(p.id);
                  }}
                  style={{
                    backgroundColor: palette.bgSidebar,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="flex-row items-center gap-3 p-3 rounded-xl mb-2"
                >
                  <View
                    style={{ backgroundColor: `${p.color}25` }}
                    className="w-10 h-10 rounded-full items-center justify-center"
                  >
                    <Text className="text-lg">{p.icon || '📁'}</Text>
                  </View>
                  <View className="flex-1">
                    <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                      {p.name}
                    </Text>
                    <Text style={{ color: palette.textSecondary }} className="text-xs" numberOfLines={1}>
                      {p.pending_count || 0} pending · {p.done_count || 0} done
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : null}

          {query.trim() ? (
            <View>
              <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2 px-1">
                Tasks ({matchingMessages.length})
              </Text>
              {matchingMessages.length === 0 ? (
                <Text style={{ color: palette.textMuted }} className="text-xs px-1 py-4 text-center">
                  No matching tasks found.
                </Text>
              ) : (
                matchingMessages.map((m) => {
                  const st = STATUS_MAP[m.status] || STATUS_MAP.pending;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => {
                        onClose();
                        onOpenProject(m.project_id, m.id);
                      }}
                      style={{
                        backgroundColor: palette.bgSidebar,
                        borderColor: palette.borderSubtle,
                        borderWidth: 1,
                      }}
                      className="p-3 rounded-xl mb-2"
                    >
                      <View className="flex-row items-center justify-between mb-1">
                        <Text style={{ color: palette.accent }} className="text-[11px] font-bold">
                          {m.project_icon || '📁'} {m.project_name}
                        </Text>
                        <Text style={{ color: palette.textMuted }} className="text-[10px]">
                          {formatTime(m.created_at)}
                        </Text>
                      </View>
                      <Text style={{ color: palette.textPrimary }} className="text-sm" numberOfLines={2}>
                        {m.type === 'voice'
                          ? `🎤 Voice (${formatDurationMs(m.duration_ms)})${m.content ? ` — ${m.content}` : ''}`
                          : m.content || m.attachment_name || 'Attachment'}
                      </Text>
                      <Text
                        style={{ color: isLight ? st.lightText : st.darkText }}
                        className="text-[10px] font-semibold mt-1"
                      >
                        {st.emoji} {st.shortLabel}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
