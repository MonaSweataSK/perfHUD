import { useState, useEffect } from 'react';

export interface INPEntry {
  name: string;
  duration: number;
  startTime: number;
}

/**
 * Hook to track Interaction to Next Paint (INP).
 * This listens for long interactions and reports the worst one (approximate).
 */
export function useINP(enabled = true) {
  const [inp, setInp] = useState<number>(0);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.PerformanceObserver) {
      setInp(0);
      return;
    }

    const observer = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      
      let maxInteraction = 0;
      for (const entry of entries) {
        if (entry.entryType === 'event' && (entry as any).interactionId) {
          if (entry.duration > maxInteraction) {
            maxInteraction = entry.duration;
          }
        }
      }

      if (maxInteraction > 0) {
        setInp(prev => Math.max(prev, maxInteraction));
      }
    });

    try {
      // Need to use type: 'event' and durationThreshold for INP
      // @ts-ignore
      observer.observe({ type: 'event', durationThreshold: 0, buffered: true });
    } catch (e) {
      // Some browsers might not support 'event' or durationThreshold
      console.warn('perfHUD: INP monitoring (event entries) not fully supported');
    }

    return () => observer.disconnect();
  }, [enabled]);

  return inp;
}
