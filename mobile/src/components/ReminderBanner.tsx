import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlarmClock, Bell, Check, Clock, ExternalLink, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { formatDurationMs } from '../lib/constants';

interface ReminderBannerProps {
  onOpenProject: (projectId: string, highlightId?: string) => void;
}

export function ReminderBanner({ onOpenProject }: ReminderBannerProps) {
  const insets = useSafeAreaInsets();
  const {
    dueReminders,
    dismissReminder,
    snoozeReminder,
    markReminderDone,
    getRemindTypeForMessage,
    palette,
  } = useTaskChat();

  if (!dueReminders.length) return null;
  const active = dueReminders[0];
  const remindType = getRemindTypeForMessage(active.id);
  const isAlarm = remindType === 'alarm';

  const summary =
    active.content ||
    (active.type === 'voice'
      ? `Voice note (${formatDurationMs(active.duration_ms)})`
      : active.attachment_name || 'Attachment task');

  return (
    <View
      style={{
        position: 'absolute',
        top: Math.max(insets.top, 8) + 6,
        left: 12,
        right: 12,
        zIndex: 60,
        backgroundColor: palette.bgModal,
        borderColor: isAlarm ? '#f59e0b' : palette.fgSky,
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
          <View
            style={{
              backgroundColor: isAlarm ? 'rgba(245,158,11,0.2)' : 'rgba(56,189,248,0.18)',
            }}
            className="w-9 h-9 rounded-full items-center justify-center shrink-0"
          >
            {isAlarm ? (
              <AlarmClock size={18} color="#f59e0b" />
            ) : (
              <Bell size={17} color={palette.fgSky} />
            )}
          </View>
          <View className="flex-1 min-w-0">
            <Text
              style={{ color: isAlarm ? palette.fgAmber : palette.fgSky }}
              className="text-[11px] font-bold uppercase tracking-wider"
            >
              {isAlarm ? 'Task Alarm' : 'Task Reminder'}
              {dueReminders.length > 1 ? ` (1 of ${dueReminders.length})` : ''}
            </Text>
            <Pressable
              onPress={() => {
                onOpenProject(active.project_id, active.id);
                dismissReminder(active.id);
              }}
            >
              <Text
                style={{ color: palette.textPrimary }}
                className="text-sm font-semibold mt-0.5"
                numberOfLines={2}
              >
                {summary}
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

      <View className="flex-row items-center gap-1.5 mt-3">
        <Pressable
          onPress={() => markReminderDone(active.id)}
          className="flex-1 flex-row items-center justify-center gap-1 py-2 rounded-xl bg-emerald-600"
        >
          <Check size={14} color="#fff" />
          <Text className="text-white text-xs font-bold">Done</Text>
        </Pressable>
        <Pressable
          onPress={() => snoozeReminder(active.id, 15)}
          style={{ backgroundColor: palette.bgActive }}
          className="px-3 flex-row items-center justify-center gap-1 py-2 rounded-xl"
        >
          <Clock size={12} color={palette.textPrimary} />
          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
            +15m
          </Text>
        </Pressable>
        <Pressable
          onPress={() => snoozeReminder(active.id, 60)}
          style={{ backgroundColor: palette.bgActive }}
          className="px-3 flex-row items-center justify-center gap-1 py-2 rounded-xl"
        >
          <Clock size={12} color={palette.textPrimary} />
          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
            +1h
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onOpenProject(active.project_id, active.id);
            dismissReminder(active.id);
          }}
          style={{ backgroundColor: palette.bgActive }}
          className="px-3 flex-row items-center justify-center gap-1 py-2 rounded-xl"
        >
          <ExternalLink size={12} color={palette.textPrimary} />
          <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
            Open
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
