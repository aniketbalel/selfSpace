import React from 'react';
import { Image } from 'react-native';
import { getAppLogoPreset, useAppIcon } from '../lib/appIcon';

interface TaskChatLogoProps {
  size?: number;
}

// SelfSpace logo reflecting the user's device-only chosen icon preset
export function TaskChatLogo({ size = 40 }: TaskChatLogoProps) {
  const [iconId] = useAppIcon();
  const preset = getAppLogoPreset(iconId);
  const radius = Math.round(size * 0.24);
  return (
    <Image
      source={preset.source}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
      }}
      resizeMode="cover"
      accessibilityLabel={`SelfSpace ${preset.label} logo`}
    />
  );
}
