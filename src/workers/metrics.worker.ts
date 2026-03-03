/**
 * metrics.worker.ts — Web Worker for offloading metric aggregation
 * 
 * Keeps the main thread free by computing:
 *  - CLS session-window scores
 *  - Long task aggregation summaries
 *  - INP p98 calculation
 * 
 * Usage: Post raw metric entries; receive computed aggregates.
 */

interface ShiftEntry {
  value: number;
  startTime: number;
  hadRecentInput: boolean;
}

interface LongTaskEntry {
  duration: number;
  startTime: number;
}

interface InteractionEntry {
  duration: number;
  interactionId: number;
}

interface WorkerMessage {
  type: 'compute-cls' | 'compute-longtask-summary' | 'compute-inp';
  payload: any;
}

interface CLSResult {
  type: 'cls-result';
  score: number;
  windowCount: number;
}

interface LongTaskSummaryResult {
  type: 'longtask-summary-result';
  count: number;
  totalDuration: number;
  avgDuration: number;
  maxDuration: number;
  p95Duration: number;
}

interface INPResult {
  type: 'inp-result';
  p98: number;
  worst: number;
  interactionCount: number;
}

// Session-window CLS calculation (mirrors useCLS logic)
function computeCLS(shifts: ShiftEntry[]): CLSResult {
  const unexpectedShifts = shifts.filter(s => !s.hadRecentInput);
  
  let maxScore = 0;
  let currScore = 0;
  let firstTime = 0;
  let prevTime = 0;
  let windowCount = 0;

  for (const shift of unexpectedShifts) {
    if (!firstTime || shift.startTime - prevTime > 1000 || shift.startTime - firstTime > 5000) {
      firstTime = shift.startTime;
      currScore = shift.value;
      windowCount++;
    } else {
      currScore += shift.value;
    }
    prevTime = shift.startTime;
    if (currScore > maxScore) maxScore = currScore;
  }

  return { type: 'cls-result', score: maxScore, windowCount };
}

// Long Task aggregation
function computeLongTaskSummary(tasks: LongTaskEntry[]): LongTaskSummaryResult {
  if (tasks.length === 0) {
    return { type: 'longtask-summary-result', count: 0, totalDuration: 0, avgDuration: 0, maxDuration: 0, p95Duration: 0 };
  }

  const durations = tasks.map(t => t.duration).sort((a, b) => a - b);
  const total = durations.reduce((sum, d) => sum + d, 0);
  const p95Index = Math.ceil(durations.length * 0.95) - 1;

  return {
    type: 'longtask-summary-result',
    count: tasks.length,
    totalDuration: total,
    avgDuration: total / tasks.length,
    maxDuration: durations[durations.length - 1],
    p95Duration: durations[p95Index],
  };
}

// INP p98 calculation
function computeINP(interactions: InteractionEntry[]): INPResult {
  if (interactions.length === 0) {
    return { type: 'inp-result', p98: 0, worst: 0, interactionCount: 0 };
  }

  // Group by interactionId, take max duration per interaction
  const interactionMap = new Map<number, number>();
  for (const entry of interactions) {
    const existing = interactionMap.get(entry.interactionId) || 0;
    if (entry.duration > existing) {
      interactionMap.set(entry.interactionId, entry.duration);
    }
  }

  const durations = Array.from(interactionMap.values()).sort((a, b) => a - b);
  const p98Index = Math.ceil(durations.length * 0.98) - 1;

  return {
    type: 'inp-result',
    p98: durations[Math.min(p98Index, durations.length - 1)],
    worst: durations[durations.length - 1],
    interactionCount: durations.length,
  };
}

// Worker message handler
self.onmessage = (e: MessageEvent<WorkerMessage>) => {
  const { type, payload } = e.data;

  switch (type) {
    case 'compute-cls':
      self.postMessage(computeCLS(payload));
      break;
    case 'compute-longtask-summary':
      self.postMessage(computeLongTaskSummary(payload));
      break;
    case 'compute-inp':
      self.postMessage(computeINP(payload));
      break;
  }
};
