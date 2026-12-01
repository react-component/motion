/* eslint-disable react/no-render-return-value, react/prefer-stateless-function,
react/no-multi-comp, @typescript-eslint/no-implied-eval */
import { fireEvent, render } from '@testing-library/react';
import { clsx } from 'clsx';
import React from 'react';
import { act } from 'react-dom/test-utils';
import { genCSSMotion } from '../src/CSSMotion';
import type { CSSMotionListProps } from '../src/CSSMotionList';
import { genCSSMotionList } from '../src/CSSMotionList';

describe('CSSMotionList', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('diff should work', () => {
    function testMotion(
      CSSMotionList: React.ComponentType<CSSMotionListProps>,
      injectLeave?: (wrapper: HTMLElement) => void,
    ) {
      let leaveCalled = 0;
      function onLeaveEnd() {
        leaveCalled += 1;
      }

      const Demo = ({ keys }: { keys: string[] }) => (
        <CSSMotionList
          motionName="transition"
          keys={keys}
          onLeaveEnd={onLeaveEnd}
        >
          {({ key, style, className }) => (
            <div
              key={key}
              style={style}
              className={clsx('motion-box', className)}
            >
              {key}
            </div>
          )}
        </CSSMotionList>
      );

      const { container, rerender } = render(<Demo keys={['a', 'b']} />);

      function checkKeys(targetKeys: React.Key[]) {
        const nodeList = Array.from(
          container.querySelectorAll<HTMLDivElement>('.motion-box'),
        );
        const keys = nodeList.map(node => node.textContent);
        expect(keys).toEqual(targetKeys);
      }

      checkKeys(['a', 'b']);

      // Change to ['c', 'd']
      act(() => {
        jest.runAllTimers();
      });

      rerender(<Demo keys={['c', 'd']} />);
      act(() => {
        jest.runAllTimers();
      });

      // Inject leave event
      if (injectLeave) {
        act(() => {
          injectLeave(container);
        });
      }

      act(() => {
        jest.runAllTimers();
      });
      checkKeys(['c', 'd']);

      if (injectLeave) {
        expect(leaveCalled).toEqual(2);
      }
    }

    it('with motion support', () => {
      const CSSMotion = genCSSMotion({
        transitionSupport: true,
      });
      const CSSMotionList = genCSSMotionList(true, CSSMotion);
      testMotion(CSSMotionList, container => {
        const nodeList = Array.from(container.querySelectorAll('.motion-box'));
        nodeList.slice(0, 2).forEach(node => {
          fireEvent.transitionEnd(node);
        });
      });
    });

    it('without motion support', () => {
      const CSSMotionList = genCSSMotionList(false);
      testMotion(CSSMotionList);
    });
  });

  it('onVisibleChanged', () => {
    const onVisibleChanged = jest.fn();
    const onAllRemoved = jest.fn();
    const CSSMotionList = genCSSMotionList(false);

    const Demo = ({ keys }) => (
      <CSSMotionList
        motionName="transition"
        keys={keys}
        onVisibleChanged={onVisibleChanged}
        onAllRemoved={onAllRemoved}
      >
        {({ key, style, className }) => (
          <div
            key={key}
            style={style}
            className={clsx('motion-box', className)}
          >
            {key}
          </div>
        )}
      </CSSMotionList>
    );

    const { rerender } = render(<Demo keys={['a']} />);
    expect(onAllRemoved).not.toHaveBeenCalled();

    act(() => {
      jest.runAllTimers();
    });

    expect(onVisibleChanged).toHaveBeenCalledWith(true, { key: 'a' });
    onVisibleChanged.mockReset();
    expect(onAllRemoved).not.toHaveBeenCalled();

    // Remove
    rerender(<Demo keys={[]} />);
    act(() => {
      jest.runAllTimers();
    });

    expect(onVisibleChanged).toHaveBeenCalledWith(false, { key: 'a' });
    expect(onAllRemoved).toHaveBeenCalled();
  });

  it('should support index', () => {
    const CSSMotionList = genCSSMotionList(false);

    const Demo = ({ keys }) => (
      <CSSMotionList motionName="transition" keys={keys}>
        {({ key, style, className, index }) => (
          <div
            key={key}
            style={style}
            className={clsx('motion-box', className)}
          >
            {index}
          </div>
        )}
      </CSSMotionList>
    );

    const { container } = render(<Demo keys={['a', 'b', 'c']} />);
    expect(container.querySelectorAll('.motion-box')[0].textContent).toEqual(
      '0',
    );
    expect(container.querySelectorAll('.motion-box')[1].textContent).toEqual(
      '1',
    );
  });

  it('should forward onEnterPrepare, onLeavePrepare, and forceRender to CSSMotion without leaking to wrapper', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const onEnterPrepare = jest.fn();
    const onLeavePrepare = jest.fn();
    const CSSMotion = genCSSMotion({ transitionSupport: true });
    const CSSMotionList = genCSSMotionList(true, CSSMotion);

    const Demo = ({ keys }: { keys: string[] }) => (
      <CSSMotionList
        motionName="transition"
        keys={keys}
        forceRender
        onEnterPrepare={onEnterPrepare}
        onLeavePrepare={onLeavePrepare}
      >
        {({ key, style, className }) => (
          <div
            key={key}
            style={style}
            className={clsx('motion-box', className)}
          >
            {key}
          </div>
        )}
      </CSSMotionList>
    );

    const flush = async () => {
      for (let i = 0; i < 3; i += 1) {
        await act(async () => {
          jest.runAllTimers();
          await Promise.resolve();
        });
      }
    };

    const { container, rerender } = render(<Demo keys={['a']} />);
    await flush();
    act(() => {
      fireEvent.transitionEnd(container.querySelector('.motion-box'));
    });

    // Trigger leave -> onLeavePrepare should be called
    rerender(<Demo keys={[]} />);
    await flush();
    expect(onLeavePrepare).toHaveBeenCalledTimes(1);

    // Re-add while still leaving -> onEnterPrepare should be called
    rerender(<Demo keys={['a']} />);
    await flush();
    expect(onEnterPrepare).toHaveBeenCalledTimes(1);
    act(() => {
      fireEvent.transitionEnd(container.querySelector('.motion-box'));
    });

    // Leave to completion
    rerender(<Demo keys={[]} />);
    await flush();
    act(() => {
      fireEvent.transitionEnd(container.querySelector('.motion-box'));
    });
    await flush();
    expect(onLeavePrepare).toHaveBeenCalledTimes(2);

    // None of the motion props should leak to the wrapper div
    const propWarnings = errorSpy.mock.calls.filter(args =>
      String(args[0]).includes('React does not recognize'),
    );
    expect(propWarnings).toHaveLength(0);
    errorSpy.mockRestore();
  });
});
