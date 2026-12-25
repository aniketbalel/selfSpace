import React from 'react';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

interface TaskChatLogoProps {
  size?: number;
}

// Clean SelfSpace logo: layered rounded cards (space/saves) with bold emerald check (reminders/tasks)
export function TaskChatLogo({ size = 40 }: TaskChatLogoProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" fill="none">
      <Defs>
        <LinearGradient id="ss-bg" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#059669" />
          <Stop offset="100%" stopColor="#0d9488" />
        </LinearGradient>
      </Defs>
      <Rect width={128} height={128} rx={30} fill="url(#ss-bg)" />
      <Rect x={38} y={24} width={66} height={64} rx={16} fill="#a7f3d0" fillOpacity={0.58} />
      <Rect x={24} y={38} width={66} height={66} rx={17} fill="#ffffff" />
      <Path
        d="M42 72l11 11 20-23"
        stroke="#059669"
        strokeWidth={9.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
