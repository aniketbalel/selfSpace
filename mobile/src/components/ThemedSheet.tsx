import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ThemePalette } from '../lib/constants';

interface ThemedBottomSheetProps {
  visible: boolean;
  palette: ThemePalette;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxHeightClass?: string;
  children: React.ReactNode;
}

export function ThemedBottomSheet({
  visible,
  palette,
  onClose,
  title,
  subtitle,
  headerRight,
  maxHeightClass = 'max-h-[90%]',
  children,
}: ThemedBottomSheetProps) {
  const insets = useSafeAreaInsets();
  const isLight = palette.mode === 'light';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 justify-end"
      >
        <Pressable
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: isLight ? 'rgba(15, 23, 20, 0.38)' : 'rgba(0, 0, 0, 0.62)',
          }}
        />
        <View
          style={{
            backgroundColor: palette.glassElevated,
            borderColor: palette.glassBorder,
            borderTopWidth: 1,
            borderLeftWidth: 1,
            borderRightWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
            maxWidth: 560,
            alignSelf: 'center',
          }}
          className={`rounded-t-3xl ${maxHeightClass} w-full overflow-hidden`}
        >
          <View className="items-center pt-2.5 pb-1.5">
            <View
              style={{ backgroundColor: palette.borderSubtle }}
              className="w-10 h-1 rounded-full opacity-80"
            />
          </View>
          {title || headerRight ? (
            <View
              style={{ borderBottomColor: palette.borderSubtle, borderBottomWidth: 1 }}
              className="flex-row items-center justify-between gap-2 px-4 pb-3 pt-1"
            >
              <View className="flex-1 min-w-0">
                {title ? (
                  <Text
                    style={{ color: palette.textPrimary }}
                    className="text-base font-bold"
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                ) : null}
                {subtitle ? (
                  <Text
                    style={{ color: palette.textMuted }}
                    className="text-xs mt-0.5"
                    numberOfLines={1}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
              {headerRight ? <View className="shrink-0">{headerRight}</View> : null}
            </View>
          ) : null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface SheetAction {
  key?: string;
  label: string;
  subtitle?: string;
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  iconColor?: string;
  danger?: boolean;
  accent?: boolean;
  disabled?: boolean;
  onPress: () => void | Promise<unknown>;
}

interface ThemedActionSheetProps {
  visible: boolean;
  palette: ThemePalette;
  title?: string;
  subtitle?: string;
  headerIcon?: React.ReactNode;
  actions: SheetAction[];
  onClose: () => void;
  cancelLabel?: string;
}

export function ThemedActionSheet({
  visible,
  palette,
  title,
  subtitle,
  headerIcon,
  actions,
  onClose,
  cancelLabel = 'Cancel',
}: ThemedActionSheetProps) {
  const insets = useSafeAreaInsets();
  const isLight = palette.mode === 'light';
  const dangerColor = isLight ? '#DC2626' : '#FB7185';
  const dangerBg = isLight ? 'rgba(220,38,38,0.08)' : 'rgba(251,113,133,0.12)';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end">
        <Pressable
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: isLight ? 'rgba(15, 23, 20, 0.38)' : 'rgba(0, 0, 0, 0.62)',
          }}
        />
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 14),
            width: '100%',
            maxWidth: 520,
            alignSelf: 'center',
          }}
          className="rounded-t-3xl max-h-[82%] px-3 pt-2.5"
        >
          {/* Drag Handle */}
          <View className="items-center mb-2">
            <View
              style={{ backgroundColor: palette.borderSubtle }}
              className="w-10 h-1 rounded-full opacity-80"
            />
          </View>

          {title || subtitle || headerIcon ? (
            <View
              style={{
                borderBottomColor: palette.borderSubtle,
                borderBottomWidth: 1,
              }}
              className="flex-row items-center gap-3 px-2 pb-3 mb-2"
            >
              {headerIcon ? <View className="shrink-0">{headerIcon}</View> : null}
              <View className="flex-1 min-w-0">
                {title ? (
                  <Text
                    style={{ color: palette.textPrimary }}
                    className="text-[15px] font-bold"
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                ) : null}
                {subtitle ? (
                  <Text
                    style={{ color: palette.textSecondary }}
                    className="text-[12px] mt-0.5"
                    numberOfLines={2}
                  >
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}

          <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
            <View className="gap-1 pb-2">
              {actions.map((action, idx) => {
                const Icon = action.icon;
                const labelColor = action.danger
                  ? dangerColor
                  : action.accent
                    ? palette.fgEmerald
                    : palette.textPrimary;
                const iconColor = action.iconColor
                  ? action.iconColor
                  : action.danger
                    ? dangerColor
                    : action.accent
                      ? palette.fgEmerald
                      : palette.textSecondary;

                return (
                  <TouchableOpacity
                    key={action.key || `${action.label}-${idx}`}
                    activeOpacity={0.75}
                    disabled={action.disabled}
                    onPress={() => {
                      onClose();
                      action.onPress();
                    }}
                    style={{
                      backgroundColor: action.danger
                        ? isLight
                          ? 'rgba(220,38,38,0.05)'
                          : 'rgba(251,113,133,0.08)'
                        : 'transparent',
                      opacity: action.disabled ? 0.5 : 1,
                    }}
                    className="flex-row items-center gap-3.5 px-3 py-3 rounded-2xl"
                  >
                    {Icon ? (
                      <View
                        style={{
                          backgroundColor: action.danger
                            ? dangerBg
                            : action.accent
                              ? `${palette.accent}22`
                              : palette.bgHover,
                        }}
                        className="w-9 h-9 rounded-xl items-center justify-center shrink-0"
                      >
                        <Icon size={18} color={iconColor} />
                      </View>
                    ) : null}
                    <View className="flex-1 min-w-0">
                      <Text
                        style={{ color: labelColor }}
                        className="text-[14px] font-semibold"
                        numberOfLines={1}
                      >
                        {action.label}
                      </Text>
                      {action.subtitle ? (
                        <Text
                          style={{ color: palette.textMuted }}
                          className="text-[11px] mt-0.5"
                          numberOfLines={1}
                        >
                          {action.subtitle}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.78}
            onPress={onClose}
            style={{
              backgroundColor: palette.bgHover,
              borderColor: palette.borderSubtle,
              borderWidth: 1,
            }}
            className="mt-1 py-3 rounded-2xl items-center justify-center"
          >
            <Text style={{ color: palette.textSecondary }} className="text-[14px] font-semibold">
              {cancelLabel}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

export interface ConfirmState {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
}

interface ThemedConfirmModalProps {
  visible: boolean;
  palette: ThemePalette;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export function ThemedConfirmModal({
  visible,
  palette,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  onCancel,
  onConfirm,
}: ThemedConfirmModalProps) {
  const isLight = palette.mode === 'light';
  const confirmBg = danger ? (isLight ? '#DC2626' : '#E11D48') : palette.accent;
  const confirmTextColor = danger ? '#FFFFFF' : palette.accentFg;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center px-6">
        <Pressable
          onPress={busy ? undefined : onCancel}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: isLight ? 'rgba(15, 23, 20, 0.42)' : 'rgba(0, 0, 0, 0.66)',
          }}
        />
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="w-full max-w-[360px] rounded-3xl p-5"
        >
          <Text style={{ color: palette.textPrimary }} className="text-[17px] font-bold">
            {title}
          </Text>
          <Text
            style={{ color: palette.textSecondary }}
            className="text-[13px] leading-5 mt-2 mb-5"
          >
            {message}
          </Text>
          <View className="flex-row items-center gap-2.5">
            <TouchableOpacity
              activeOpacity={0.78}
              disabled={busy}
              onPress={onCancel}
              style={{
                backgroundColor: palette.bgHover,
                borderColor: palette.borderSubtle,
                borderWidth: 1,
              }}
              className="flex-1 py-3 rounded-2xl items-center justify-center"
            >
              <Text style={{ color: palette.textSecondary }} className="text-[13px] font-semibold">
                {cancelLabel}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.82}
              disabled={busy}
              onPress={onConfirm}
              style={{
                backgroundColor: confirmBg,
                opacity: busy ? 0.65 : 1,
              }}
              className="flex-1 py-3 rounded-2xl flex-row items-center justify-center gap-2"
            >
              {busy ? <ActivityIndicator size="small" color={confirmTextColor} /> : null}
              <Text style={{ color: confirmTextColor }} className="text-[13px] font-bold">
                {confirmLabel}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}
