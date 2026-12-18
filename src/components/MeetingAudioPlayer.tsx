import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  HardDrive,
} from 'lucide-react';
import { useI18n } from '../i18n';

interface Props {
  audioPath: string;
  fallbackDurationMs?: number;
  speakers?: Array<{ label: string; speaker: 'me' | 'other' }>;
  seekRequest?: { ms: number; seq: number } | null;
}

const SPEEDS = [1, 1.25, 1.5, 2, 0.75] as const;

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export const MeetingAudioPlayer: React.FC<Props> = ({
  audioPath,
  fallbackDurationMs = 0,
  speakers = [],
  seekRequest,
}) => {
  const { t } = useI18n();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(Math.max(0, fallbackDurationMs / 1000));
  const [speedIdx, setSpeedIdx] = useState(0);
  const [muted, setMuted] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const audioUrl = `mn-audio://local/${encodeURIComponent(audioPath)}`;
  const speed = SPEEDS[speedIdx];

  useEffect(() => {
    setPlaying(false);
    setCurrentSec(0);
    setDurationSec(Math.max(0, fallbackDurationMs / 1000));
    setLoadError(false);
  }, [audioPath, fallbackDurationMs]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!seekRequest || !audioRef.current || loadError) return;
    const targetSec = Math.max(0, seekRequest.ms / 1000);
    const el = audioRef.current;
    const applySeek = () => {
      const clamped = Number.isFinite(el.duration) && el.duration > 0 ? Math.min(el.duration, targetSec) : targetSec;
      el.currentTime = clamped;
      setCurrentSec(clamped);
      void el.play().catch(() => {
        // autoplay might be blocked if audio failed
      });
    };
    if (el.readyState >= 1) {
      applySeek();
    } else {
      el.addEventListener('loadedmetadata', applySeek, { once: true });
      el.load();
    }
  }, [seekRequest?.seq, loadError]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || loadError) return;
    if (el.paused) {
      void el.play().catch(() => setLoadError(true));
    } else {
      el.pause();
    }
  };

  const skipBy = (deltaSec: number) => {
    const el = audioRef.current;
    if (!el || loadError) return;
    const maxSec = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : durationSec;
    const next = Math.max(0, Math.min(maxSec || 0, el.currentTime + deltaSec));
    el.currentTime = next;
    setCurrentSec(next);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    setCurrentSec(next);
    if (audioRef.current) {
      audioRef.current.currentTime = next;
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const next = !muted;
    audioRef.current.muted = next;
    setMuted(next);
  };

  const cycleSpeed = () => {
    setSpeedIdx((prev) => (prev + 1) % SPEEDS.length);
  };

  const effectiveDuration = Math.max(durationSec, currentSec, 1);
  const progressPct = Math.min(100, Math.max(0, (currentSec / effectiveDuration) * 100));

  if (loadError) {
    return null;
  }

  return (
    <div className="settings-card px-4 py-3 space-y-2.5 bg-[var(--bg-card)]">
      <audio
        ref={audioRef}
        src={audioUrl}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDurationSec(d);
        }}
        onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={() => setLoadError(true)}
      />

      {/* Timeline Scrubber */}
      <div className="flex items-center gap-3">
        <span className="text-[11px] font-mono text-[var(--text-secondary)] w-11 shrink-0">
          {formatSec(currentSec)}
        </span>
        <div className="relative flex-1 flex items-center h-4">
          <div className="w-full h-1.5 rounded-full bg-[var(--bg-item-surface)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent-primary)] transition-[width] duration-75"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={effectiveDuration}
            step={0.1}
            value={Math.min(currentSec, effectiveDuration)}
            onChange={handleScrub}
            aria-label={t('audioPlayer.seek')}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
          <span
            className="pointer-events-none absolute w-3 h-3 rounded-full bg-[var(--accent-primary)] ring-2 ring-[var(--bg-card)] shadow-sm -translate-x-1/2"
            style={{ left: `${progressPct}%` }}
          />
        </div>
        <span className="text-[11px] font-mono text-[var(--text-tertiary)] w-11 text-right shrink-0">
          {formatSec(durationSec)}
        </span>
      </div>

      {/* Controls Row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        {/* Left: Local Audio Badge + Speaker Chips */}
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] text-[10.5px] font-medium shrink-0">
            <HardDrive className="w-3 h-3" />
            {t('audioPlayer.localBadge')}
          </span>
          {speakers.slice(0, 3).map((sp) => (
            <span
              key={sp.label}
              className="hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10.5px] font-medium truncate max-w-[76px]"
              style={{
                backgroundColor: sp.speaker === 'me' ? 'var(--badge-me-bg)' : 'var(--badge-other-bg)',
                color: sp.speaker === 'me' ? 'var(--badge-me-text)' : 'var(--badge-other-text)',
              }}
            >
              {sp.label}
            </span>
          ))}
        </div>

        {/* Center: -15s / Play-Pause / +15s */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => skipBy(-15)}
            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-mono transition-colors"
            title={t('audioPlayer.back15')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>15</span>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            className="w-8 h-8 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)] text-[var(--on-accent)] flex items-center justify-center shadow-sm transition-colors"
            title={playing ? t('detail.pause') : t('audioPlayer.play')}
          >
            {playing ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => skipBy(15)}
            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[11px] font-mono transition-colors"
            title={t('audioPlayer.forward15')}
          >
            <span>15</span>
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right: Speed + Mute */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleSpeed}
            className="px-2 py-1 rounded-lg bg-[var(--bg-input)] hover:bg-[var(--accent-soft)] border border-[var(--border-subtle)] text-[11px] font-mono font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
            title={t('audioPlayer.speed')}
          >
            {speed.toFixed(speed % 1 === 0 ? 1 : 2).replace(/0$/, '')}x
          </button>
          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-row-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            title={muted ? t('audioPlayer.unmute') : t('audioPlayer.mute')}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>
    </div>
  );
};
