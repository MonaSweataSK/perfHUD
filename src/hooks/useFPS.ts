import { useState, useEffect, useRef } from 'react';

export interface FPSData {
  current: number;
  history: number[];
}

/**
 * Hook to track frames per second (FPS).
 */
export function useFPS(historyLimit = 60, enabled = true): FPSData {
  const [fpsData, setFpsData] = useState<FPSData>({ current: 0, history: [] });
  const rafId = useRef<number | null>(null);
  const lastTime = useRef<number>(performance.now());
  const frames = useRef<number>(0);

  useEffect(() => {
    if (!enabled) {
      setFpsData({ current: 0, history: [] });
      return;
    }

    const tick = () => {
      const now = performance.now();
      frames.current++;

      if (now >= lastTime.current + 1000) {
        const currentFps = Math.round((frames.current * 1000) / (now - lastTime.current));
        
        setFpsData((prev) => {
          const newHistory = [...prev.history, currentFps].slice(-historyLimit);
          return {
            current: currentFps,
            history: newHistory,
          };
        });

        frames.current = 0;
        lastTime.current = now;
      }
      
      rafId.current = requestAnimationFrame(tick);
    };

    rafId.current = requestAnimationFrame(tick);

    return () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, [historyLimit, enabled]);

  return fpsData;
}
