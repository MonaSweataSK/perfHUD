import { useState, useEffect } from 'react';

// --- Types for Layout Shift ---
// https://w3c.github.io/layout-instability/#sec-layout-shift
export interface LayoutShiftAttribution {
  node?: Node;
  previousRect: DOMRectReadOnly;
  currentRect: DOMRectReadOnly;
}

export interface LayoutShiftEntry extends PerformanceEntry {
  entryType: 'layout-shift';
  value: number;
  hadRecentInput: boolean;
  lastInputTime: DOMHighResTimeStamp;
  sources: LayoutShiftAttribution[];
}

// --- Types for Long Task ---
// https://w3c.github.io/longtasks/#sec-PerformanceLongTaskTiming
export interface TaskAttributionTiming extends PerformanceEntry {
  entryType: 'taskattribution';
  containerType: string;
  containerSrc: string;
  containerId: string;
  containerName: string;
}

export interface PerformanceLongTaskTiming extends PerformanceEntry {
  entryType: 'longtask';
  attribution: TaskAttributionTiming[];
}

// --- Normalized Types ---

export interface PerformanceMetricEntry {
  type: 'layout-shift' | 'long-task';
  value: number;
  name: string;
  startTime: number;
  duration: number;
  sources?: LayoutShiftAttribution[];
  attribution?: TaskAttributionTiming[];
  rawEntry: PerformanceEntry;
}

interface PerformanceStreamOptions {
  maxEntries?: number;
  enabled?: boolean;
}

/**
 * React hook that initializes PerformanceObservers to listen for 'layout-shift' and 'long-task' entries.
 */
export function usePerformanceStream({ 
  maxEntries = 100, 
  enabled = true 
}: PerformanceStreamOptions = {}) {
  const [metrics, setMetrics] = useState<PerformanceMetricEntry[]>([]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !window.PerformanceObserver) {
      return;
    }

    const addMetrics = (newEntries: PerformanceMetricEntry[]) => {
      setMetrics((prev) => {
        const combined = [...prev, ...newEntries];
        if (combined.length > maxEntries) {
          return combined.slice(combined.length - maxEntries);
        }
        return combined;
      });
    };

    // 1. Layout Shift Observer
    let layoutObserver: PerformanceObserver | null = null;
    try {
      layoutObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries() as LayoutShiftEntry[];
        const normalized = entries
          .filter((entry) => !entry.hadRecentInput) // Only unexpected shifts
          .map((entry) => ({
            type: 'layout-shift' as const,
            value: entry.value,
            name: entry.name,
            startTime: entry.startTime,
            duration: entry.duration,
            sources: entry.sources,
            rawEntry: entry,
          }));
        if (normalized.length > 0) addMetrics(normalized);
      });
      layoutObserver.observe({ type: 'layout-shift', buffered: true });
    } catch (e) {
      console.error('perfHUD: Failed to observe layout-shift', e);
    }

    // 2. Long Task Observer
    let longTaskObserver: PerformanceObserver | null = null;
    try {
      longTaskObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries() as PerformanceLongTaskTiming[];
        const normalized = entries.map((entry) => ({
          type: 'long-task' as const,
          value: entry.duration,
          name: entry.name,
          startTime: entry.startTime,
          duration: entry.duration,
          attribution: entry.attribution,
          rawEntry: entry,
        }));
        if (normalized.length > 0) addMetrics(normalized);
      });
      longTaskObserver.observe({ type: 'long-task', buffered: true });
    } catch (e) {
      console.error('perfHUD: Failed to observe long-task', e);
    }

    return () => {
      layoutObserver?.disconnect();
      longTaskObserver?.disconnect();
    };
  }, [enabled, maxEntries]);

  return metrics;
}
