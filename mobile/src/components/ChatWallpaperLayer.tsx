import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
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
  // Match Web wallpapers.js scrim: negative darkens toward #0b141a, positive lightens toward #f8fafc, capped at 0.75
  const clamped = Math.min(0.75, Math.abs(dim));
  const scrimColor =
    dim < 0
      ? `rgba(11, 20, 26, ${clamped})`
      : `rgba(248, 250, 252, ${clamped})`;
  const effectiveLight = preset.mode === 'light' || (preset.mode === 'auto' && isLight);
  const doodleStroke = effectiveLight
    ? 'rgba(17, 27, 33, 0.055)'
    : 'rgba(255, 255, 255, 0.045)';
  const showDoodle = !isCustom && (prefs.kind === 'default' || Boolean(preset.showDoodle));

  const containerBg = !isCustom && prefs.kind === 'default' ? 'transparent' : baseBg;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: containerBg }]}>
      {isCustom ? (
        <Image
          source={{ uri: prefs.customUrl! }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : showDoodle ? (
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <Pattern
              id="selfspaceDoodle"
              width={180}
              height={180}
              patternUnits="userSpaceOnUse"
            >
              <Rect
                x={16}
                y={20}
                width={30}
                height={22}
                rx={6}
                stroke={doodleStroke}
                strokeWidth={1.6}
                fill="none"
              />
              <Circle
                cx={128}
                cy={34}
                r={11}
                stroke={doodleStroke}
                strokeWidth={1.6}
                fill="none"
              />
              <Path
                d="M28 118 L36 126 L52 110"
                stroke={doodleStroke}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <Path
                d="M110 108 L138 108 M110 116 L132 116 M110 124 L126 124"
                stroke={doodleStroke}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
              <Path
                d="M78 72 L90 72 M84 66 L84 78"
                stroke={doodleStroke}
                strokeWidth={1.4}
                strokeLinecap="round"
              />
              <Circle cx={158} cy={156} r={5} stroke={doodleStroke} strokeWidth={1.4} fill="none" />
              <Rect
                x={18}
                y={150}
                width={20}
                height={14}
                rx={4}
                stroke={doodleStroke}
                strokeWidth={1.4}
                fill="none"
              />
            </Pattern>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#selfspaceDoodle)" />
        </Svg>
      ) : null}
      {dim !== 0 ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: scrimColor }]} />
      ) : null}
    </View>
  );
}
