import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlarmClock, Cloud, Eye, EyeOff, Lock, Mic, ShieldCheck } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { TaskChatLogo } from './TaskChatLogo';

export function LoginLockScreen() {
  const { authRecord, isCloud, online, unlockWithPassword, disconnectCloud, palette } = useTaskChat();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleUnlock() {
    if (!password.trim()) {
      setError('Enter your password');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await unlockWithPassword(password);
      setPassword('');
    } catch (err: any) {
      setError(String(err?.message || 'Incorrect password'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bgApp }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="items-center mb-6">
            <TaskChatLogo size={72} />
            <Text style={{ color: palette.textPrimary }} className="text-2xl font-bold mt-4">
              TaskChat Locked
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-sm mt-1 text-center">
              {authRecord?.username ? `Welcome back, ${authRecord.username}` : 'Enter your password to unlock your tasks'}
            </Text>
            <View
              style={{
                backgroundColor: isCloud ? 'rgba(16,185,129,0.14)' : 'rgba(14,165,233,0.14)',
                borderColor: isCloud ? 'rgba(16,185,129,0.35)' : 'rgba(14,165,233,0.35)',
                borderWidth: 1,
              }}
              className="flex-row items-center gap-1.5 px-3 py-1 rounded-full mt-3"
            >
              <Cloud size={12} color={isCloud ? '#10b981' : '#0ea5e9'} />
              <Text style={{ color: isCloud ? palette.fgEmerald : palette.fgSky }} className="text-xs font-semibold">
                {isCloud ? (online ? 'Cloud Mode' : 'Cloud (Offline Cache)') : 'Local Device Mode'}
              </Text>
            </View>
          </View>

          <View
            style={{
              backgroundColor: palette.bgModal,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-2xl p-4"
          >
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Database Password
            </Text>
            <View
              style={{
                backgroundColor: palette.bgInputField,
                borderColor: error ? '#f43f5e' : palette.borderSubtle,
                borderWidth: 1,
              }}
              className="flex-row items-center rounded-xl px-3"
            >
              <Lock size={16} color={palette.textSecondary} />
              <TextInput
                value={password}
                onChangeText={(v) => {
                  setPassword(v);
                  if (error) setError('');
                }}
                placeholder="Enter password"
                placeholderTextColor={palette.textMuted}
                secureTextEntry={!showPw}
                returnKeyType="done"
                onSubmitEditing={handleUnlock}
                style={{ color: palette.textPrimary, flex: 1, paddingVertical: 12, marginLeft: 8 }}
              />
              <Pressable onPress={() => setShowPw((s) => !s)} hitSlop={10}>
                {showPw ? (
                  <EyeOff size={18} color={palette.textSecondary} />
                ) : (
                  <Eye size={18} color={palette.textSecondary} />
                )}
              </Pressable>
            </View>

            {authRecord?.hint ? (
              <Text style={{ color: palette.textMuted }} className="text-xs mt-2">
                Hint: {authRecord.hint}
              </Text>
            ) : null}

            {error ? (
              <Text className="text-xs text-rose-400 mt-2 font-medium">{error}</Text>
            ) : null}

            <Pressable
              onPress={handleUnlock}
              disabled={busy}
              className="mt-4 py-3.5 rounded-xl bg-emerald-600 items-center justify-center flex-row gap-2"
            >
              {busy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <ShieldCheck size={18} color="#fff" />
              )}
              <Text className="text-white font-bold text-sm">{busy ? 'Unlocking…' : 'Unlock TaskChat'}</Text>
            </Pressable>

            {isCloud ? (
              <Pressable onPress={disconnectCloud} className="mt-3 py-2 items-center">
                <Text style={{ color: palette.textSecondary }} className="text-xs">
                  Disconnect Cloud & switch to Local mode
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View
            style={{
              backgroundColor: palette.bgSidebar,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-2xl p-4 mt-5"
          >
            <Text style={{ color: palette.fgEmerald }} className="text-xs font-bold uppercase tracking-wider mb-2">
              What is TaskChat?
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-xs leading-5">
              Turn messy to-dos into fast, chat-style project threads. Record voice tasks, attach compressed photos, set real lock-screen Android alarms, and sync across devices using your own private Supabase database.
            </Text>
            <View className="flex-row gap-3 mt-3">
              <View className="flex-1 flex-row items-center gap-1.5">
                <Mic size={14} color="#10b981" />
                <Text style={{ color: palette.textPrimary }} className="text-[11px] font-medium">
                  Voice Tasks
                </Text>
              </View>
              <View className="flex-1 flex-row items-center gap-1.5">
                <AlarmClock size={14} color="#f59e0b" />
                <Text style={{ color: palette.textPrimary }} className="text-[11px] font-medium">
                  Lock Alarms
                </Text>
              </View>
              <View className="flex-1 flex-row items-center gap-1.5">
                <ShieldCheck size={14} color="#0ea5e9" />
                <Text style={{ color: palette.textPrimary }} className="text-[11px] font-medium">
                  Your Data
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
