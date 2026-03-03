import { useState, useEffect, useMemo } from 'react';
import { usePerformanceStream } from './usePerformanceStream';

/**
 * Hook to calculate Cumulative Layout Shift (CLS) based on session windows.
 * A session window is a period of layout shifts with a gap of <1s between shifts and a max duration of 5s.
 * https://web.dev/articles/cls#what_is_cls
 */
export function useCLS(enabled = true) {
  const metrics = usePerformanceStream({ enabled });
  const shifts = useMemo(() => metrics.filter(m => m.type === 'layout-shift'), [metrics]);

  const [clsScore, setClsScore] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setClsScore(0);
      return;
    }

    let maxScore = 0;
    let currScore = 0;
    let firstShiftTime = 0;
    let prevShiftTime = 0;

    for (const shift of shifts) {
      // If it's the first shift in a window or there's a gap > 1s or window duration > 5s
      if (
        !firstShiftTime ||
        shift.startTime - prevShiftTime > 1000 ||
        shift.startTime - firstShiftTime > 5000
      ) {
        firstShiftTime = shift.startTime;
        currScore = shift.value;
      } else {
        currScore += shift.value;
      }

      prevShiftTime = shift.startTime;

      if (currScore > maxScore) {
        maxScore = currScore;
      }
    }

    setClsScore(maxScore);
  }, [shifts, enabled]);

  return clsScore;
}
