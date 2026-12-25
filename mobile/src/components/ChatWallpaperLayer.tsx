import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import type { WallpaperPrefs } from '../lib/types';
import { WALLPAPER_PRESETS } from '../lib/wallpapers';

interface ChatWallpaperLayerProps {
  prefs: WallpaperPrefs;
  isLight: boolean;
}

export function ChatWallpaperLayer({ prefs, isLight }: ChatWallpaperLayerProps) {
  const preset = WALLPAPER_PRESETS.find((p) => p.id === prefs.presetId) || WALLPAPER_PRESETS[0];
  const baseBg =
    preset.mode === 'dark'
      ? preset.darkBg
      : preset.mode === 'light'
        ? preset.lightBg
        : isLight
          ? preset.lightBg
          : preset.darkBg;

  const isCustom = prefs.kind === 'custom' && Boolean(prefs.customUrl);
  const dim = Number(prefs.dim || 0);
  // Match Web wallpapers.js convention: negative dim darkens, positive dim lightens
  const scrimColor =
    dim < 0
      ? `rgba(0,0,0,${Math.min(0.8, Math.abs(dim))})`
      : `rgba(255,255,255,${Math.min(0.8, dim)})`;
  const doodleStroke =
    preset.mode === 'light' || (preset.mode === 'auto' && isLight)
      ? 'rgba(17, 27, 33, 0.055)'
      : 'rgba(255, 255, 255, 0.045)';

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: baseBg }]}>
      {isCustom ? (
        <Image
          source={{ uri: prefs.customUrl! }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : preset.showDoodle ? (
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          {[0, 1, 2, 3, 4, 5, 6].map((row) =>
            [0, 1, 2, 3].map((col) => {
              const x = col * 110 + (row % 2 === 1 ? 45 : 15);
              const y = row * 120 + 25;
              const variant = (row * 3 + col) % 4;
              if (variant === 0) {
                return (
                  <Rect
                    key={`${row}-${col}`}
                    x={x}
                    y={y}
                    width={30}
                    height={22}
                    rx={6}
                    stroke={doodleStroke}
                    strokeWidth={1.6}
                    fill="none"
                  />
                );
              }
              if (variant === 1) {
                return (
                  <Circle
                    key={`${row}-${col}`}
                    cx={x + 16}
                    cy={y + 12}
                    r={11}
                    stroke={doodleStroke}
                    strokeWidth={1.6}
                    fill="none"
                  />
                );
              }
              if (variant === 2) {
                return (
                  <Path
                    key={`${row}-${col}`}
                    d={`M${x} ${y + 10} L${x + 8} ${y + 18} L${x + 24} ${y + 2}`}
                    stroke={doodleStroke}
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                );
              }
              return (
                <Path
                  key={`${row}-${col}`}
                  d={`M${x + 4} ${y + 4} L${x + 24} ${y + 4} M${x + 4} ${y + 11} L${x + 20} ${y + 11} M${x + 4} ${y + 18} L${x + 15} ${y + 18}`}
                  stroke={doodleStroke}
                  strokeWidth={1.6}
                  strokeLinecap="round"
                />
              );
            })
          )}
        </Svg>
      ) : null}
      {dim !== 0 ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: scrimColor }]} />
      ) : null}
    </View>
  );
}
