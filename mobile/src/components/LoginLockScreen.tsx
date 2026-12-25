import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlarmClock,
  AlertCircle,
  Cloud,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  Mic,
  ShieldCheck,
} from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { TaskChatLogo } from './TaskChatLogo';

export function LoginLockScreen() {
  const {
    authRecord,
    isCloud,
    online,
    biometricEnabled,
    unlockWithBiometrics,
    unlockWithPassword,
    disconnectCloud,
    palette,
  } = useTaskChat();
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlightRef = useRef(false);
  const shakeX = useSharedValue(0);

  const shakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shakeX.value }],
  }));

  function triggerShake() {
    shakeX.value = withSequence(
      withTiming(-8, { duration: 45 }),
      withTiming(8, { duration: 45 }),
      withTiming(-6, { duration: 45 }),
      withTiming(6, { duration: 45 }),
      withTiming(0, { duration: 45 })
    );
  }

  async function handleUnlock() {
    if (inFlightRef.current || busy) return;
    if (!password.trim()) {
      setError('Enter your password to unlock.');
      triggerShake();
      return;
    }

    inFlightRef.current = true;
    Keyboard.dismiss();
    setBusy(true);
    setError('');

    // Give React Native a frame to paint the disabled button & spinner before PBKDF2 runs
    await new Promise((resolve) => setTimeout(resolve, 60));

    try {
      await unlockWithPassword(password);
      setPassword('');
    } catch (err: any) {
      setError(String(err?.message || 'Incorrect password. Please try again.'));
      triggerShake();
    } finally {
      inFlightRef.current = false;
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
              SelfSpace Locked
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-sm mt-1 text-center">
              {authRecord?.username
                ? `Welcome back, ${authRecord.username}`
                : 'Enter your password to unlock your tasks'}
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
              <Text
                style={{ color: isCloud ? palette.fgEmerald : palette.fgSky }}
                className="text-xs font-semibold"
              >
                {biometricEnabled && !authRecord?.__offlineAuthPlaceholder ? (
              <Pressable
                disabled={busy}
                onPress={async () => {
                  if (inFlightRef.current || busy) return;
                  inFlightRef.current = true;
                  setBusy(true);
                  setError('');
                  try {
                    const ok = await unlockWithBiometrics();
                    if (!ok) {
                      setError('Biometric unlock cancelled or unavailable. Use password.');
                    }
                  } finally {
                    inFlightRef.current = false;
                    setBusy(false);
                  }
                }}
                style={{
                  backgroundColor: palette.bgHover,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="mt-2.5 py-3 rounded-xl items-center justify-center flex-row gap-2"
              >
                <Fingerprint size={18} color={palette.fgEmerald} />
                <Text style={{ color: palette.fgEmerald }} className="text-sm font-semibold">
                  Unlock with Fingerprint / Face
                </Text>
              </Pressable>
            ) : null}

            {isCloud ? (online ? 'Cloud Mode' : 'Cloud (Offline Cache)') : 'Local Device Mode'}
              </Text>
            </View>
          </View>

          <Animated.View
            style={[
              {
                backgroundColor: palette.bgModal,
                borderColor: error ? 'rgba(244,63,94,0.45)' : palette.borderSubtle,
                borderWidth: 1,
              },
              shakeStyle,
            ]}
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
                opacity: busy ? 0.72 : 1,
              }}
              className="flex-row items-center rounded-xl px-3"
            >
              <Lock size={16} color={error ? '#f43f5e' : palette.textSecondary} />
              <TextInput
                value={password}
                editable={!busy}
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
              <Pressable
                onPress={() => setShowPw((s) => !s)}
                disabled={busy}
                hitSlop={10}
              >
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
              <Animated.View
                entering={FadeIn.duration(180)}
                exiting={FadeOut.duration(140)}
                style={{
                  backgroundColor: 'rgba(244,63,94,0.12)',
                  borderColor: 'rgba(244,63,94,0.32)',
                  borderWidth: 1,
                }}
                className="flex-row items-center gap-2 rounded-xl px-3 py-2 mt-3"
              >
                <AlertCircle size={15} color="#fb7185" />
                <Text className="text-xs text-rose-400 font-medium flex-1">{error}</Text>
              </Animated.View>
            ) : null}

            <Pressable
              onPress={handleUnlock}
              disabled={busy}
              accessibilityState={{ disabled: busy, busy }}
              style={({ pressed }) => ({
                backgroundColor: busy
                  ? '#047857'
                  : pressed
                    ? '#059669'
                    : '#059669',
                opacity: busy ? 0.72 : pressed ? 0.88 : 1,
              })}
              className="mt-4 py-3.5 rounded-xl items-center justify-center flex-row gap-2"
            >
              {busy ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <ShieldCheck size={18} color="#fff" />
              )}
              <Text className="text-white font-bold text-sm">
                {busy ? 'Verifying password…' : 'Unlock SelfSpace'}
              </Text>
            </Pressable>

            {biometricEnabled && !authRecord?.__offlineAuthPlaceholder ? (
              <Pressable
                disabled={busy}
                onPress={async () => {
                  if (inFlightRef.current || busy) return;
                  inFlightRef.current = true;
                  setBusy(true);
                  setError('');
                  try {
                    const ok = await unlockWithBiometrics();
                    if (!ok) {
                      setError('Biometric unlock cancelled or unavailable. Use password.');
                    }
                  } finally {
                    inFlightRef.current = false;
                    setBusy(false);
                  }
                }}
                style={{
                  backgroundColor: palette.bgHover,
                  borderColor: palette.borderSubtle,
                  borderWidth: 1,
                }}
                className="mt-2.5 py-3 rounded-xl items-center justify-center flex-row gap-2"
              >
                <Fingerprint size={18} color={palette.fgEmerald} />
                <Text style={{ color: palette.fgEmerald }} className="text-sm font-semibold">
                  Unlock with Fingerprint / Face
                </Text>
              </Pressable>
            ) : null}

            {isCloud ? (
              <Pressable
                onPress={disconnectCloud}
                disabled={busy}
                style={{ opacity: busy ? 0.5 : 1 }}
                className="mt-3 py-2 items-center"
              >
                <Text style={{ color: palette.textSecondary }} className="text-xs">
                  Disconnect Cloud & switch to Local mode
                </Text>
              </Pressable>
            ) : null}
          </Animated.View>

          <View
            style={{
              backgroundColor: palette.bgSidebar,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="rounded-2xl p-4 mt-5"
          >
            <Text
              style={{ color: palette.fgEmerald }}
              className="text-xs font-bold uppercase tracking-wider mb-2"
            >
              What is SelfSpace?
            </Text>
            <Text style={{ color: palette.textSecondary }} className="text-xs leading-5">
              Turn messy to-dos into fast, chat-style project threads. Record voice tasks, attach
              compressed photos, set real lock-screen Android alarms, and sync across devices using
              your own private Supabase database.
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
