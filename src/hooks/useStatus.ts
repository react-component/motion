import { useEvent, useSyncState } from '@rc-component/util';
import * as React from 'react';
import { useEffect, useRef } from 'react';
import type { CSSMotionProps } from '../CSSMotion';
import type {
  MotionEvent,
  MotionEventHandler,
  MotionPrepareEventHandler,
  MotionStatus,
  StepStatus,
} from '../interface';
import {
  STATUS_APPEAR,
  STATUS_ENTER,
  STATUS_LEAVE,
  STATUS_NONE,
  STEP_ACTIVE,
  STEP_PREPARE,
  STEP_PREPARED,
  STEP_START,
} from '../interface';
import useDomMotionEvents, { watchMotionCancel } from './useDomMotionEvents';
import useIsomorphicLayoutEffect from './useIsomorphicLayoutEffect';
import useStepQueue, { DoStep, isActive, SkipStep } from './useStepQueue';

export default function useStatus(
  supportMotion: boolean,
  visible: boolean,
  getElement: () => HTMLElement,
  {
    motionEnter = true,
    motionAppear = true,
    motionLeave = true,
    motionDeadline,
    motionLeaveImmediately,
    onAppearPrepare,
    onEnterPrepare,
    onLeavePrepare,
    onAppearStart,
    onEnterStart,
    onLeaveStart,
    onAppearActive,
    onEnterActive,
    onLeaveActive,
    onAppearEnd,
    onEnterEnd,
    onLeaveEnd,
    onVisibleChanged,
  }: CSSMotionProps,
): [
  status: () => MotionStatus,
  stepStatus: StepStatus,
  style: React.CSSProperties,
  visible: boolean,
  styleReady: 'NONE' | boolean,
] {
  // Used for outer render usage to avoid `visible: false & status: none` to render nothing
  const [asyncVisible, setAsyncVisible] = React.useState<boolean>();
  const [getStatus, setStatus] = useSyncState<MotionStatus>(STATUS_NONE);
  const [style, setStyle] = React.useState<
    [style: React.CSSProperties | undefined, step: StepStatus]
  >([null, null]);

  const currentStatus = getStatus();

  // This tracks the component instance, not whether its effects are connected.
  const mountedRef = useRef(false);
  const deadlineRef = useRef(null);

  // =========================== Dom Node ===========================
  const getDomElement = useEvent(getElement);

  // ========================== Motion End ==========================
  const activeRef = useRef(false);

  /**
   * Clean up status & style
   */
  function updateMotionEndStatus() {
    setStatus(STATUS_NONE);
    setStyle([null, null]);
  }

  const onInternalMotionEnd = useEvent(function (
    event: MotionEvent,
    source = event?.target,
  ) {
    const status = getStatus();
    // Do nothing since not in any transition status.
    // This may happen when `motionDeadline` trigger.
    if (status === STATUS_NONE) {
      return;
    }

    const element = getDomElement();
    if (event && !event.deadline && source !== element) {
      // event exists
      // not initiated by deadline
      // transitionEnd not fired by inner elements
      return;
    }

    const currentActive = activeRef.current;

    let canEnd: boolean | void;
    if (status === STATUS_APPEAR && currentActive) {
      canEnd = onAppearEnd?.(element, event);
    } else if (status === STATUS_ENTER && currentActive) {
      canEnd = onEnterEnd?.(element, event);
    } else if (status === STATUS_LEAVE && currentActive) {
      canEnd = onLeaveEnd?.(element, event);
    }

    // Only update status when `canEnd` and not destroyed
    if (currentActive && canEnd !== false) {
      updateMotionEndStatus();
    }
  });

  const [patchMotionEvents] = useDomMotionEvents(onInternalMotionEnd);

  // ============================= Step =============================
  const getEventHandlers = (targetStatus: MotionStatus) => {
    switch (targetStatus) {
      case STATUS_APPEAR:
        return {
          [STEP_PREPARE]: onAppearPrepare,
          [STEP_START]: onAppearStart,
          [STEP_ACTIVE]: onAppearActive,
        };

      case STATUS_ENTER:
        return {
          [STEP_PREPARE]: onEnterPrepare,
          [STEP_START]: onEnterStart,
          [STEP_ACTIVE]: onEnterActive,
        };

      case STATUS_LEAVE:
        return {
          [STEP_PREPARE]: onLeavePrepare,
          [STEP_START]: onLeaveStart,
          [STEP_ACTIVE]: onLeaveActive,
        };

      default:
        return {};
    }
  };

  const eventHandlers = React.useMemo<{
    [STEP_PREPARE]?: MotionPrepareEventHandler;
    [STEP_START]?: MotionEventHandler;
    [STEP_ACTIVE]?: MotionEventHandler;
  }>(() => getEventHandlers(currentStatus), [currentStatus]);

  const [startStep, step] = useStepQueue(
    currentStatus,
    !supportMotion,
    newStep => {
      // Only prepare step can be skip
      if (newStep === STEP_PREPARE) {
        const onPrepare = eventHandlers[STEP_PREPARE];
        if (!onPrepare) {
          return SkipStep;
        }

        return onPrepare(getDomElement());
      }

      // Rest step is sync update
      if (newStep in eventHandlers) {
        setStyle([
          eventHandlers[newStep]?.(getDomElement(), null) || null,
          newStep,
        ]);
      }

      if (newStep === STEP_ACTIVE && currentStatus !== STATUS_NONE) {
        // Patch events when motion needed
        patchMotionEvents(getDomElement());

        if (motionDeadline > 0) {
          clearTimeout(deadlineRef.current);
          deadlineRef.current = setTimeout(() => {
            onInternalMotionEnd({
              deadline: true,
            } as MotionEvent);
          }, motionDeadline);
        }
      }

      if (newStep === STEP_PREPARED) {
        updateMotionEndStatus();
      }

      return DoStep;
    },
  );

  const active = isActive(step);
  activeRef.current = active;

  const watchLeave =
    active &&
    currentStatus === STATUS_LEAVE &&
    !visible &&
    motionDeadline == null;
  useIsomorphicLayoutEffect(() => {
    if (!watchLeave) return;

    return watchMotionCancel(getDomElement(), onInternalMotionEnd);
  }, [watchLeave, getDomElement, onInternalMotionEnd]);

  // ============================ Status ============================
  const visibleRef = useRef<boolean | null>(null);
  const pendingVisibleChangeRef = useRef(false);

  // Update with new status
  useIsomorphicLayoutEffect(() => {
    // Activity and Suspense reconnect effects without creating a new instance.
    // Keep settled content intact. Restart interrupted motion on the same node
    // so its frame queue, end listeners and deadline can be connected again.
    if (mountedRef.current && visibleRef.current === visible) {
      if (getStatus() !== STATUS_NONE) {
        startStep();
      }
      return;
    }

    pendingVisibleChangeRef.current = true;
    setAsyncVisible(visible);

    const isMounted = mountedRef.current;
    mountedRef.current = true;

    // if (!supportMotion) {
    //   return;
    // }

    let nextStatus: MotionStatus;

    // Appear
    if (!isMounted && visible && motionAppear) {
      nextStatus = STATUS_APPEAR;
    }

    // Enter
    if (isMounted && visible && motionEnter) {
      nextStatus = STATUS_ENTER;
    }

    // Leave
    if (
      (isMounted && !visible && motionLeave) ||
      (!isMounted && motionLeaveImmediately && !visible && motionLeave)
    ) {
      nextStatus = STATUS_LEAVE;
    }

    const nextEventHandlers = getEventHandlers(nextStatus);

    // Update to next status
    if (nextStatus && (supportMotion || nextEventHandlers[STEP_PREPARE])) {
      setStatus(nextStatus);
      startStep();
    } else {
      // Set back in case no motion but prev status has prepare step
      setStatus(STATUS_NONE);
    }

    visibleRef.current = visible;
  }, [visible]);

  // ============================ Effect ============================
  // Reset when motion changed
  useEffect(() => {
    if (
      // Cancel appear
      (currentStatus === STATUS_APPEAR && !motionAppear) ||
      // Cancel enter
      (currentStatus === STATUS_ENTER && !motionEnter) ||
      // Cancel leave
      (currentStatus === STATUS_LEAVE && !motionLeave)
    ) {
      setStatus(STATUS_NONE);
    }
  }, [motionAppear, motionEnter, motionLeave]);

  useEffect(
    () => () => {
      clearTimeout(deadlineRef.current);
    },
    [],
  );

  // Trigger `onVisibleChanged`
  const firstMountChangeRef = React.useRef(false);
  useEffect(() => {
    // [visible & motion not end] => [!visible & motion end] still need trigger onVisibleChanged
    if (asyncVisible) {
      firstMountChangeRef.current = true;
    }

    // Consume each visibility transition once. Activity can reconnect this effect
    // without a new transition. Wait for the settled render to commit, and
    // check the live status in case an effect has already started another motion.
    if (
      pendingVisibleChangeRef.current &&
      asyncVisible !== undefined &&
      asyncVisible === visibleRef.current &&
      currentStatus === STATUS_NONE &&
      getStatus() === STATUS_NONE
    ) {
      pendingVisibleChangeRef.current = false;
      // Skip first render is invisible since it's nothing changed
      if (firstMountChangeRef.current || asyncVisible) {
        onVisibleChanged?.(asyncVisible);
      }
      firstMountChangeRef.current = true;
    }
  }, [asyncVisible, currentStatus, getStatus, onVisibleChanged]);

  // ============================ Styles ============================
  let mergedStyle = style[0];
  if (eventHandlers[STEP_PREPARE] && step === STEP_START) {
    mergedStyle = {
      transition: 'none',
      ...mergedStyle,
    };
  }

  const styleStep = style[1];

  return [
    getStatus,
    step,
    mergedStyle,
    asyncVisible ?? visible,

    // Appear Check
    !mountedRef.current &&
    currentStatus === STATUS_NONE &&
    supportMotion &&
    motionAppear
      ? 'NONE'
      : // Enter or Leave check
        step === STEP_START || step === STEP_ACTIVE
        ? styleStep === step
        : true,
  ];
}
