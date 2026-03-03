import { useState, useEffect } from 'react';

export interface MemoryData {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

/**
 * Hook to track memory usage (Chrome only).
 */
export function useMemory(enabled = true) {
  const [memory, setMemory] = useState<MemoryData | null>(null);

  useEffect(() => {
    if (!enabled) {
      setMemory(null);
      return;
    }

    const p = window.performance as any;
    if (!p || !p.memory) return;

    const updateMemory = () => {
      setMemory({
        usedJSHeapSize: p.memory.usedJSHeapSize,
        totalJSHeapSize: p.memory.totalJSHeapSize,
        jsHeapSizeLimit: p.memory.jsHeapSizeLimit,
      });
    };

    updateMemory();
    const interval = setInterval(updateMemory, 2000); // Update every 2s

    return () => clearInterval(interval);
  }, [enabled]);

  return memory;
}
