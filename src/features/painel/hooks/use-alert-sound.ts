"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type AlertTone = "abertura" | "chamado" | "fechamento";

const VOLUME_STORAGE_KEY = "comandax_alert_volume";

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

export function useAlertSound() {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [volume, setVolumeState] = useState<number>(1);
  const volumeRef = useRef<number>(1);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(VOLUME_STORAGE_KEY);
      if (saved !== null) {
        const parsed = clampVolume(Number(saved));
        volumeRef.current = parsed;
        setVolumeState(parsed);
      }
    } catch {
      // Ignore storage errors in private browsing mode.
    }
  }, []);

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = clampVolume(nextVolume);
    volumeRef.current = clamped;
    setVolumeState(clamped);
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const playAlert = useCallback(
    (tone: AlertTone = "chamado", overrideVolume?: number) => {
      const effectiveVolume =
        typeof overrideVolume === "number"
          ? clampVolume(overrideVolume)
          : volumeRef.current;

      if (effectiveVolume <= 0) return;

      try {
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioContextCtor) return;

        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContextCtor();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === "suspended") {
          void ctx.resume();
        }

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(effectiveVolume, ctx.currentTime);
        masterGain.connect(ctx.destination);

        const now = ctx.currentTime;
        // 3 toques harmônicos de campainha (880Hz -> 1174Hz -> 1318Hz) com alto poder de projeção
        const sequence =
          tone === "fechamento"
            ? [880, 1046.5, 1318]
            : [880, 1174, 1318];

        sequence.forEach((freq, idx) => {
          const startAt = now + idx * 0.16;
          const duration = idx === sequence.length - 1 ? 0.28 : 0.17;

          const triOsc = ctx.createOscillator();
          const sineOsc = ctx.createOscillator();
          const triGain = ctx.createGain();
          const sineGain = ctx.createGain();

          triOsc.type = "triangle";
          triOsc.frequency.setValueAtTime(freq, startAt);

          sineOsc.type = "sine";
          sineOsc.frequency.setValueAtTime(freq * 2, startAt);

          // Envelope limpo com ataque rápido e ganho alto calibrado para salão/balcão
          triGain.gain.setValueAtTime(0.001, startAt);
          triGain.gain.exponentialRampToValueAtTime(0.55, startAt + 0.015);
          triGain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

          sineGain.gain.setValueAtTime(0.001, startAt);
          sineGain.gain.exponentialRampToValueAtTime(0.28, startAt + 0.012);
          sineGain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);

          triOsc.connect(triGain);
          sineOsc.connect(sineGain);
          triGain.connect(masterGain);
          sineGain.connect(masterGain);

          triOsc.start(startAt);
          sineOsc.start(startAt);
          triOsc.stop(startAt + duration + 0.02);
          sineOsc.stop(startAt + duration + 0.02);
        });
      } catch {
        // Browser autoplay policy may block audio before first user gesture.
      }
    },
    []
  );

  return { playAlert, volume, setVolume };
}
