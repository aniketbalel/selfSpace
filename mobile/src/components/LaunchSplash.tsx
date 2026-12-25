import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { TaskChatLogo } from './TaskChatLogo';

interface LaunchSplashProps {
  ready: boolean;
  onFinish: () => void;
}

export function LaunchSplash({ ready, onFinish }: LaunchSplashProps) {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const scale = useSharedValue(0.6);
  const logoOpacity = useSharedValue(0);
  const ringScale = useSharedValue(0.8);
  const ringOpacity = useSharedValue(0.5);
  const textY = useSharedValue(16);
  const textOpacity = useSharedValue(0);
  const containerOpacity = useSharedValue(1);

  useEffect(() => {
    logoOpacity.value = withTiming(1, { duration: 360 });
    scale.value = withSpring(1, { damping: 12, stiffness: 140 });
    ringScale.value = withDelay(
      140,
      withTiming(1.85, { duration: 900, easing: Easing.out(Easing.cubic) })
    );
    ringOpacity.value = withDelay(140, withTiming(0, { duration: 900 }));
    textY.value = withDelay(220, withTiming(0, { duration: 420, easing: Easing.out(Easing.cubic) }));
    textOpacity.value = withDelay(220, withTiming(1, { duration: 420 }));

    const timer = setTimeout(() => setMinTimePassed(true), 1150);
    return () => clearTimeout(timer);
  }, [logoOpacity, ringOpacity, ringScale, scale, textOpacity, textY]);

  useEffect(() => {
    if (!minTimePassed || !ready) return;
    containerOpacity.value = withTiming(0, { duration: 320 });
    const done = setTimeout(onFinish, 340);
    return () => clearTimeout(done);
  }, [minTimePassed, ready, containerOpacity, onFinish]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: containerOpacity.value }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: scale.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textY.value }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      <View className="items-center justify-center">
        <Animated.View style={[styles.ring, ringStyle]} />
        <Animated.View style={logoStyle}>
          <TaskChatLogo size={96} />
        </Animated.View>
      </View>
      <Animated.View style={[styles.textWrap, textStyle]}>
        <Text className="text-2xl font-bold tracking-tight text-white">TaskChat</Text>
        <Text className="text-xs text-emerald-300/80 mt-1 tracking-wide">
          Chat-style personal tasks & alarms
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0b141a',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  ring: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: '#10b981',
  },
  textWrap: {
    marginTop: 22,
    alignItems: 'center',
  },
});
