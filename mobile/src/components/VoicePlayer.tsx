import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Pause, Play } from 'lucide-react-native';
import { formatDurationMs } from '../lib/constants';
import type { ThemePalette } from '../lib/constants';

interface VoicePlayerProps {
  uri?: string | null;
  durationMs?: number;
  waveform?: number[];
  palette: ThemePalette;
}

const DEFAULT_BARS = [18, 36, 54, 42, 72, 60, 32, 65, 80, 48, 28, 56, 70, 40, 26, 62, 76, 44, 34, 58, 38, 22];

// Module-level coordinator so only one voice note plays at a time
let activeStopper: (() => void) | null = null;

export function VoicePlayer({ uri, durationMs = 0, waveform = [], palette }: VoicePlayerProps) {
  // Start with null source so long lists do not eagerly allocate ExoPlayer decoders
  const player = useAudioPlayer(null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  const loadedUriRef = useRef<string | null>(null);
  const [rate, setRate] = useState<1 | 1.5 | 2>(1);

  const pauseSelf = useCallback(() => {
    try {
      player.pause();
    } catch {
      // ignore
    }
  }, [player]);

  useEffect(() => {
    return () => {
      if (activeStopper === pauseSelf) activeStopper = null;
    };
  }, [pauseSelf]);

  useEffect(() => {
    if (status.didJustFinish && activeStopper === pauseSelf) {
      activeStopper = null;
    }
  }, [status.didJustFinish, pauseSelf]);

  const bars = useMemo(() => {
    const src = Array.isArray(waveform) && waveform.length >= 8 ? waveform : DEFAULT_BARS;
    const count = 30;
    const out: number[] = [];
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / count) * src.length);
      const val = Number(src[idx]) || 25;
      out.push(Math.max(16, Math.min(100, val)));
    }
    return out;
  }, [waveform]);

  const totalSec = status.duration > 0 ? status.duration : Math.max(0, durationMs / 1000);
  const currentSec = status.currentTime || 0;
  const progress = totalSec > 0 ? Math.min(1, currentSec / totalSec) : 0;

  function ensureLoaded(): boolean {
    if (!uri) return false;
    if (loadedUriRef.current !== uri) {
      try {
        player.replace({ uri });
        loadedUriRef.current = uri;
      } catch {
        return false;
      }
    }
    return true;
  }

  function togglePlay() {
    if (!uri) return;
    if (status.playing) {
      player.pause();
      if (activeStopper === pauseSelf) activeStopper = null;
    } else {
      if (activeStopper && activeStopper !== pauseSelf) {
        activeStopper();
      }
      if (!ensureLoaded()) return;
      if (status.didJustFinish || (totalSec > 0 && currentSec >= totalSec - 0.15)) {
        player.seekTo(0).catch(() => {});
      }
      activeStopper = pauseSelf;
      if (rate !== 1) {
        try {
          player.setPlaybackRate(rate);
        } catch {
          // ignore
        }
      }
      player.play();
    }
  }

  function cycleSpeed() {
    const next: 1 | 1.5 | 2 = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(next);
    if (loadedUriRef.current) {
      try {
        player.setPlaybackRate(next);
      } catch {
        // ignore if unsupported
      }
    }
  }

  function seekToBar(index: number) {
    if (!totalSec || !ensureLoaded()) return;
    const target = (index / bars.length) * totalSec;
    player.seekTo(target).catch(() => {});
  }

  return (
    <View className="flex-row items-center gap-2.5 py-1">
      <Pressable
        onPress={togglePlay}
        disabled={!uri}
        style={{ backgroundColor: palette.accent }}
        className="w-9 h-9 rounded-full items-center justify-center"
        hitSlop={6}
      >
        {status.playing ? (
          <Pause size={16} color="#fff" fill="#fff" />
        ) : (
          <Play size={16} color="#fff" fill="#fff" style={{ marginLeft: 2 }} />
        )}
      </Pressable>

      <View className="flex-1">
        <View className="flex-row items-center gap-[2px] h-7">
          {bars.map((h, i) => {
            const active = progress > 0 && i / bars.length < progress;
            return (
              <Pressable
                key={i}
                onPress={() => seekToBar(i)}
                className="flex-1 h-7 justify-center items-center"
              >
                <View
                  style={{
                    height: Math.max(4, Math.round((h / 100) * 22)),
                    width: 2.5,
                    borderRadius: 2,
                    backgroundColor: active ? palette.accent : palette.textMuted,
                    opacity: active ? 1 : 0.45,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
        <View className="flex-row items-center justify-between mt-0.5">
          <Text
            style={{ color: palette.textSecondary, fontVariant: ['tabular-nums'] }}
            className="text-[10px]"
          >
            {status.playing || currentSec > 0
              ? `${formatDurationMs(currentSec * 1000)} / ${formatDurationMs(totalSec * 1000)}`
              : formatDurationMs(totalSec * 1000)}
          </Text>
          <Pressable
            onPress={cycleSpeed}
            hitSlop={8}
            style={{ backgroundColor: palette.surfaceElevated }}
            className="px-2 py-0.5 rounded-full"
          >
            <Text style={{ color: palette.textPrimary }} className="text-[10px] font-bold">
              {rate}×
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
