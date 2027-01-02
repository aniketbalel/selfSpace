import React, { useEffect, useMemo, useState } from 'react';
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
import { AlarmClock, Bell, Smartphone, Trash2, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { formatRemindBadge, reminderPresetIso } from '../lib/constants';
import type { RemindType } from '../lib/types';

interface ReminderModalProps {
  visible: boolean;
  initialRemindAt?: string | null;
  initialRemindType?: RemindType;
  title?: string;
  onSave: (remindAt: string | null, remindType: RemindType) => void;
  onClose: () => void;
}

function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toTimeStr(d: Date): string {
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

function parseDateTime(dateStr: string, timeStr: string): Date | null {
  const dm = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!dm || !tm) return null;
  const year = Number(dm[1]);
  const month = Number(dm[2]);
  const day = Number(dm[3]);
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null;
  }
  const d = new Date(year, month - 1, day, hour, minute, 0, 0);
  if (
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function ReminderModal({
  visible,
  initialRemindAt = null,
  initialRemindType = 'alarm',
  title = 'Set Reminder',
  onSave,
  onClose,
}: ReminderModalProps) {
  const insets = useSafeAreaInsets();
  const { palette } = useTaskChat();

  const [dateStr, setDateStr] = useState('');
  const [timeStr, setTimeStr] = useState('');
  const [remindType, setRemindType] = useState<RemindType>(initialRemindType);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!visible) return;
    setError('');
    setRemindType(initialRemindType || 'alarm');
    const base =
      initialRemindAt && !Number.isNaN(new Date(initialRemindAt).getTime())
        ? new Date(initialRemindAt)
        : new Date(Date.now() + 30 * 60 * 1000);
    setDateStr(toDateStr(base));
    setTimeStr(toTimeStr(base));
  }, [visible, initialRemindAt, initialRemindType]);

  const parsedPreview = useMemo(() => parseDateTime(dateStr, timeStr), [dateStr, timeStr]);

  function applyPreset(presetId: string) {
    const iso = reminderPresetIso(presetId);
    if (!iso) return;
    const d = new Date(iso);
    setDateStr(toDateStr(d));
    setTimeStr(toTimeStr(d));
    setError('');
  }

  function shiftDays(offset: number) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    setDateStr(toDateStr(d));
    setError('');
  }

  function nudgeMinutes(delta: number) {
    const base = parsedPreview || new Date();
    const next = new Date(base.getTime() + delta * 60 * 1000);
    setDateStr(toDateStr(next));
    setTimeStr(toTimeStr(next));
    setError('');
  }

  function handleApply() {
    const d = parseDateTime(dateStr, timeStr);
    if (!d) {
      setError('Enter a valid date (YYYY-MM-DD) and 24-hour time (HH:MM).');
      return;
    }
    if (d.getTime() <= Date.now() + 10_000) {
      setError('Choose a future date and time.');
      return;
    }
    onSave(d.toISOString(), remindType);
    onClose();
  }

  function handleClear() {
    onSave(null, remindType);
    onClose();
  }

  function applyTimePreset(hour: number, minute: number, dayOffset = 0) {
    const base = parsedPreview ? new Date(parsedPreview) : new Date();
    if (dayOffset !== 0) {
      const d = new Date();
      d.setDate(d.getDate() + dayOffset);
      base.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
    }
    base.setHours(hour, minute, 0, 0);
    setDateStr(toDateStr(base));
    setTimeStr(toTimeStr(base));
    setError('');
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
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[88%]"
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ backgroundColor: palette.borderSubtle }} className="w-10 h-1 rounded-full opacity-80" />
          </View>
          <View
            style={{ borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
            className="flex-row items-center justify-between px-4 pb-3 pt-1"
          >
            <View className="flex-row items-center gap-2">
              <AlarmClock size={18} color="#f59e0b" />
              <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
                {title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView className="p-4" keyboardShouldPersistTaps="handled">
            <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2">
              Quick Presets
            </Text>
            <View className="flex-row flex-wrap gap-1.5 mb-4">
              {[
                { id: '15m', label: 'In 15m' },
                { id: '1h', label: 'In 1h' },
                { id: 'today_18', label: 'Today 6 PM', custom: () => applyTimePreset(18, 0, 0) },
                { id: 'tomorrow_9', label: 'Tomorrow 9 AM' },
              ].map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => (p.custom ? p.custom() : applyPreset(p.id))}
                  style={{ backgroundColor: palette.bgActive }}
                  className="px-3 py-1.5 rounded-lg"
                >
                  <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                    {p.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2">
              Custom Date & Time
            </Text>
            <View className="flex-row gap-1.5 mb-2.5">
              {[
                { label: 'Today', days: 0 },
                { label: 'Tomorrow', days: 1 },
                { label: '+2 Days', days: 2 },
                { label: '+1 Week', days: 7 },
              ].map((btn) => (
                <Pressable
                  key={btn.label}
                  onPress={() => shiftDays(btn.days)}
                  style={{ backgroundColor: palette.bgHeader, borderColor: palette.borderSubtle, borderWidth: 1 }}
                  className="flex-1 py-1.5 rounded-lg items-center"
                >
                  <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">
                    {btn.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View className="flex-row gap-2 mb-2.5">
              <View className="flex-1">
                <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold mb-1">
                  Date (YYYY-MM-DD)
                </Text>
                <TextInput
                  value={dateStr}
                  onChangeText={(v) => {
                    setDateStr(v);
                    if (error) setError('');
                  }}
                  placeholder="2026-12-26"
                  placeholderTextColor={palette.textMuted}
                  keyboardType="numbers-and-punctuation"
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold"
                />
              </View>
              <View className="w-28">
                <Text style={{ color: palette.textMuted }} className="text-[10px] font-semibold mb-1">
                  Time (24h HH:MM)
                </Text>
                <TextInput
                  value={timeStr}
                  onChangeText={(v) => {
                    setTimeStr(v);
                    if (error) setError('');
                  }}
                  placeholder="09:30"
                  placeholderTextColor={palette.textMuted}
                  keyboardType="numbers-and-punctuation"
                  style={{
                    backgroundColor: palette.bgInputField,
                    color: palette.textPrimary,
                    borderColor: palette.borderSubtle,
                    borderWidth: 1,
                  }}
                  className="rounded-xl px-3 py-2.5 text-sm font-semibold"
                />
              </View>
            </View>

            <View className="flex-row gap-1.5 mb-3">
              {[
                { label: '+1h', onPress: () => nudgeMinutes(60) },
                { label: '9 AM', onPress: () => applyTimePreset(9, 0) },
                { label: '6 PM', onPress: () => applyTimePreset(18, 0) },
                { label: '9 PM', onPress: () => applyTimePreset(21, 0) },
              ].map((n) => (
                <Pressable
                  key={n.label}
                  onPress={n.onPress}
                  style={{ backgroundColor: palette.bgActive }}
                  className="flex-1 py-1.5 rounded-lg items-center"
                >
                  <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">
                    {n.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {parsedPreview ? (
              <View
                style={{ backgroundColor: 'rgba(245,158,11,0.12)', borderColor: 'rgba(245,158,11,0.35)', borderWidth: 1 }}
                className="px-3 py-2 rounded-xl mb-3 flex-row items-center gap-2"
              >
                <AlarmClock size={14} color="#f59e0b" />
                <Text style={{ color: palette.fgAmber }} className="text-xs font-semibold">
                  Scheduled: {formatRemindBadge(parsedPreview.toISOString())}
                </Text>
              </View>
            ) : null}

            {error ? <Text style={{ color: palette.fgRose }} className="text-xs font-medium mb-3">{error}</Text> : null}

            <Text style={{ color: palette.textSecondary }} className="text-[11px] font-bold uppercase mb-2">
              Alert Mode
            </Text>
            <View className="flex-row gap-2 mb-5">
              {(
                [
                  { id: 'in_app', label: 'In-App', Icon: Smartphone },
                  { id: 'notification', label: 'Notify', Icon: Bell },
                  { id: 'alarm', label: 'Alarm', Icon: AlarmClock },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = remindType === id;
                return (
                  <Pressable
                    key={id}
                    onPress={() => setRemindType(id)}
                    style={{
                      backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                      borderColor: active ? palette.accent : 'transparent',
                      borderWidth: 1,
                    }}
                    className="flex-1 flex-row items-center justify-center gap-1.5 py-2.5 rounded-xl"
                  >
                    <Icon size={14} color={active ? palette.accent : palette.textSecondary} />
                    <Text
                      style={{ color: active ? palette.accent : palette.textPrimary }}
                      className="text-xs font-bold"
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row gap-2">
              {initialRemindAt ? (
                <Pressable
                  onPress={handleClear}
                  className="px-4 py-3 rounded-xl bg-rose-500/20 flex-row items-center justify-center gap-1.5"
                >
                  <Trash2 size={15} color="#fb7185" />
                  <Text className="text-rose-400 text-xs font-bold">Clear</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={handleApply}
                style={{ backgroundColor: palette.accent }}
                className="flex-1 py-3 rounded-xl items-center justify-center"
              >
                <Text style={{ color: palette.accentFg }} className="text-sm font-bold">Apply Reminder</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
