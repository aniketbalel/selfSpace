import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { ChatWallpaperLayer } from '../../src/components/ChatWallpaperLayer';
import { MessageCard } from '../../src/components/MessageCard';
import { StickerPickerModal } from '../../src/components/StickerPickerModal';
import { useTaskChat } from '../../src/context/TaskChatContext';
import { computeSmartViewMessages } from '../../src/lib/helpers';
import type { Message, TaskStatus } from '../../src/lib/types';

const VIEW_META: Record<string, { title: string; emoji: string; subtitle: string }> = {
  pending: { title: 'Pending Tasks', emoji: '⏳', subtitle: 'Open & due tasks across projects' },
  reminders: { title: 'Reminders', emoji: '⏰', subtitle: 'Scheduled notifications & lock alarms' },
  starred: { title: 'Starred & Priority', emoji: '⭐', subtitle: 'Important & flagged tasks' },
  voice: { title: 'Voice Notes Hub', emoji: '🎤', subtitle: 'All recorded voice tasks' },
};

export default function SmartViewScreen() {
  const { view } = useLocalSearchParams<{ view: string }>();
  const router = useRouter();
  const {
    palette,
    isLight,
    prefs,
    projects,
    allMessages,
    updateMessage,
    toggleReaction,
    moveMessage,
    deleteMessage,
    retryFailedMessage,
    toast,
  } = useTaskChat();

  const [stickerTarget, setStickerTarget] = useState<Message | null>(null);
  const viewKey = String(view || 'pending');
  const meta = VIEW_META[viewKey] || VIEW_META.pending;

  const items = useMemo(
    () => computeSmartViewMessages(viewKey, projects, allMessages),
    [viewKey, projects, allMessages]
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: palette.bgHeader }}>
      <View
        style={{
          backgroundColor: palette.bgHeader,
          borderBottomColor: palette.borderSubtle,
          borderBottomWidth: 1,
        }}
        className="px-2 py-2.5 flex-row items-center gap-2"
      >
        <Pressable onPress={() => router.back()} className="p-2" hitSlop={8}>
          <ArrowLeft size={21} color={palette.textPrimary} />
        </Pressable>
        <Text className="text-xl">{meta.emoji}</Text>
        <View className="flex-1">
          <Text style={{ color: palette.textPrimary }} className="text-[15px] font-bold">
            {meta.title} ({items.length})
          </Text>
          <Text style={{ color: palette.textSecondary }} className="text-[11px]">
            {meta.subtitle}
          </Text>
        </View>
      </View>

      <View style={{ flex: 1, position: 'relative' }}>
        <ChatWallpaperLayer prefs={prefs} isLight={isLight} />
        <FlatList
          data={items}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingVertical: 10, paddingBottom: 36 }}
          renderItem={({ item }) => (
            <MessageCard
              message={item}
              palette={palette}
              isLight={isLight}
              showProjectBadge
              projects={projects}
              onStatusChange={(mid, nextStatus: TaskStatus) =>
                updateMessage(mid, { status: nextStatus })
              }
              onUpdate={updateMessage}
              onDelete={deleteMessage}
              onOpenStickerPicker={(msg) => setStickerTarget(msg)}
              onToggleReaction={toggleReaction}
              onMoveMessage={moveMessage}
              onRetry={retryFailedMessage}
              onOpenProject={(projectId) => router.push(`/chat/${projectId}` as any)}
              onToast={toast}
            />
          )}
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-8">
              <Text className="text-4xl mb-2">{meta.emoji}</Text>
              <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                All clear here!
              </Text>
              <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                Nothing currently matches {meta.title.toLowerCase()}.
              </Text>
            </View>
          }
        />
      </View>

      <StickerPickerModal
        visible={Boolean(stickerTarget)}
        targetMessage={stickerTarget}
        onClose={() => setStickerTarget(null)}
      />
    </SafeAreaView>
  );
}
