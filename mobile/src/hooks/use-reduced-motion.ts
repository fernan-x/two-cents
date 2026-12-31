import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** The system's "reduce motion" setting. True until it is known, so nothing moves by surprise. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => {
      if (current) setReduced(on);
    });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => {
      current = false;
      listener.remove();
    };
  }, []);
  return reduced;
}
