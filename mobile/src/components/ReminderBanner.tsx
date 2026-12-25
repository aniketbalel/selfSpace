import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlarmClock, Check, Clock, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';

interface ReminderBannerProps {
  onOpenProject: (projectId: string) => void;
}

export function ReminderBanner({ onOpenProject }: ReminderBannerProps) {
  const insets = useSafeAreaInsets();
  const { dueReminders, dismissReminder, snoozeReminder, markReminderDone, palette } = useTaskChat();

  if (!dueReminders.length) return null;
  const active = dueReminders[0];

  return (
    <View
      style={{
        position: 'absolute',
        top: Math.max(insets.top, 8) + 6,
        left: 12,
        right: 12,
        zIndex: 60,
        backgroundColor: palette.bgModal,
        borderColor: '#f59e0b',
        borderWidth: 1,
        borderRadius: 16,
        padding: 12,
        shadowColor: '#000',
        shadowOpacity: 0.35,
        shadowRadius: 12,
        elevation: 10,
      }}
    >
      <View className="flex-row items-start justify-between gap-2">
        <View className="flex-row items-center gap-2.5 flex-1">
          <View className="w-9 h-9 rounded-full bg-amber-500/20 items-center justify-center">
            <AlarmClock size={18} color="#f59e0b" />
          </View>
          <View className="flex-1">
            <Text style={{ color: palette.fgAmber }} className="text-[11px] font-bold uppercase tracking-wider">
              {dueReminders.length > 1
                ? `Reminder (1 of ${dueReminders.length})`
                : 'Task Reminder'}
            </Text>
            <Pressable
              onPress={() => {
                onOpenProject(active.project_id);
                dismissReminder(active.id);
              }}
            >
              <Text style={{ color: palette.textPrimary }} className="text-sm font-semibold mt-0.5" numberOfLines={2}>
                {active.content || (active.type === 'voice' ? 'Voice note task' : 'Attachment task')}
              </Text>
            </Pressable>
            {active.project_name ? (
              <Text style={{ color: palette.textSecondary }} className="text-[11px] mt-0.5">
                {active.project_icon || '📁'} {active.project_name}
              </Text>
            ) : null}
          </View>
        </View>
        <Pressable
          onPress={() => dismissReminder(active.id)}
          className="p-1.5 rounded-full"
          hitSlop={8}
        >
          <X size={16} color={palette.textSecondary} />
        </Pressable>
      </View>

      <View className="flex-row items-center gap-2 mt-3">
        <Pressable
          onPress={() => markReminderDone(active.id)}
          className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600"
        >
          <Check size={14} color="#fff" />
          <Text className="text-white text-xs font-bold">Done</Text>
        </Pressable>
        <Pressable
          onPress={() => snoozeReminder(active.id, 15)}
          style={{ backgroundColor: palette.bgActive }}
          className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
        >
          <Clock size={14} color={palette.textPrimary} />
          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
            15m
          </Text>
        </Pressable>
        <Pressable
          onPress={() => snoozeReminder(active.id, 60)}
          style={{ backgroundColor: palette.bgActive }}
          className="flex-1 flex-row items-center justify-center gap-1.5 py-2 rounded-xl"
        >
          <Clock size={14} color={palette.textPrimary} />
          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
            1h
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
