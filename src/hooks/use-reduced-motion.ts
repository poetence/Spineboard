import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// The last value the OS reported, so screens mounted later start with the real setting instead
// of waiting a tick. Until the first answer, assume reduced: nothing animates before we know (and
// server rendering never animates).
let lastKnown = true;

// The OS "reduce motion" setting (prefers-reduced-motion on web), live.
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(lastKnown);
  useEffect(() => {
    let alive = true;
    const update = (value: boolean) => {
      lastKnown = value;
      if (alive) setReduced(value);
    };
    void AccessibilityInfo.isReduceMotionEnabled().then(update);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => {
      alive = false;
      subscription?.remove();
    };
  }, []);
  return reduced;
}
