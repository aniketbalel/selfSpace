import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

interface AmbientBackdropProps {
  color: string;
  isLight: boolean;
}

/**
 * Lightweight SVG dual-orb atmospheric ambient light glow tinted by the active child app
 * (Notes emerald, Saves purple, Spend amber/custom). Zero extra native dependencies.
 */
export function AmbientBackdrop({ color, isLight }: AmbientBackdropProps) {
  const op1 = isLight ? 0.18 : 0.28;
  const op2 = isLight ? 0.12 : 0.18;
  const op3 = isLight ? 0.08 : 0.12;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="ambientOrbTopLeft" cx="12%" cy="0%" r="60%">
            <Stop offset="0%" stopColor={color} stopOpacity={op1} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="ambientOrbTopRight" cx="90%" cy="6%" r="50%">
            <Stop offset="0%" stopColor={color} stopOpacity={op2} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="ambientOrbBottom" cx="18%" cy="100%" r="52%">
            <Stop offset="0%" stopColor={color} stopOpacity={op3} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ambientOrbTopLeft)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ambientOrbTopRight)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#ambientOrbBottom)" />
      </Svg>
    </View>
  );
}
