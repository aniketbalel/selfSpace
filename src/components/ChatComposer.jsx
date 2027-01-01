import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  AudioLines,
  Bell,
  Check,
  Mic,
  Monitor,
  Paperclip,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  ensureNativeNotificationPermission,
  getDefaultRemindType,
  setDefaultRemindType,
} from '../lib/reminders.js';
import StatusIcon from './StatusIcon.jsx';
import {
  STATUS_STICKERS,
  formatDurationMs,
  formatRemindAt,
  reminderPresetIso,
  toLocalDateTimeInputValue,
} from '../lib/constants.js';
import { DICTATION_LANGS, transliterateToRoman } from '../lib/transliterate.js';
import { formatBytes, validateAttachmentFile } from '../lib/helpers.js';
import { compressImageFile, isCompressibleImage } from '../lib/imageCompress.js';

const DICTATION_HINT_KEY = 'taskchat_hide_dictation_hint_v1';
const MAX_COMPOSER_HEIGHT = 160;
const RECORD_BAR_COUNT = 40;
const SARVAM_BAR_COUNT = 48;

function pickSupportedAudioMime() {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

function downsampleBars(samples, count = 36) {
  if (!samples || samples.length === 0) {
    return Array.from({ length: count }, () => 28);
  }
  const out = [];
  for (let i = 0; i < count; i++) {
    const start = Math.floor((i * samples.length) / count);
    const end = Math.max(start + 1, Math.floor(((i + 1) * samples.length) / count));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    const avg = sum / (end - start);
    out.push(Math.max(14, Math.min(100, Math.round(avg))));
  }
  return out;
}

// Compute center-weighted symmetrical waveform from an energy level (0..100)
function computeSarvamWave(level, tick, count = SARVAM_BAR_COUNT) {
  const center = (count - 1) / 2;
  const out = [];
  for (let i = 0; i < count; i++) {
    const dist = Math.abs(i - center) / center; // 0 at center, 1 at edges
    const envelope = Math.exp(-Math.pow(dist * 2.55, 2)); // tight center bell curve
    const ripple = 0.72 + 0.28 * Math.sin(tick * 0.35 + i * 0.65);
    const h = Math.round(8 + envelope * level * ripple * 0.92);
    out.push(Math.max(8, Math.min(100, h)));
  }
  return out;
}

const DARK_ACCENTS = new Set(['#ef4444', '#6366f1', '#8b5cf6', '#ec4899', '#e11d48', '#0284c7']);
function getContrastFg(hex) {
  return DARK_ACCENTS.has(String(hex || '').toLowerCase()) ? '#ffffff' : '#020617';
}

export default function ChatComposer({
  projectName,
  isFolder = false,
  accentColor = '#10b981',
  replyTo,
  dictationLangId = 'en-IN',
  onChangeDictationLang,
  onOpenSettings,
  onClearReply,
  onSendMessage,
}) {
  const [text, setText] = useState('');
  const [initialStatus, setInitialStatus] = useState(isFolder ? 'note' : 'pending');
  const btnIconFg = getContrastFg(accentColor);
  const [remindAt, setRemindAt] = useState(null);
  const [remindType, setRemindType] = useState(getDefaultRemindType);
  const [showRemindPopover, setShowRemindPopover] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const [attachmentPreviewUrl, setAttachmentPreviewUrl] = useState('');
  const [attachmentMeta, setAttachmentMeta] = useState(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const [sending, setSending] = useState(false);
  const [micError, setMicError] = useState('');

  // Live voice recording state (WhatsApp Web style)
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [recordMs, setRecordMs] = useState(0);
  const [liveBars, setLiveBars] = useState(() => Array.from({ length: RECORD_BAR_COUNT }, () => 8));

  // Live voice dictation state (Beta)
  const [dictating, setDictating] = useState(false);
  const [dictationPaused, setDictationPaused] = useState(false);
  const [sarvamBars, setSarvamBars] = useState(() => computeSarvamWave(20, 0));
  const [showDictationHint, setShowDictationHint] = useState(
    () => localStorage.getItem(DICTATION_HINT_KEY) !== '1'
  );

  const fileInputRef = useRef(null);
  const nativeAudioInputRef = useRef(null);
  const attachMenuRef = useRef(null);
  const textareaRef = useRef(null);
  const captionTextareaRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const samplesRef = useRef([]);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const timerRef = useRef(null);
  const startTsRef = useRef(0);
  const accumulatedMsRef = useRef(0);

  const speechRef = useRef(null);
  const speechBeforeTextRef = useRef('');
  const initialDraftBeforeDictationRef = useRef('');
  const textLatestRef = useRef(text);
  textLatestRef.current = text;
  const dictatingIntentRef = useRef(false);
  const silenceTimerRef = useRef(null);
  const speechRestartTimerRef = useRef(null);
  const lastSpeechActivityRef = useRef(0);
  const noSpeechFlagRef = useRef(false);
  const hadSpeechInSessionRef = useRef(false);
  const langFallbackTriedRef = useRef(false);
  const speechPulseRef = useRef(18);
  const sarvamAnimRef = useRef(null);
  const mountedRef = useRef(true);
  const startingRecordingRef = useRef(false);
  const attachSeqRef = useRef(0);
  const recordingRef = useRef(false);
  recordingRef.current = recording;

  // WhatsApp-style auto-growing textarea: scales cleanly up to MAX_COMPOSER_HEIGHT, then scrolls
  useLayoutEffect(() => {
    const targets = [textareaRef.current, captionTextareaRef.current];
    for (const el of targets) {
      if (!el) continue;
      el.style.height = 'auto';
      const nextHeight = Math.min(el.scrollHeight, MAX_COMPOSER_HEIGHT);
      el.style.height = `${nextHeight}px`;
      el.style.overflowY = el.scrollHeight > MAX_COMPOSER_HEIGHT ? 'auto' : 'hidden';
    }
  }, [text, recording, dictating]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      attachSeqRef.current += 1;
      cleanupRecorder(true);
    };
  }, []);

  useEffect(() => {
    if (!showAttachMenu) return undefined;
    const handleOutside = (e) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target)) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [showAttachMenu]);

  const stopSpeechVisuals = () => {
    if (sarvamAnimRef.current) {
      cancelAnimationFrame(sarvamAnimRef.current);
      sarvamAnimRef.current = null;
    }
  };

  const stopSpeech = (discardDraft = false) => {
    dictatingIntentRef.current = false;
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (speechRestartTimerRef.current) {
      clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = null;
    }
    const rec = speechRef.current;
    speechRef.current = null;
    if (rec) {
      rec.onsoundstart = null;
      rec.onspeechstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
    }
    stopSpeechVisuals();
    if (discardDraft) {
      setText(initialDraftBeforeDictationRef.current.trim());
    }
    setDictationPaused(false);
    setDictating(false);
  };

  const cleanupRecorder = (discard = false) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopSpeech(false);

    const rec = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      if (rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // ignore
        }
      }
    }
    chunksRef.current = [];
    samplesRef.current = [];
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (discard) {
      setRecording(false);
      setPaused(false);
      setRecordMs(0);
      setLiveBars(Array.from({ length: RECORD_BAR_COUNT }, () => 8));
    }
  };

  const startLiveRecording = async () => {
    if (startingRecordingRef.current || recordingRef.current) return;
    setMicError('');
    stopSpeech(false);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (nativeAudioInputRef.current) {
        nativeAudioInputRef.current.click();
        return;
      }
      setMicError(
        window.isSecureContext
          ? 'Browser microphone is unavailable.'
          : 'Live mic requires HTTPS on mobile. Deploy to Vercel for HTTPS.'
      );
      return;
    }

    startingRecordingRef.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      samplesRef.current = [];

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let lastSampleTs = 0;
        const tickWave = (ts) => {
          if (mediaRecorderRef.current?.state === 'recording' && ts - lastSampleTs >= 75) {
            lastSampleTs = ts;
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            const raw = Math.round((sum / data.length / 255) * 200);
            const level = raw < 12 ? 8 : Math.min(100, raw);
            samplesRef.current.push(Math.max(14, level));
            setLiveBars((prev) => [...prev.slice(1), level]);
          }
          rafRef.current = requestAnimationFrame(tickWave);
        };
        rafRef.current = requestAnimationFrame(tickWave);
      }

      accumulatedMsRef.current = 0;
      startTsRef.current = Date.now();
      setRecordMs(0);
      setPaused(false);
      setLiveBars(Array.from({ length: RECORD_BAR_COUNT }, () => 8));
      setRecording(true);

      timerRef.current = setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          setRecordMs(accumulatedMsRef.current + (Date.now() - startTsRef.current));
        }
      }, 200);

      recorder.start(250);
    } catch (err) {
      if (mountedRef.current) {
        setMicError(
          err?.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow mic access or use Audio Capture.'
            : 'Could not start microphone. You can still attach/record audio with the audio button.'
        );
      }
      cleanupRecorder(true);
    } finally {
      startingRecordingRef.current = false;
    }
  };

  const togglePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      accumulatedMsRef.current += Date.now() - startTsRef.current;
      rec.pause();
      setPaused(true);
    } else if (rec.state === 'paused') {
      startTsRef.current = Date.now();
      rec.resume();
      setPaused(false);
    }
  };

  const isMobileTouchDevice = () =>
    typeof window !== 'undefined' &&
    Boolean(
      window.matchMedia?.('(pointer: coarse)')?.matches ||
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')
    );

  const SILENCE_TIMEOUT_MS = 60000;

  const resetSilenceTimer = () => {
    lastSpeechActivityRef.current = Date.now();
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    silenceTimerRef.current = setTimeout(() => {
      if (dictatingIntentRef.current) {
        stopSpeech(false);
      }
    }, SILENCE_TIMEOUT_MS);
  };

  const startSarvamVisuals = () => {
    stopSpeechVisuals();

    let tick = 0;
    const step = () => {
      if (!dictatingIntentRef.current) return;
      tick += 1;
      const idle = 20 + Math.round(6 * Math.sin(tick * 0.14));
      speechPulseRef.current = Math.max(idle, speechPulseRef.current * 0.93);
      setSarvamBars(computeSarvamWave(speechPulseRef.current, tick));
      sarvamAnimRef.current = requestAnimationFrame(step);
    };
    sarvamAnimRef.current = requestAnimationFrame(step);
  };

  const startSpeechSession = (langMeta, overrideLangCode = null) => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec || !dictatingIntentRef.current) return;

    const activeSpeechCode = overrideLangCode || langMeta.speechLang;
    const rec = new SpeechRec();
    // Always keep continuous=true so mobile doesn't stop & beep on every short pause
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = activeSpeechCode;

    const latest = String(textLatestRef.current || '').trim();
    const baseText = latest ? `${latest} ` : '';
    speechBeforeTextRef.current = baseText;
    noSpeechFlagRef.current = false;
    hadSpeechInSessionRef.current = false;
    speechPulseRef.current = 32;
    speechRef.current = rec;
    setDictationPaused(false);

    // Use speechstart (not soundstart) so background fan/room noise doesn't trigger wave or timer
    rec.onspeechstart = () => {
      if (speechRef.current === rec) {
        hadSpeechInSessionRef.current = true;
        speechPulseRef.current = 86;
        resetSilenceTimer();
      }
    };

    rec.onresult = (e) => {
      if (speechRef.current !== rec) return;
      const finalParts = [];
      const interimParts = [];
      let prevFinal = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        const piece = String(res?.[0]?.transcript || '').trim();
        if (!piece) continue;
        if (res.isFinal) {
          const low = piece.toLowerCase();
          const prevLow = prevFinal.toLowerCase();
          if (low === prevLow) continue;
          // Some Android Chrome builds emit cumulative prefixes across final results
          if (prevLow && low.startsWith(`${prevLow} `) && finalParts.length > 0) {
            finalParts[finalParts.length - 1] = piece;
          } else {
            finalParts.push(piece);
          }
          prevFinal = piece;
        } else {
          interimParts.push(piece);
        }
      }
      const transcript = [...finalParts, ...interimParts].join(' ').trim();
      if (!transcript) return;

      hadSpeechInSessionRef.current = true;
      speechPulseRef.current = 94;
      resetSilenceTimer();
      const formatted = langMeta.romanize ? transliterateToRoman(transcript) : transcript;
      const nextText = `${baseText}${formatted}`.trim();
      textLatestRef.current = nextText;
      setText(nextText);
    };

    rec.onerror = (e) => {
      if (speechRef.current !== rec) return;
      const code = e?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setMicError('Microphone permission denied for voice dictation. Allow mic access in browser settings.');
        stopSpeech(false);
        return;
      }
      if (code === 'audio-capture') {
        setMicError('No microphone detected or mic is busy.');
        stopSpeech(false);
        return;
      }
      if (code === 'network') {
        setMicError('Voice dictation requires an active internet connection.');
        stopSpeech(false);
        return;
      }
      if (code === 'language-not-supported') {
        const curLang = rec.lang || langMeta.speechLang;
        if (!langFallbackTriedRef.current && curLang.includes('-')) {
          langFallbackTriedRef.current = true;
          const shortCode = curLang.split('-')[0];
          speechRef.current = null;
          startSpeechSession(langMeta, shortCode);
          return;
        }
        setMicError(
          `Built-in browser SpeechRecognition doesn't support ${langMeta.fullLabel} on this device. Try English/Hindi or use 🎤 Voice Note.`
        );
        stopSpeech(false);
        return;
      }
      if (code === 'no-speech' || code === 'aborted') {
        noSpeechFlagRef.current = true;
      }
    };

    rec.onend = () => {
      if (speechRef.current !== rec) return;
      speechRef.current = null;
      if (!dictatingIntentRef.current) return;

      const silentFor = Date.now() - lastSpeechActivityRef.current;
      if (silentFor >= SILENCE_TIMEOUT_MS) {
        stopSpeech(false);
        return;
      }

      // On Android/mobile, avoid restarting in a loop on no-speech (prevents repeated OS start beep)
      if (isMobileTouchDevice() && noSpeechFlagRef.current && !hadSpeechInSessionRef.current) {
        stopSpeechVisuals();
        setDictationPaused(true);
        speechPulseRef.current = 12;
        return;
      }

      const delay = isMobileTouchDevice() ? 350 : 120;
      if (speechRestartTimerRef.current) clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = setTimeout(() => {
        if (dictatingIntentRef.current) {
          startSpeechSession(langMeta, activeSpeechCode);
        }
      }, delay);
    };

    try {
      rec.start();
    } catch {
      stopSpeech(false);
      setMicError('Could not start voice dictation. Please try again or use 🎤 voice note.');
    }
  };

  const toggleDictation = (overrideLangId) => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError('Voice dictation is not supported in this browser. Use 🎤 Voice Note instead.');
      return;
    }
    if ((dictating || dictatingIntentRef.current || speechRef.current) && !overrideLangId) {
      stopSpeech(false);
      return;
    }
    const wasActive = Boolean(speechRef.current || dictatingIntentRef.current);
    if (wasActive) {
      stopSpeech(false);
    }
    setMicError('');
    langFallbackTriedRef.current = false;
    const langMeta =
      DICTATION_LANGS.find((l) => l.id === (overrideLangId || dictationLangId)) ||
      DICTATION_LANGS[0];

    initialDraftBeforeDictationRef.current = textLatestRef.current || '';
    dictatingIntentRef.current = true;
    resetSilenceTimer();
    setDictating(true);
    startSarvamVisuals();
    if (wasActive && overrideLangId) {
      if (speechRestartTimerRef.current) clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = setTimeout(() => {
        if (dictatingIntentRef.current && mountedRef.current) {
          startSpeechSession(langMeta);
        }
      }, 80);
    } else {
      startSpeechSession(langMeta);
    }
  };

  const sendVoiceRecording = async () => {
    const rec = mediaRecorderRef.current;
    if (!rec || sending) return;
    setSending(true);
    stopSpeech(false);

    const finalMs =
      rec.state === 'recording'
        ? accumulatedMsRef.current + (Date.now() - startTsRef.current)
        : accumulatedMsRef.current;

    const blob = await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        rec.onstop = null;
        rec.onerror = null;
        const mime = rec.mimeType || 'audio/webm';
        resolve(new Blob(chunksRef.current, { type: mime }));
      };
      const fallbackTimer = setTimeout(finish, 1000);
      rec.onstop = finish;
      rec.onerror = finish;
      if (rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          finish();
        }
      } else {
        finish();
      }
    });

    const capturedWaveform = downsampleBars(samplesRef.current, 36);
    const capturedStatus = initialStatus;
    const capturedText = text.trim();
    const capturedRemindAt = remindAt;
    const capturedRemindType = remindType;
    const capturedReply = replyTo;

    cleanupRecorder(true);
    setText('');
    setRemindAt(null);
    setShowRemindPopover(false);
    onClearReply?.();
    setSending(false);

    if (blob.size > 0) {
      onSendMessage({
        audioBlob: blob,
        duration_ms: Math.max(500, Math.round(finalMs)),
        waveform: capturedWaveform,
        status: capturedStatus,
        content: capturedText,
        remind_at: capturedRemindAt,
        remind_type: capturedRemindType,
        reply_to_id: capturedReply?.id || null,
        reply_to_preview: capturedReply || null,
      });
    }
  };

  const handleNativeAudioSelected = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || sending) return;

    const capturedStatus = initialStatus;
    const capturedText = text.trim();
    const capturedRemindAt = remindAt;
    const capturedRemindType = remindType;
    const capturedReply = replyTo;

    setText('');
    setRemindAt(null);
    setShowRemindPopover(false);
    onClearReply?.();

    onSendMessage({
      audioBlob: file,
      duration_ms: 0,
      waveform: [],
      status: capturedStatus,
      content: capturedText,
      remind_at: capturedRemindAt,
      remind_type: capturedRemindType,
      reply_to_id: capturedReply?.id || null,
      reply_to_preview: capturedReply || null,
    });
  };

  useEffect(() => {
    if (!attachmentFile) {
      setAttachmentPreviewUrl('');
      return undefined;
    }
    const isImg =
      String(attachmentFile.type || '').startsWith('image/') &&
      !String(attachmentFile.type || '').includes('svg') &&
      !String(attachmentFile.name || '').toLowerCase().endsWith('.svg');
    if (!isImg) {
      setAttachmentPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(attachmentFile);
    setAttachmentPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [attachmentFile]);

  const clearAttachment = () => {
    attachSeqRef.current += 1;
    setAttachmentFile(null);
    setAttachmentMeta(null);
    setCompressingImage(false);
  };

  const handleSendTextOrFile = async (e) => {
    e?.preventDefault();
    if (sending || compressingImage) return;
    if (!text.trim() && !attachmentFile) return;
    stopSpeech(false);

    const capturedText = text.trim();
    const capturedFile = attachmentFile || null;
    const capturedStatus = initialStatus;
    const capturedRemindAt = remindAt;
    const capturedRemindType = remindType;
    const capturedReply = replyTo;

    // Clear composer immediately (WhatsApp-style instant send)
    clearAttachment();
    setText('');
    setRemindAt(null);
    setShowRemindPopover(false);
    onClearReply?.();

    onSendMessage({
      content: capturedText,
      status: capturedStatus,
      remind_at: capturedRemindAt,
      remind_type: capturedRemindType,
      reply_to_id: capturedReply?.id || null,
      reply_to_preview: capturedReply || null,
      attachmentFile: capturedFile,
    });
  };

  const selectValidatedAttachment = async (file) => {
    if (!file) return;
    const check = validateAttachmentFile(file);
    if (!check.ok) {
      setMicError(check.error);
      return;
    }
    const seq = ++attachSeqRef.current;
    setMicError('');
    if (isCompressibleImage(file)) {
      setCompressingImage(true);
      setAttachmentMeta(null);
      try {
        const res = await compressImageFile(file, { maxDimension: 1600, quality: 0.8 });
        if (seq !== attachSeqRef.current || !mountedRef.current) return;
        setAttachmentFile(res.file);
        setAttachmentMeta({
          originalSize: res.originalSize,
          finalSize: res.finalSize,
          compressed: res.compressed,
          convertedFromHeic: res.convertedFromHeic,
        });
      } finally {
        if (seq === attachSeqRef.current && mountedRef.current) {
          setCompressingImage(false);
        }
      }
      return;
    }
    setAttachmentMeta({
      originalSize: file.size,
      finalSize: file.size,
      compressed: false,
      convertedFromHeic: false,
    });
    setAttachmentFile(file);
  };

  const extractPastedFile = (clipboardData) => {
    if (!clipboardData) return null;
    const items = clipboardData.items;
    if (items) {
      for (const item of items) {
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) return f;
        }
      }
    }
    const files = clipboardData.files;
    if (files && files.length > 0) {
      return files[0];
    }
    return null;
  };

  const normalizePastedFile = (file) => {
    if (!file) return null;
    const rawName = String(file.name || '').trim();
    if (!rawName || /^image\.(png|jpe?g|webp)$/i.test(rawName)) {
      const now = new Date();
      const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(
        now.getMinutes()
      ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
      const ext = file.type === 'image/jpeg' ? '.jpg' : file.type === 'image/webp' ? '.webp' : '.png';
      return new File([file], `pasted_${stamp}${ext}`, {
        type: file.type || 'image/png',
        lastModified: Date.now(),
      });
    }
    return file;
  };

  const handlePaste = (e) => {
    const pasted = extractPastedFile(e.clipboardData);
    if (!pasted) return;
    e.preventDefault();
    selectValidatedAttachment(normalizePastedFile(pasted));
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  // WhatsApp Web-style global Ctrl+V / Cmd+V image paste anywhere inside the chat screen
  useEffect(() => {
    const onWindowPaste = (e) => {
      if (recordingRef.current) return;
      // If paste happened inside our own textarea, onPaste already handles it
      if (e.target === textareaRef.current || e.target === captionTextareaRef.current) return;
      // Don't hijack paste inside other text inputs (e.g., edit task, modals, search)
      const tag = String(e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
      const pasted = extractPastedFile(e.clipboardData);
      if (!pasted) return;
      e.preventDefault();
      selectValidatedAttachment(normalizePastedFile(pasted));
      setTimeout(() => textareaRef.current?.focus(), 0);
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, []);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const activeLangMeta =
    DICTATION_LANGS.find((l) => l.id === dictationLangId) || DICTATION_LANGS[0];

  const dismissDictationHint = () => {
    setShowDictationHint(false);
    localStorage.setItem(DICTATION_HINT_KEY, '1');
  };

  return (
    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 sm:px-3 pt-2 pb-[max(0.7rem,env(safe-area-inset-bottom))] space-y-2">
      {/* Beginner Dictation Tip */}
      {speechSupported && !dictating && showDictationHint && (
        <div className="flex items-start justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--bg-hover)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
          <span>
            Voice dictation <span className="inline-block px-1 py-0.2 rounded bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-[9px] font-semibold uppercase tracking-wide align-middle mx-0.5">Beta</span> is set to <strong className="text-[var(--text-primary)]">{activeLangMeta.fullLabel}</strong>. Change anytime in{' '}
            <button
              type="button"
              onClick={() => onOpenSettings?.()}
              className="underline text-[var(--text-primary)] hover:text-[var(--fg-emerald)] font-medium cursor-pointer"
            >
              Settings
            </button>{' '}
            or the selector below. Direct voice notes work in any language.
          </span>
          <button
            type="button"
            onClick={dismissDictationHint}
            aria-label="Hide tip"
            className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Reply Preview Strip */}
      {replyTo && (
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--surface-elevated)] border-l-3 border-emerald-500 text-xs">
          <div className="min-w-0">
            <div className="font-semibold text-[var(--fg-emerald)]">
              Replying to {replyTo.type === 'voice' ? 'Voice Note' : 'Task Card'}
            </div>
            <div className="truncate text-[var(--text-secondary)]">
              {replyTo.content || replyTo.attachment_name || formatDurationMs(replyTo.duration_ms)}
            </div>
          </div>
          <button
            type="button"
            onClick={onClearReply}
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Attachment / WhatsApp-style Image Preview */}
      {compressingImage && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-[var(--fg-emerald)]">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin shrink-0" />
          <span>Compressing image for fast preview &amp; storage...</span>
        </div>
      )}
      {!compressingImage && attachmentFile && (
        <div className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            {attachmentPreviewUrl ? (
              <img
                src={attachmentPreviewUrl}
                alt={attachmentFile.name}
                className="w-14 h-14 rounded-lg object-cover border border-[var(--border-subtle)] bg-black/25 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                <Paperclip className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="truncate text-[var(--text-primary)] font-medium">{attachmentFile.name}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-secondary)] mt-0.5">
                {attachmentMeta?.compressed && attachmentMeta.originalSize > attachmentMeta.finalSize ? (
                  <>
                    <span className="line-through opacity-65">
                      {formatBytes(attachmentMeta.originalSize)}
                    </span>
                    <span>→</span>
                    <span className="text-[var(--fg-emerald)] font-semibold">
                      {formatBytes(attachmentMeta.finalSize)}
                    </span>
                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-[var(--fg-emerald)] text-[10px] font-semibold">
                      {attachmentMeta.convertedFromHeic ? 'HEIC → Compressed' : 'Compressed'}
                    </span>
                  </>
                ) : (
                  <span>{formatBytes(attachmentFile.size)}</span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={clearAttachment}
            aria-label="Remove attachment"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--fg-rose)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Mic Error Banner */}
      {micError && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-[var(--fg-amber)]">
          <span>{micError}</span>
          <div className="flex items-center gap-2">
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2 py-1 rounded-md border border-amber-500/45 text-[var(--fg-amber)] font-semibold cursor-pointer"
              >
                Settings
              </button>
            )}
            <button
              type="button"
              onClick={() => nativeAudioInputRef.current?.click()}
              className="px-2 py-1 rounded-md bg-amber-400 text-slate-950 font-semibold cursor-pointer"
            >
              Record via Phone
            </button>
            <button type="button" onClick={() => setMicError('')} className="p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Reminder Preset Row */}
      {showRemindPopover && (
        <div className="space-y-1.5 px-2.5 py-2 rounded-xl bg-[var(--surface-elevated)] border border-amber-500/35 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[var(--fg-amber)] font-medium inline-flex items-center gap-1 mr-1">
              <Bell className="w-3.5 h-3.5" /> Mode:
            </span>
            {[
              { id: 'in_app', label: 'In-App', icon: Monitor },
              { id: 'notification', label: 'Notify', icon: Bell },
              { id: 'alarm', label: 'Alarm', icon: AlarmClock },
            ].map((mode) => {
              const Icon = mode.icon;
              const active = remindType === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setRemindType(mode.id);
                    setDefaultRemindType(mode.id);
                    if (mode.id !== 'in_app') {
                      ensureNativeNotificationPermission().catch(() => {});
                    }
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-amber-500/25 border-amber-500/50 text-[var(--fg-amber)] font-semibold'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-input-field)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: '15m', label: 'In 15m' },
              { id: '1h', label: 'In 1h' },
              { id: 'today6pm', label: 'Today 6 PM' },
              { id: 'tomorrow9am', label: 'Tomorrow 9 AM' },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setRemindAt(reminderPresetIso(preset.id));
                  setShowRemindPopover(false);
                  if (remindType !== 'in_app') {
                    ensureNativeNotificationPermission().catch(() => {});
                  }
                }}
                className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-[var(--fg-amber)] font-medium cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
            <input
              type="datetime-local"
              value={toLocalDateTimeInputValue(remindAt)}
              onChange={(e) => {
                if (!e.target.value) {
                  setRemindAt(null);
                } else {
                  setRemindAt(new Date(e.target.value).toISOString());
                  if (remindType !== 'in_app') {
                    ensureNativeNotificationPermission().catch(() => {});
                  }
                }
              }}
              className="px-2 py-1 rounded-lg bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            />
            {remindAt && (
              <button
                type="button"
                onClick={() => {
                  setRemindAt(null);
                  setShowRemindPopover(false);
                }}
                className="px-2 py-1 rounded-lg bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>
      )}

      {/* Quick Status, Dictation Lang & Reminder Preset Row */}
      <div className="flex items-center gap-2 text-[11px]">
        <div className="order-1 sm:order-2 sm:ml-auto flex items-center gap-1.5 shrink-0">
          {speechSupported && (
            <select
              value={dictationLangId}
              onChange={(e) => {
                const nextId = e.target.value;
                onChangeDictationLang?.(nextId);
                if (dictating) toggleDictation(nextId);
              }}
              title="Voice dictation language (Hindi & Bengali auto-convert to English letters)"
              aria-label="Dictation language"
              className="px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-input-field)] text-[11px] font-medium text-[var(--text-primary)] outline-none cursor-pointer"
            >
              {DICTATION_LANGS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setShowRemindPopover((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border transition cursor-pointer ${
              remindAt
                ? 'border-amber-500/40 bg-amber-500/15 text-[var(--fg-amber)] font-medium'
                : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {remindType === 'alarm' ? <AlarmClock className="w-3 h-3" /> : <Bell className="w-3 h-3" />}
            <span>{remindAt ? formatRemindAt(remindAt) : 'Remind'}</span>
          </button>
        </div>

        {!isFolder && (
          <div className="order-2 sm:order-1 flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <span className="text-[var(--text-muted)] shrink-0">Tag:</span>
            {STATUS_STICKERS.filter((s) => ['pending', 'due', 'working', 'note'].includes(s.id)).map(
              (s) => {
                const selected = initialStatus === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setInitialStatus(s.id)}
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border transition cursor-pointer ${
                      selected
                        ? 'bg-[var(--bg-active)] border-[var(--text-muted)] text-[var(--text-primary)] font-medium shadow-xs'
                        : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <StatusIcon
                      status={s.id}
                      className="w-3 h-3 shrink-0"
                    />
                    <span>{s.label}</span>
                  </button>
                );
              }
            )}
          </div>
        )}
      </div>

      {/* MODE 1: WhatsApp Web Voice Recording Pill */}
      {recording ? (
        <div className="space-y-2">
          <textarea
            ref={captionTextareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Optional quick caption or dictated note..."
            className="w-full min-h-[38px] resize-none rounded-xl px-3 py-2 bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] outline-none focus:border-emerald-500 leading-relaxed"
          />

          <div className="flex items-center justify-end sm:justify-between gap-2 sm:gap-3 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-[var(--bg-input-field)] border border-[var(--border-subtle)] shadow-sm">
            {speechSupported && (
              <button
                type="button"
                onClick={() => toggleDictation()}
                title="Live speech-to-text caption"
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] cursor-pointer shrink-0 ${
                  dictating
                    ? 'bg-emerald-500/20 text-[var(--fg-emerald)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                }`}
              >
                <AudioLines className="w-3.5 h-3.5" />
                <span>{dictating ? 'Listening' : 'Caption'}</span>
              </button>
            )}

            <div className="flex-1 flex items-center justify-end gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => cleanupRecorder(true)}
                title="Discard voice note"
                aria-label="Discard voice note"
                className="p-2 rounded-full text-[var(--text-secondary)] hover:text-rose-400 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full bg-rose-400 ${
                    paused ? 'opacity-50' : 'animate-pulse'
                  }`}
                />
                <span className="text-xs sm:text-sm font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatDurationMs(recordMs)}
                </span>
              </div>

              {/* WhatsApp-style scrolling dotted-to-bar waveform */}
              <div className="flex-1 max-w-[260px] flex items-center gap-[2px] h-7 overflow-hidden">
                {liveBars.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className="flex-1 min-h-[2px] bg-[var(--text-primary)]/75 rounded-full transition-all duration-75"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={togglePauseRecording}
                title={paused ? 'Resume' : 'Pause'}
                aria-label={paused ? 'Resume recording' : 'Pause recording'}
                className="p-2 rounded-full text-rose-400 hover:bg-rose-500/15 transition cursor-pointer shrink-0"
              >
                {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4 fill-current" />}
              </button>

              <button
                type="button"
                onClick={sendVoiceRecording}
                disabled={sending}
                title="Send Voice Note"
                aria-label="Send Voice Note"
                className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center shadow transition cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4 fill-current ml-0.5" />
              </button>
            </div>
          </div>
        </div>
      ) : dictating ? (
        /* MODE 2: Sarvam AI Style Voice Dictation Card */
        <div
          style={{ borderColor: `${accentColor}77` }}
          className="rounded-2xl bg-[var(--bg-input-field)] border px-3 py-2.5 space-y-2 shadow-sm"
        >
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !isMobileTouchDevice()) {
                e.preventDefault();
                handleSendTextOrFile();
              }
            }}
            rows={1}
            placeholder={
              dictationPaused
                ? 'Paused during silence (avoids repeated phone mic beeps) — tap Resume or ✓ Done'
                : `Listening in ${activeLangMeta.fullLabel} (Beta · waits up to 1m in silence)...`
            }
            className="w-full min-h-[28px] resize-none bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none leading-relaxed"
          />

          <div className="flex items-center gap-2 sm:gap-3">
            <select
              value={dictationLangId}
              onChange={(e) => {
                const nextId = e.target.value;
                onChangeDictationLang?.(nextId);
                toggleDictation(nextId);
              }}
              aria-label="Dictation language"
              className="shrink-0 px-2 py-0.5 rounded-md bg-emerald-500/15 text-[var(--fg-emerald)] text-[10px] font-semibold outline-none cursor-pointer"
            >
              {DICTATION_LANGS.map((l) => (
                <option key={l.id} value={l.id} className="bg-[var(--bg-modal)] text-[var(--text-primary)]">
                  {l.label}
                </option>
              ))}
            </select>

            <span className="shrink-0 px-1.5 py-0.5 rounded bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] text-[9px] font-semibold uppercase tracking-wide">
              Beta
            </span>

            {dictationPaused ? (
              <button
                type="button"
                onClick={() => {
                  resetSilenceTimer();
                  startSarvamVisuals();
                  startSpeechSession(activeLangMeta);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 text-[var(--fg-amber)] text-xs font-semibold cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Paused — Tap to Resume Listening</span>
              </button>
            ) : (
              /* Sarvam AI symmetrical center-weighted sound wave */
              <div className="flex-1 flex items-center justify-center gap-[2px] h-7 overflow-hidden">
                {sarvamBars.map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`w-[2px] min-h-[2px] rounded-full transition-all duration-75 ${
                      h > 18
                        ? 'bg-[var(--text-primary)]/90'
                        : 'bg-[var(--text-secondary)]/45'
                    }`}
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => stopSpeech(true)}
              title="Cancel dictation"
              aria-label="Cancel dictation"
              className="p-2 rounded-full text-[var(--text-secondary)] hover:text-rose-400 hover:bg-black/20 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => stopSpeech(false)}
              title="Done dictating (keep text)"
              aria-label="Finish dictation"
              className="w-9 h-9 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center shadow transition cursor-pointer shrink-0"
            >
              <Check className="w-4 h-4 stroke-[2.8]" />
            </button>
          </div>
        </div>
      ) : (
        /* MODE 3: Standard Auto-Growing WhatsApp Chat Input */
        <div className="flex items-end gap-1.5 sm:gap-2">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) selectValidatedAttachment(f);
              e.target.value = '';
            }}
          />
          <input
            ref={nativeAudioInputRef}
            type="file"
            accept="audio/*"
            capture="microphone"
            className="hidden"
            onChange={handleNativeAudioSelected}
          />

          <div ref={attachMenuRef} className="relative shrink-0">
            {showAttachMenu && (
              <div className="absolute bottom-12 left-0 z-30 w-52 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-header)] shadow-xl p-1.5 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowAttachMenu(false);
                    fileInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition cursor-pointer text-left"
                >
                  <Paperclip className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>Attach Image or File</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAttachMenu(false);
                    nativeAudioInputRef.current?.click();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-active)] transition cursor-pointer text-left"
                >
                  <Mic className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Phone Voice Recorder</span>
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowAttachMenu((v) => !v)}
              title="More options (Attach file or Phone voice recorder)"
              aria-label="More options"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                showAttachMenu
                  ? 'bg-emerald-500/20 text-[var(--fg-emerald)] rotate-45'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-active)]'
              }`}
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !isMobileTouchDevice()) {
                e.preventDefault();
                handleSendTextOrFile();
              }
            }}
            rows={1}
            placeholder={
              attachmentFile
                ? 'Add a caption (optional)...'
                : isFolder
                  ? `Save a link, reel, or note to ${projectName || 'folder'}…`
                  : `Add a task to ${projectName || 'project'}...`
            }
            className="flex-1 min-w-0 min-h-[40px] resize-none rounded-2xl px-3.5 sm:px-4 py-2 sm:py-2.5 bg-[var(--bg-input-field)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-emerald-500 leading-relaxed"
          />

          {speechSupported && (
            <button
              type="button"
              onClick={() => toggleDictation()}
              title="Dictate text task (Beta) — EN / Hinglish / Banglish"
              aria-label="Dictate text task (Beta)"
              className="w-10 h-10 rounded-full bg-[var(--bg-active)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex flex-col items-center justify-center gap-[1px] transition cursor-pointer shrink-0"
            >
              <AudioLines className="w-4 h-4 shrink-0" />
              <span className="text-[7px] font-bold uppercase tracking-wider leading-none text-[var(--text-secondary)] pointer-events-none">
                Beta
              </span>
            </button>
          )}

          {text.trim() || attachmentFile ? (
            <button
              type="button"
              onClick={handleSendTextOrFile}
              disabled={sending}
              title={isFolder ? 'Save item' : 'Send task'}
              aria-label={isFolder ? 'Save item' : 'Send task'}
              style={{ backgroundColor: accentColor, color: btnIconFg }}
              className="w-10 h-10 rounded-full hover:opacity-90 flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              <Send className="w-5 h-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={startLiveRecording}
              title="Record voice note"
              aria-label="Record voice note"
              style={{ backgroundColor: accentColor, color: btnIconFg }}
              className="w-10 h-10 rounded-full hover:opacity-90 flex items-center justify-center transition cursor-pointer shrink-0"
            >
              <Mic className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
