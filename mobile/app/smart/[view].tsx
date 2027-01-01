import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlarmClock, ArrowLeft, Clock, Mic, Star } from 'lucide-react-native';
import { ChatWallpaperLayer } from '../../src/components/ChatWallpaperLayer';
import { MessageCard } from '../../src/components/MessageCard';
import { StickerPickerModal } from '../../src/components/StickerPickerModal';
import { useTaskChat } from '../../src/context/TaskChatContext';
import { computeSmartViewMessages } from '../../src/lib/helpers';
import type { Message, TaskStatus } from '../../src/lib/types';

const VIEW_META: Record<
  string,
  {
    title: string;
    subtitle: string;
    color: string;
    bgTint: string;
    Icon: React.ComponentType<{ size?: number; color?: string }>;
  }
> = {
  pending: {
    title: 'Pending Tasks',
    subtitle: 'Open & due tasks across projects',
    color: '#F59E0B',
    bgTint: 'rgba(245,158,11,0.16)',
    Icon: Clock,
  },
  reminders: {
    title: 'Reminders',
    subtitle: 'Scheduled notifications & lock alarms',
    color: '#10B981',
    bgTint: 'rgba(16,185,129,0.16)',
    Icon: AlarmClock,
  },
  starred: {
    title: 'Starred & Priority',
    subtitle: 'Important & flagged tasks',
    color: '#EAB308',
    bgTint: 'rgba(234,179,8,0.16)',
    Icon: Star,
  },
  voice: {
    title: 'Voice Notes Hub',
    subtitle: 'All recorded voice tasks',
    color: '#38BDF8',
    bgTint: 'rgba(56,189,248,0.16)',
    Icon: Mic,
  },
};

export default function SmartViewScreen() {
  const { view } = useLocalSearchParams<{ view: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
  const MetaIcon = meta.Icon;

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
        className="px-2 py-2.5 flex-row items-center gap-2.5"
      >
        <Pressable onPress={() => router.back()} className="p-2" hitSlop={8}>
          <ArrowLeft size={21} color={palette.textPrimary} />
        </Pressable>
        <View
          style={{ backgroundColor: meta.bgTint }}
          className="w-9 h-9 rounded-full items-center justify-center shrink-0"
        >
          <MetaIcon size={18} color={meta.color} />
        </View>
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-2">
            <Text style={{ color: palette.textPrimary }} className="text-[15px] font-bold" numberOfLines={1}>
              {meta.title}
            </Text>
            <View style={{ backgroundColor: meta.bgTint }} className="px-2 py-0.5 rounded-full">
              <Text style={{ color: meta.color, fontVariant: ['tabular-nums'] }} className="text-[11px] font-bold">
                {items.length}
              </Text>
            </View>
          </View>
          <Text style={{ color: palette.textSecondary }} className="text-[11px]" numberOfLines={1}>
            {meta.subtitle}
          </Text>
        </View>
      </View>

      <View style={{ flex: 1, position: 'relative' }}>
        <ChatWallpaperLayer prefs={prefs} isLight={isLight} />
        <FlatList
          data={items}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingVertical: 10, paddingBottom: Math.max(insets.bottom, 12) + 24 }}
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
              onReply={(msg) =>
                router.push({
                  pathname: '/chat/[id]',
                  params: { id: msg.project_id, highlightId: msg.id },
                } as any)
              }
              onOpenStickerPicker={(msg) => setStickerTarget(msg)}
              onToggleReaction={toggleReaction}
              onMoveMessage={moveMessage}
              onRetry={retryFailedMessage}
              onOpenProject={(projectId) =>
                router.push({
                  pathname: '/chat/[id]',
                  params: { id: projectId, highlightId: item.id },
                } as any)
              }
              onToast={toast}
            />
          )}
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-6">
              <View
                style={{
                  backgroundColor: palette.bgModal,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="w-full max-w-[300px] rounded-2xl p-6 items-center"
              >
                <View
                  style={{ backgroundColor: meta.bgTint }}
                  className="w-12 h-12 rounded-2xl items-center justify-center mb-3"
                >
                  <MetaIcon size={24} color={meta.color} />
                </View>
                <Text style={{ color: palette.textPrimary }} className="text-sm font-bold">
                  All clear here!
                </Text>
                <Text style={{ color: palette.textSecondary }} className="text-xs text-center mt-1">
                  Nothing currently matches {meta.title.toLowerCase()}.
                </Text>
              </View>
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
