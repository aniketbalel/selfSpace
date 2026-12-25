import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Image as ImageIcon, Moon, RotateCcw, Sun, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { compressImageUri } from '../lib/nativeBridge';
import { WALLPAPER_PRESETS } from '../lib/wallpapers';
import { ChatWallpaperLayer } from './ChatWallpaperLayer';

interface WallpaperModalProps {
  visible: boolean;
  onClose: () => void;
}

const DIM_STEPS = [
  { val: -0.7, label: '70% Dark' },
  { val: -0.5, label: '50% Dark' },
  { val: -0.25, label: '25% Dark' },
  { val: 0, label: 'Normal' },
  { val: 0.25, label: '+25% Light' },
  { val: 0.5, label: '+50% Light' },
];

export function WallpaperModal({ visible, onClose }: WallpaperModalProps) {
  const insets = useSafeAreaInsets();
  const { prefs, palette, isLight, setThemeMode, saveWallpaperPrefs, uploadWallpaper, toast } =
    useTaskChat();
  const [uploading, setUploading] = useState(false);

  async function handlePickGallery() {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        toast('Gallery permission required');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (res.canceled || !res.assets?.length) return;
      setUploading(true);
      const asset = res.assets[0];
      const compressed = await compressImageUri(asset.uri, asset.fileName || 'wallpaper.jpg', 1280, 0.78);
      const uploaded = await uploadWallpaper({
        uri: compressed.uri,
        name: compressed.name,
        mime: compressed.mime,
        size: compressed.size,
      });
      await saveWallpaperPrefs({
        kind: 'custom',
        storageKey: uploaded.storageKey,
        customUrl: uploaded.url,
      });
      toast('Wallpaper updated');
    } catch (err: any) {
      toast(String(err?.message || 'Wallpaper upload failed'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 bg-black/60 justify-end">
        <View
          style={{
            backgroundColor: palette.bgModal,
            borderColor: palette.borderSubtle,
            borderTopWidth: 1,
            paddingBottom: Math.max(insets.bottom, 16),
          }}
          className="rounded-t-3xl max-h-[90%]"
        >
          <View className="flex-row items-center justify-between px-4 py-3.5 border-b border-slate-500/20">
            <Text style={{ color: palette.textPrimary }} className="text-base font-bold">
              Theme & Wallpaper
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <X size={20} color={palette.textSecondary} />
            </Pressable>
          </View>

          <ScrollView className="p-4">
            {/* Theme toggle */}
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              App Theme
            </Text>
            <View className="flex-row gap-2 mb-4">
              <Pressable
                onPress={() => setThemeMode('dark')}
                style={{
                  backgroundColor: !isLight ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                  borderColor: !isLight ? palette.accent : 'transparent',
                  borderWidth: 1,
                }}
                className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
              >
                <Moon size={16} color={!isLight ? palette.accent : palette.textSecondary} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  Dark
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setThemeMode('light')}
                style={{
                  backgroundColor: isLight ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                  borderColor: isLight ? palette.accent : 'transparent',
                  borderWidth: 1,
                }}
                className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
              >
                <Sun size={16} color={isLight ? palette.accent : palette.textSecondary} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
                  Light
                </Text>
              </Pressable>
            </View>

            {/* Live Preview */}
            <View
              style={{ height: 120, borderRadius: 16, overflow: 'hidden', borderColor: palette.borderSubtle, borderWidth: 1 }}
              className="mb-4 justify-center p-3"
            >
              <ChatWallpaperLayer prefs={prefs} isLight={isLight} />
              <View
                style={{ backgroundColor: palette.bgBubble, alignSelf: 'flex-start' }}
                className="px-3 py-2 rounded-xl max-w-[80%]"
              >
                <Text style={{ color: palette.textPrimary }} className="text-xs font-medium">
                  Preview chat bubble on your wallpaper
                </Text>
              </View>
            </View>

            {/* Custom Gallery & Reset */}
            <View className="flex-row gap-2 mb-4">
              <Pressable
                onPress={handlePickGallery}
                disabled={uploading}
                style={{ backgroundColor: palette.accent }}
                className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
              >
                {uploading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <ImageIcon size={16} color="#fff" />
                )}
                <Text className="text-white text-xs font-bold">
                  {uploading ? 'Compressing…' : 'Choose from Gallery'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  saveWallpaperPrefs({
                    kind: 'default',
                    presetId: 'default',
                    storageKey: null,
                    customUrl: null,
                    dim: 0,
                  })
                }
                style={{ backgroundColor: palette.bgActive }}
                className="px-3.5 py-2.5 rounded-xl flex-row items-center gap-1"
              >
                <RotateCcw size={14} color={palette.textSecondary} />
                <Text style={{ color: palette.textPrimary }} className="text-xs font-semibold">
                  Reset
                </Text>
              </Pressable>
            </View>

            {/* Dimming / Lighting */}
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Brightness / Dimming
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
              <View className="flex-row gap-1.5">
                {DIM_STEPS.map((step) => {
                  const active = Math.abs((prefs.dim || 0) - step.val) < 0.08;
                  return (
                    <Pressable
                      key={step.val}
                      onPress={() => saveWallpaperPrefs({ dim: step.val })}
                      style={{
                        backgroundColor: active ? 'rgba(16,185,129,0.2)' : palette.bgActive,
                        borderColor: active ? palette.accent : 'transparent',
                        borderWidth: 1,
                      }}
                      className="px-3 py-1.5 rounded-full"
                    >
                      <Text style={{ color: palette.textPrimary }} className="text-[11px] font-semibold">
                        {step.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            {/* Presets */}
            <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
              Preset Wallpapers
            </Text>
            <View className="flex-row flex-wrap gap-2 pb-8">
              {WALLPAPER_PRESETS.map((p) => {
                const active = prefs.kind !== 'custom' && prefs.presetId === p.id;
                const swatch =
                  p.mode === 'dark' ? p.darkBg : p.mode === 'light' ? p.lightBg : isLight ? p.lightBg : p.darkBg;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() =>
                      saveWallpaperPrefs({
                        kind: p.id === 'default' ? 'default' : 'preset',
                        presetId: p.id,
                        storageKey: null,
                        customUrl: null,
                      })
                    }
                    style={{
                      width: '31%',
                      height: 62,
                      backgroundColor: swatch,
                      borderColor: active ? palette.accent : palette.borderSubtle,
                      borderWidth: active ? 2.5 : 1,
                      borderRadius: 12,
                      justifyContent: 'flex-end',
                      padding: 6,
                    }}
                  >
                    <Text
                      style={{ color: swatch.startsWith('#e') || swatch.startsWith('#d') || swatch.startsWith('#c') ? '#111b21' : '#fff' }}
                      className="text-[10px] font-bold"
                    >
                      {p.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
