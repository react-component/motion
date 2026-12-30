import { raf } from '@rc-component/util';
import * as React from 'react';
import { useRef } from 'react';

import type { MotionEvent } from '../interface';
import { animationEndName, transitionEndName } from '../util/motion';

export function watchMotionCancel(
  element: HTMLElement,
  onInternalMotionEnd: (event: MotionEvent) => void,
) {
  if (!element?.getAnimations) return;

  let frame: number;
  function onCancel(event: MotionEvent) {
    if (event.target !== element || event.pseudoElement) return;

    // A style change can cancel one motion and start another on the same node.
    raf.cancel(frame);
    frame = raf(() => {
      if (!element.getAnimations().length) {
        onInternalMotionEnd(event);
      }
    });
  }

  element.addEventListener('animationcancel', onCancel);
  element.addEventListener('transitioncancel', onCancel);
  return () => {
    raf.cancel(frame);
    element.removeEventListener('animationcancel', onCancel);
    element.removeEventListener('transitioncancel', onCancel);
  };
}

export default (
  onInternalMotionEnd: (event: MotionEvent) => void,
): [
  (element: HTMLElement | null) => void,
  (element: HTMLElement | null) => void,
] => {
  const cacheElementRef = useRef<HTMLElement | null>(null);

  // Remove events
  function removeMotionEvents(element: HTMLElement | null) {
    if (element) {
      element.removeEventListener(transitionEndName, onInternalMotionEnd);
      element.removeEventListener(animationEndName, onInternalMotionEnd);
    }
  }

  // Patch events
  function patchMotionEvents(element: HTMLElement | null) {
    if (cacheElementRef.current && cacheElementRef.current !== element) {
      removeMotionEvents(cacheElementRef.current);
    }

    if (element && element !== cacheElementRef.current) {
      element.addEventListener(transitionEndName, onInternalMotionEnd);
      element.addEventListener(animationEndName, onInternalMotionEnd);

      // Save as cache in case dom removed trigger by `motionDeadline`
      cacheElementRef.current = element;
    }
  }

  // Clean up when removed
  React.useEffect(
    () => () => {
      removeMotionEvents(cacheElementRef.current);
      cacheElementRef.current = null;
    },
    [],
  );

  return [patchMotionEvents, removeMotionEvents];
};
