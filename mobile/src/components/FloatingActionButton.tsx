import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { Plus } from 'lucide-react-native';

interface FloatingActionButtonProps {
  onPress: () => void;
  backgroundColor: string;
  iconColor: string;
  bottom: number;
  right?: number;
  accessibilityLabel: string;
  size?: number;
}

/**
 * Android Fabric–safe Floating Action Button.
 * Avoids combining `position: 'absolute'`, `transform`, `elevation`, and a
 * `Pressable` style-function on the same native node (which can cause Android
 * Fabric / OEM RenderNodes to clip or fail to paint the FAB).
 */
export function FloatingActionButton({
  onPress,
  backgroundColor,
  iconColor,
  bottom,
  right = 18,
  accessibilityLabel,
  size = 56,
}: FloatingActionButtonProps) {
  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      style={[
        styles.wrapper,
        {
          right,
          bottom,
          width: size,
          height: size,
        },
      ]}
    >
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.button,
          {
            width: size,
            height: size,
            borderRadius: 16,
            backgroundColor,
          },
        ]}
      >
        <Plus size={26} color={iconColor} strokeWidth={2.75} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    zIndex: 999,
    backgroundColor: 'transparent',
  },
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
});
