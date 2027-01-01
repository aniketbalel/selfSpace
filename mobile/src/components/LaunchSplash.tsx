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
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

interface LaunchSplashProps {
  ready: boolean;
  onFinish: () => void;
}

export function LaunchSplash({ ready, onFinish }: LaunchSplashProps) {
  const [minTimePassed, setMinTimePassed] = useState(false);
  const badgeScale = useSharedValue(0.68);
  const badgeOpacity = useSharedValue(0);
  const backX = useSharedValue(-16);
  const backY = useSharedValue(16);
  const backOpacity = useSharedValue(0);
  const checkScale = useSharedValue(0.5);
  const checkOpacity = useSharedValue(0);
  const ringScale = useSharedValue(0.84);
  const ringOpacity = useSharedValue(0.55);
  const textY = useSharedValue(14);
  const textOpacity = useSharedValue(0);
  const containerOpacity = useSharedValue(1);

  useEffect(() => {
    badgeOpacity.value = withTiming(1, { duration: 300 });
    badgeScale.value = withSpring(1, { damping: 13, stiffness: 150 });

    backOpacity.value = withDelay(150, withTiming(1, { duration: 280 }));
    backX.value = withDelay(150, withSpring(0, { damping: 14, stiffness: 135 }));
    backY.value = withDelay(150, withSpring(0, { damping: 14, stiffness: 135 }));

    checkOpacity.value = withDelay(280, withTiming(1, { duration: 220 }));
    checkScale.value = withDelay(280, withSpring(1, { damping: 11, stiffness: 170 }));

    ringScale.value = withDelay(
      140,
      withTiming(1.8, { duration: 880, easing: Easing.out(Easing.cubic) })
    );
    ringOpacity.value = withDelay(140, withTiming(0, { duration: 880 }));

    textY.value = withDelay(260, withTiming(0, { duration: 400, easing: Easing.out(Easing.cubic) }));
    textOpacity.value = withDelay(260, withTiming(1, { duration: 400 }));

    const timer = setTimeout(() => setMinTimePassed(true), 1200);
    return () => clearTimeout(timer);
  }, [
    backOpacity,
    backX,
    backY,
    badgeOpacity,
    badgeScale,
    checkOpacity,
    checkScale,
    ringOpacity,
    ringScale,
    textOpacity,
    textY,
  ]);

  useEffect(() => {
    if (!minTimePassed || !ready) return;
    containerOpacity.value = withTiming(0, { duration: 300 });
    const done = setTimeout(onFinish, 320);
    return () => clearTimeout(done);
  }, [minTimePassed, ready, containerOpacity, onFinish]);

  const containerStyle = useAnimatedStyle(() => ({ opacity: containerOpacity.value }));
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ scale: badgeScale.value }],
  }));
  const backCardStyle = useAnimatedStyle(() => ({
    opacity: backOpacity.value,
    transform: [{ translateX: backX.value }, { translateY: backY.value }] as any,
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: checkOpacity.value,
    transform: [{ scale: checkScale.value }],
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
        <Animated.View style={[styles.badge, badgeStyle]}>
          {/* Emerald-teal rounded base */}
          <Svg width={96} height={96} viewBox="0 0 128 128" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id="ssSplashBg" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
                <Stop offset="0%" stopColor="#059669" />
                <Stop offset="100%" stopColor="#0d9488" />
              </LinearGradient>
            </Defs>
            <Rect width={128} height={128} rx={30} fill="url(#ssSplashBg)" />
          </Svg>

          {/* Animated back mint card */}
          <Animated.View style={[StyleSheet.absoluteFill, backCardStyle]}>
            <Svg width={96} height={96} viewBox="0 0 128 128">
              <Rect x={38} y={24} width={66} height={64} rx={16} fill="#a7f3d0" fillOpacity={0.6} />
            </Svg>
          </Animated.View>

          {/* Front crisp white card */}
          <Svg width={96} height={96} viewBox="0 0 128 128" style={StyleSheet.absoluteFill}>
            <Rect x={24} y={38} width={66} height={66} rx={17} fill="#ffffff" />
          </Svg>

          {/* Animated bold emerald checkmark */}
          <Animated.View style={[StyleSheet.absoluteFill, checkStyle]}>
            <Svg width={96} height={96} viewBox="0 0 128 128">
              <Path
                d="M42 72l11 11 20-23"
                stroke="#059669"
                strokeWidth={9.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>

      <Animated.View style={[styles.textWrap, textStyle]}>
        <Text className="text-[26px] font-bold tracking-tight" style={{ color: '#dde4dd' }}>
          Self<Text style={{ color: '#34d399' }}>Space</Text>
        </Text>
        <View className="flex-row items-center gap-3 mt-2">
          <View className="flex-row items-center gap-1.5">
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#34d399' }} />
            <Text style={{ color: '#34d399', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>
              CHATS
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#38bdf8' }} />
            <Text style={{ color: '#38bdf8', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>
              SAVES
            </Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#fbbf24' }} />
            <Text style={{ color: '#fbbf24', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>
              SPEND
            </Text>
          </View>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0e1511',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  badge: {
    width: 96,
    height: 96,
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.45,
    shadowRadius: 22,
    elevation: 12,
  },
  ring: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.5)',
  },
  textWrap: {
    marginTop: 22,
    alignItems: 'center',
  },
});
