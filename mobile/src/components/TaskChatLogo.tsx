import React from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

interface TaskChatLogoProps {
  size?: number;
}

export function TaskChatLogo({ size = 36 }: TaskChatLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128">
      <Defs>
        <LinearGradient id="tcLogoBg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#059669" />
          <Stop offset="100%" stopColor="#0d9488" />
        </LinearGradient>
      </Defs>
      <Rect width="128" height="128" rx="30" fill="url(#tcLogoBg)" />
      <Path
        d="M32 34h64a12 12 0 0 1 12 12v36a12 12 0 0 1-12 12H54l-20 14v-14h-2a12 12 0 0 1-12-12V46a12 12 0 0 1 12-12Z"
        fill="#ffffff"
        fillOpacity={0.96}
      />
      <Path
        d="M46 65l11 11 25-26"
        fill="none"
        stroke="#059669"
        strokeWidth={9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
