import { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDurationMs } from '../lib/constants.js';

const DEFAULT_BARS = [
  24, 42, 58, 36, 74, 62, 48, 86, 52, 34, 68, 80, 46, 30, 60, 76, 54, 40,
  70, 88, 56, 38, 64, 78, 44, 32, 66, 72, 50, 36, 58, 68, 42, 30, 48, 28,
];

export default function VoicePlayer({
  messageId,
  src,
  durationMs = 0,
  waveform = [],
  theme = 'dark',
}) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [resolvedDurationMs, setResolvedDurationMs] = useState(durationMs || 0);
  const [rate, setRate] = useState(1);

  const bars = useMemo(() => {
    if (Array.isArray(waveform) && waveform.length >= 12) {
      return waveform.slice(0, 36).map((v) => Math.max(14, Math.min(100, Number(v) || 20)));
    }
    return DEFAULT_BARS;
  }, [waveform]);

  useEffect(() => {
    setResolvedDurationMs(durationMs || 0);
  }, [durationMs]);

  useEffect(() => {
    const onGlobalPlay = (e) => {
      if (e.detail !== messageId && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
    };
    window.addEventListener('taskchat:play', onGlobalPlay);
    return () => window.removeEventListener('taskchat:play', onGlobalPlay);
  }, [messageId]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = rate;
  }, [rate]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      window.dispatchEvent(new CustomEvent('taskchat:play', { detail: messageId }));
      try {
        await audio.play();
      } catch {
        setPlaying(false);
      }
    } else {
      audio.pause();
    }
  };

  const handleSeek = (idx) => {
    const audio = audioRef.current;
    if (!audio) return;
    const totalSec =
      Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : resolvedDurationMs / 1000;
    if (!totalSec || totalSec <= 0) return;
    const ratio = (idx + 0.5) / bars.length;
    audio.currentTime = ratio * totalSec;
    setCurrentMs(audio.currentTime * 1000);
  };

  const cycleRate = () => {
    setRate((prev) => (prev === 1 ? 1.5 : prev === 1.5 ? 2 : 1));
  };

  const totalMs = Math.max(resolvedDurationMs, currentMs);
  const progressRatio = totalMs > 0 ? Math.min(1, currentMs / totalMs) : 0;
  const activeBarCount = Math.round(progressRatio * bars.length);

  return (
    <div className="flex items-center gap-2.5 w-full min-w-[200px] sm:min-w-[265px] py-0.5">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentMs(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0 && d !== Infinity) {
            setResolvedDurationMs(Math.round(d * 1000));
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentMs(e.currentTarget.currentTime * 1000);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className="shrink-0 w-10 h-10 rounded-full flex items-center justify-center bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm transition active:scale-95 cursor-pointer"
      >
        {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div
          className="flex items-center gap-[2px] h-7 cursor-pointer select-none"
          role="slider"
          aria-label="Voice waveform progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progressRatio * 100)}
        >
          {bars.map((heightPct, idx) => {
            const passed = idx < activeBarCount;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSeek(idx)}
                className="flex-1 h-full flex items-center justify-center group cursor-pointer"
                tabIndex={-1}
              >
                <span
                  style={{ height: `${heightPct}%` }}
                  className={`w-[2.5px] rounded-full transition-colors ${
                    passed
                      ? 'bg-emerald-400'
                      : theme === 'light'
                        ? 'bg-slate-400/55 group-hover:bg-slate-500'
                        : 'bg-slate-400/35 group-hover:bg-slate-300/60'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] leading-none mt-0.5 text-[var(--text-secondary)]">
          <span className="tabular-nums">
            {playing || currentMs > 0
              ? `${formatDurationMs(currentMs)} / ${formatDurationMs(totalMs)}`
              : formatDurationMs(totalMs)}
          </span>
          <button
            type="button"
            onClick={cycleRate}
            title="Playback speed"
            className="px-1.5 py-0.5 rounded bg-black/15 hover:bg-black/25 text-[10px] font-semibold tracking-tight cursor-pointer"
          >
            {rate}x
          </button>
        </div>
      </div>
    </div>
  );
}
