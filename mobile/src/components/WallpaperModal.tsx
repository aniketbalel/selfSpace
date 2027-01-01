import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Check, Image as ImageIcon, Moon, RotateCcw, Sun, X } from 'lucide-react-native';
import { useTaskChat } from '../context/TaskChatContext';
import { compressImageUri } from '../lib/nativeBridge';
import type { WallpaperPrefs } from '../lib/types';
import { WALLPAPER_PRESETS } from '../lib/wallpapers';
import { ChatWallpaperLayer } from './ChatWallpaperLayer';
import { ThemedBottomSheet } from './ThemedSheet';

interface WallpaperModalProps {
  visible: boolean;
  onClose: () => void;
}

const DIM_STEPS = [
  { val: -0.75, label: '-75%' },
  { val: -0.5, label: '-50%' },
  { val: -0.25, label: '-25%' },
  { val: 0, label: '0%' },
  { val: 0.25, label: '+25%' },
  { val: 0.5, label: '+50%' },
  { val: 0.75, label: '+75%' },
];

export function WallpaperModal({ visible, onClose }: WallpaperModalProps) {
  const { prefs, palette, isLight, isCloud, setThemeMode, saveWallpaperPrefs, uploadWallpaper, toast } =
    useTaskChat();
  const [draft, setDraft] = useState<WallpaperPrefs>(prefs);
  const [draftTheme, setDraftTheme] = useState<'dark' | 'light'>(isLight ? 'light' : 'dark');
  const [pendingImage, setPendingImage] = useState<{ uri: string; name: string; mime: string; size: number } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setDraft(prefs);
      setDraftTheme(isLight ? 'light' : 'dark');
      setPendingImage(null);
    }
  }, [visible, prefs, isLight]);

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
      setPendingImage({
        uri: compressed.uri,
        name: compressed.name,
        mime: compressed.mime,
        size: compressed.size,
      });
      setDraft((prev) => ({
        ...prev,
        kind: 'custom',
        customUrl: compressed.uri,
      }));
      toast(`Image ready — tap ${isCloud ? 'Save & Sync' : 'Save'}`);
    } catch (err: any) {
      toast(String(err?.message || 'Could not load image'));
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      let nextPrefs = { ...draft };
      if (draftTheme !== (isLight ? 'light' : 'dark')) {
        setThemeMode(draftTheme);
      }
      if (draft.kind === 'custom' && pendingImage) {
        const uploaded = await uploadWallpaper(pendingImage);
        nextPrefs = {
          ...nextPrefs,
          kind: 'custom',
          storageKey: uploaded.storageKey,
          customUrl: uploaded.url,
        };
      }
      await saveWallpaperPrefs({ ...nextPrefs, theme: draftTheme });
      toast(isCloud ? 'Wallpaper saved & synced' : 'Wallpaper saved');
      onClose();
    } catch (err: any) {
      toast(String(err?.message || 'Could not save wallpaper'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ThemedBottomSheet
      visible={visible}
      palette={palette}
      onClose={onClose}
      title="Theme & Wallpaper"
      maxHeightClass="max-h-[92%]"
      headerRight={
        <Pressable onPress={onClose} hitSlop={8}>
          <X size={20} color={palette.textSecondary} />
        </Pressable>
      }
    >
      <ScrollView className="p-4">
        {/* Theme toggle */}
        <Text style={{ color: palette.textSecondary }} className="text-xs font-semibold mb-2">
          App Theme
        </Text>
        <View className="flex-row gap-2 mb-4">
          <Pressable
            onPress={() => setDraftTheme('dark')}
            style={{
              backgroundColor: draftTheme === 'dark' ? 'rgba(16,185,129,0.2)' : palette.bgActive,
              borderColor: draftTheme === 'dark' ? palette.accent : 'transparent',
              borderWidth: 1,
            }}
            className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
          >
            <Moon size={16} color={draftTheme === 'dark' ? palette.accent : palette.textSecondary} />
            <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
              Dark
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setDraftTheme('light')}
            style={{
              backgroundColor: draftTheme === 'light' ? 'rgba(16,185,129,0.2)' : palette.bgActive,
              borderColor: draftTheme === 'light' ? palette.accent : 'transparent',
              borderWidth: 1,
            }}
            className="flex-1 flex-row items-center justify-center gap-2 py-2.5 rounded-xl"
          >
            <Sun size={16} color={draftTheme === 'light' ? palette.accent : palette.textSecondary} />
            <Text style={{ color: palette.textPrimary }} className="text-xs font-bold">
              Light
            </Text>
          </Pressable>
        </View>

        {/* Live 2-Bubble Preview */}
        <View
          style={{
            height: 132,
            borderRadius: 16,
            overflow: 'hidden',
            borderColor: palette.borderSubtle,
            borderWidth: 1,
          }}
          className="mb-4 justify-center gap-2 p-3"
        >
          <ChatWallpaperLayer prefs={draft} isLight={draftTheme === 'light'} />
          <View
            style={{ backgroundColor: palette.bgBubble, alignSelf: 'flex-start' }}
            className="px-3 py-2 rounded-xl rounded-tl-sm max-w-[82%]"
          >
            <Text style={{ color: palette.textPrimary }} className="text-xs font-medium">
              Draft preview on your chat wallpaper
            </Text>
          </View>
          <View
            style={{ backgroundColor: palette.bgBubbleDone, alignSelf: 'flex-end' }}
            className="px-3 py-2 rounded-xl rounded-tr-sm max-w-[78%]"
          >
            <Text style={{ color: palette.fgEmerald }} className="text-xs font-semibold">
              Done tasks stay crisp &amp; readable ✓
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
              <ActivityIndicator size="small" color={palette.accentFg} />
            ) : (
              <ImageIcon size={16} color={palette.accentFg} />
            )}
            <Text style={{ color: palette.accentFg }} className="text-xs font-bold">
              {uploading ? 'Compressing…' : 'Choose from Gallery'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setPendingImage(null);
              setDraft({
                ...draft,
                kind: 'default',
                presetId: 'default',
                storageKey: null,
                customUrl: null,
                dim: 0,
              });
            }}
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
          Brightness / Dimming ({Math.round((draft.dim || 0) * 100)}%)
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
          <View className="flex-row gap-1.5">
            {DIM_STEPS.map((step) => {
              const active = Math.abs((draft.dim || 0) - step.val) < 0.06;
              return (
                <Pressable
                  key={step.val}
                  onPress={() => setDraft((prev) => ({ ...prev, dim: step.val }))}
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
        <View className="flex-row flex-wrap gap-2 pb-4">
          {WALLPAPER_PRESETS.map((p) => {
            const active = draft.kind !== 'custom' && draft.presetId === p.id;
            const swatch =
              p.mode === 'dark' ? p.darkBg : p.mode === 'light' ? p.lightBg : isLight ? p.lightBg : p.darkBg;
            const lightSwatch = p.mode === 'light' || (p.mode === 'auto' && isLight);
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  setPendingImage(null);
                  setDraft((prev) => ({
                    ...prev,
                    kind: p.id === 'default' ? 'default' : 'preset',
                    presetId: p.id,
                    storageKey: null,
                    customUrl: null,
                  }));
                }}
                style={{
                  width: '31%',
                  height: 62,
                  backgroundColor: swatch,
                  borderColor: active ? palette.accent : palette.borderSubtle,
                  borderWidth: active ? 2.5 : 1,
                  borderRadius: 12,
                  justifyContent: 'space-between',
                  padding: 6,
                }}
              >
                <View className="items-end">
                  {active ? (
                    <View
                      style={{ backgroundColor: palette.accent }}
                      className="w-4 h-4 rounded-full items-center justify-center"
                    >
                      <Check size={10} color={palette.accentFg} strokeWidth={3} />
                    </View>
                  ) : null}
                </View>
                <Text
                  style={{ color: lightSwatch ? '#111b21' : '#fff' }}
                  className="text-[10px] font-bold"
                  numberOfLines={1}
                >
                  {p.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Sticky Cancel / Save & Sync Footer */}
      <View
        style={{ borderTopColor: palette.borderSubtle, borderTopWidth: 1, backgroundColor: palette.bgModal }}
        className="flex-row gap-2 px-4 pt-3 pb-2"
      >
        <Pressable
          onPress={onClose}
          style={{ backgroundColor: palette.bgActive, borderColor: palette.borderSubtle, borderWidth: 1 }}
          className="flex-1 py-3 rounded-xl items-center justify-center"
        >
          <Text style={{ color: palette.textSecondary }} className="text-sm font-semibold">
            Cancel
          </Text>
        </Pressable>
        <Pressable
          onPress={handleSave}
          disabled={saving || uploading}
          style={{ backgroundColor: palette.accent, opacity: saving || uploading ? 0.6 : 1 }}
          className="flex-1 py-3 rounded-xl items-center justify-center flex-row gap-2"
        >
          {saving ? <ActivityIndicator size="small" color={palette.accentFg} /> : null}
          <Text style={{ color: palette.accentFg }} className="text-sm font-bold">
            {saving ? 'Saving…' : isCloud ? 'Save & Sync' : 'Save'}
          </Text>
        </Pressable>
      </View>
    </ThemedBottomSheet>
  );
}
