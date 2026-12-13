"use client";

import { useCallback, useRef } from "react";

type AlertTone = "abertura" | "chamado" | "fechamento";

export function useAlertSound() {
  const audioCtxRef = useRef<AudioContext | null>(null);

  const playAlert = useCallback((tone: AlertTone = "chamado") => {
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

      const now = ctx.currentTime;
      const notes =
        tone === "abertura"
          ? [660, 880]
          : tone === "fechamento"
            ? [523.25, 659.25, 783.99]
            : [740, 740];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);

        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.12);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.13);
      });
    } catch {
      // Browser autoplay policy may block audio before first user gesture.
    }
  }, []);

  return { playAlert };
}
