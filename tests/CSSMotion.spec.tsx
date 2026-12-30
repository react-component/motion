/* eslint-disable
  react/no-render-return-value, max-classes-per-file,
  react/prefer-stateless-function, react/no-multi-comp
*/
import { act, fireEvent, render } from '@testing-library/react';
import { clsx } from 'clsx';
import React from 'react';
import ReactDOM from 'react-dom';
import type { CSSMotionProps } from '../src';
import { Provider } from '../src';
import RefCSSMotion, {
  genCSSMotion,
  type CSSMotionRef,
} from '../src/CSSMotion';

describe('CSSMotion', () => {
  const CSSMotion = genCSSMotion({
    transitionSupport: true,
  });

  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  describe('transition', () => {
    function onCollapse() {
      return { height: 0 };
    }
    function onExpand() {
      return { height: 100 };
    }

    const actionList: {
      name: string;
      props: CSSMotionProps;
      visibleQueue: boolean[];
      oriHeight: number;
      tgtHeight: number;
    }[] = [
      {
        name: 'appear',
        props: {
          motionAppear: true,
          onAppearStart: onCollapse,
          onAppearActive: onExpand,
        },
        visibleQueue: [true],
        oriHeight: 0,
        tgtHeight: 100,
      },
      {
        name: 'enter',
        props: {
          motionEnter: true,
          onEnterStart: onCollapse,
          onEnterActive: onExpand,
        },
        visibleQueue: [false, true],
        oriHeight: 0,
        tgtHeight: 100,
      },
      {
        name: 'leave',
        props: {
          motionLeave: true,
          onLeaveStart: onExpand,
          onLeaveActive: onCollapse,
        },
        visibleQueue: [true, false],
        oriHeight: 100,
        tgtHeight: 0,
      },
    ];

    actionList.forEach(
      ({ name, props, visibleQueue, oriHeight, tgtHeight }) => {
        const Demo = ({ visible }: { visible: boolean }) => {
          return (
            <CSSMotion
              motionName="transition"
              motionAppear={false}
              motionEnter={false}
              motionLeave={false}
              visible={visible}
              {...props}
            >
              {({ style, className, visible: motionVisible }) => {
                expect(motionVisible).toEqual(visible);
                return (
                  <div
                    style={style}
                    className={clsx('motion-box', className)}
                  />
                );
              }}
            </CSSMotion>
          );
        };

        it(name, () => {
          const nextVisible = visibleQueue[1];
          const { container, rerender } = render(
            <Demo visible={visibleQueue[0]} />,
          );

          function doStartTest() {
            const boxNode = container.querySelector('.motion-box');
            expect(boxNode).toHaveClass('transition');
            expect(boxNode).toHaveClass(`transition-${name}`);
            expect(boxNode).not.toHaveClass(`transition-${name}-active`);
            expect(boxNode).toHaveStyle({
              height: `${oriHeight}px`,
            });

            // Motion active
            act(() => {
              jest.runAllTimers();
            });

            const activeBoxNode = container.querySelector('.motion-box');
            expect(activeBoxNode).toHaveClass('transition');
            expect(activeBoxNode).toHaveClass(`transition-${name}`);
            expect(activeBoxNode).toHaveClass(`transition-${name}-active`);
            expect(activeBoxNode).toHaveStyle({
              height: `${tgtHeight}px`,
            });

            // Motion end
            fireEvent.transitionEnd(activeBoxNode);

            act(() => {
              jest.runAllTimers();
            });

            if (nextVisible === false) {
              expect(container.querySelector('.motion-box')).toBeFalsy();
            } else if (nextVisible !== undefined) {
              const finalBoxNode: HTMLElement =
                container.querySelector('.motion-box');
              expect(finalBoxNode).not.toHaveClass('transition');
              expect(finalBoxNode).not.toHaveClass(`transition-${name}`);
              expect(finalBoxNode).not.toHaveClass(`transition-${name}-active`);

              expect(finalBoxNode.style.cssText).toEqual('');
            }
          }

          // Delay for the visible finished
          if (nextVisible !== undefined) {
            rerender(<Demo visible={nextVisible} />);
            doStartTest();
          } else {
            doStartTest();
          }
        });
      },
    );

    it('leaveClassName should add to dom', () => {
      const genMotion = props => {
        const { visible, leavedClassName } = props;
        return (
          <CSSMotion
            motionName="transition"
            visible={visible}
            removeOnLeave={false}
            leavedClassName={leavedClassName}
          >
            {({ style, className }) => {
              return (
                <div style={style} className={clsx('motion-box', className)} />
              );
            }}
          </CSSMotion>
        );
      };
      const { container, rerender } = render(genMotion({ visible: false }));

      rerender(genMotion({ visible: true }));

      act(() => {
        jest.runAllTimers();
      });

      expect(container.querySelector('.motion-box')).toBeTruthy();
      rerender(genMotion({ visible: false, leavedClassName: 'removed' }));
      act(() => {
        jest.runAllTimers();
      });

      fireEvent.transitionEnd(container.querySelector('.motion-box'));
      act(() => {
        jest.runAllTimers();
      });

      expect(container.querySelector('.motion-box')).toHaveClass('removed');

      rerender(genMotion({ visible: true }));
      act(() => {
        jest.runAllTimers();
      });
      rerender(genMotion({ visible: false }));
      act(() => {
        jest.runAllTimers();
      });

      fireEvent.transitionEnd(container.querySelector('.motion-box'));
      expect(
        container.querySelector('.motion-box')?.classList.contains('removed'),
      ).toBeFalsy();
    });

    it('stop transition if config motion to false', () => {
      const genMotion = (props?: CSSMotionProps) => (
        <CSSMotion motionName="transition" visible {...props}>
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>
      );

      const { container, rerender } = render(genMotion());
      let boxNode = container.querySelector('.motion-box');
      expect(boxNode).toHaveClass('transition');
      expect(boxNode).toHaveClass('transition-appear');
      expect(boxNode).not.toHaveClass('transition-appear-active');

      rerender(genMotion({ motionAppear: false }));
      act(() => {
        jest.runAllTimers();
      });

      boxNode = container.querySelector('.motion-box');
      expect(boxNode).not.toHaveClass('transition');
      expect(boxNode).not.toHaveClass('transition-appear');
      expect(boxNode).not.toHaveClass('transition-appear-active');
    });

    it('quick switch should have correct status', async () => {
      const genMotion = (props?: CSSMotionProps) => (
        <CSSMotion motionName="transition" {...props}>
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>
      );

      const { container, rerender, unmount } = render(genMotion());

      rerender(genMotion({ visible: true }));
      act(() => {
        jest.runAllTimers();
      });

      rerender(genMotion({ visible: false }));
      act(() => {
        jest.runAllTimers();
      });

      let boxNode = container.querySelector('.motion-box');
      expect(boxNode).toHaveClass('transition');
      expect(boxNode).toHaveClass('transition-leave');
      expect(boxNode).toHaveClass('transition-leave-active');

      rerender(genMotion({ visible: true }));
      await Promise.resolve();
      rerender(genMotion({ visible: false }));

      act(() => {
        jest.runAllTimers();
      });

      boxNode = container.querySelector('.motion-box');
      expect(boxNode).toHaveClass('transition');
      expect(boxNode).toHaveClass('transition-leave');
      expect(boxNode).toHaveClass('transition-leave-active');

      unmount();
    });

    describe('deadline should work', () => {
      // NOTE: only test for not crash here
      // Since React 19 not support `findDOMNode` anymore
      // the func call will not get real DOM node
      function test(name: string, Component: React.ComponentType<any>) {
        it(name, () => {
          const onAppearEnd = jest.fn();
          render(
            <CSSMotion
              motionName="transition"
              motionDeadline={1000}
              onAppearEnd={onAppearEnd}
              visible
            >
              {({ style, className }, ref) => (
                <Component
                  ref={ref}
                  style={style}
                  className={clsx('motion-box', className)}
                />
              )}
            </CSSMotion>,
          );

          // Motion Active
          act(() => {
            jest.advanceTimersByTime(800);
          });

          expect(onAppearEnd).not.toHaveBeenCalled();
          act(() => {
            jest.runAllTimers();
          });
          expect(onAppearEnd).toHaveBeenCalled();
        });
      }

      test(
        'without ref',
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        React.forwardRef((props, ref) => {
          return <div {...props} />;
        }),
      );

      test(
        'FC with ref',
        React.forwardRef((props, ref: any) => <div {...props} ref={ref} />),
      );

      test(
        'FC but not dom ref',
        React.forwardRef((props, ref) => {
          React.useImperativeHandle(ref, () => ({}));
          return <div {...props} />;
        }),
      );

      it('not warning on StrictMode', () => {
        const onLeaveEnd = jest.fn();
        const errorSpy = jest.spyOn(console, 'error');

        const renderDemo = (visible: boolean) => (
          <React.StrictMode>
            <CSSMotion
              motionName="transition"
              motionDeadline={1000}
              onLeaveEnd={onLeaveEnd}
              visible={visible}
              motionAppear={false}
              motionLeave={true}
            >
              {({ style, className }) => (
                <div style={style} className={clsx('motion-box', className)} />
              )}
            </CSSMotion>
          </React.StrictMode>
        );

        const { rerender, container } = render(renderDemo(true));
        act(() => {
          jest.advanceTimersByTime(100000);
        });

        // Leave
        rerender(renderDemo(false));
        act(() => {
          jest.advanceTimersByTime(500);
        });

        // Motion end
        fireEvent.transitionEnd(
          container.querySelector('.transition-leave-active'),
        );
        act(() => {
          jest.advanceTimersByTime(100);
        });

        // Another timeout
        act(() => {
          jest.advanceTimersByTime(1000);
        });

        expect(onLeaveEnd).toHaveBeenCalledTimes(1);
        expect(errorSpy).not.toHaveBeenCalled();

        errorSpy.mockRestore();
      });
    });

    it('not crash when no children', () => {
      const { asFragment } = render(
        <CSSMotion motionName="transition" visible />,
      );
      expect(asFragment().firstChild).toMatchSnapshot();
    });
  });

  describe('cancelled leave', () => {
    function advance(ms = 100) {
      act(() => {
        jest.advanceTimersByTime(ms);
      });
    }

    function startLeave(props: CSSMotionProps = {}, root?: ShadowRoot) {
      const onVisibleChanged = jest.fn();
      const motion = (visible: boolean) => (
        <CSSMotion
          motionName="fade"
          motionAppear={false}
          visible={visible}
          onVisibleChanged={onVisibleChanged}
          {...props}
        >
          {({ className }, ref) => <div ref={ref} className={className} />}
        </CSSMotion>
      );
      const { container, rerender } = render(motion(true), { container: root });
      const panel = container.firstElementChild;
      panel.getAnimations = () => [];
      onVisibleChanged.mockClear();
      rerender(motion(false));
      advance();
      expect(panel).toHaveClass('fade-leave-active');
      return { panel, onVisibleChanged, reopen: () => rerender(motion(true)) };
    }

    it.each(['animationcancel', 'transitioncancel'])(
      'finishes leave after %s when no animations remain',
      type => {
        const { panel, onVisibleChanged } = startLeave();
        fireEvent(panel, new Event(type, { bubbles: true }));
        advance();
        expect(panel).not.toBeInTheDocument();
        expect(onVisibleChanged.mock.calls).toEqual([[false]]);
      },
    );

    it('ignores finished animations that still apply a fill effect', () => {
      const { panel, onVisibleChanged } = startLeave();
      panel.getAnimations = () => [{ playState: 'finished' } as Animation];
      fireEvent(panel, new Event('animationcancel'));
      advance();
      expect(panel).not.toBeInTheDocument();
      expect(onVisibleChanged.mock.calls).toEqual([[false]]);
    });

    it('waits for a replacement animation to finish', () => {
      const { panel, onVisibleChanged } = startLeave();
      fireEvent(panel, new Event('animationcancel'));
      panel.getAnimations = () => [
        { playState: 'finished' } as Animation,
        { playState: 'running' } as Animation,
      ];
      advance(1500);
      expect(panel).toBeInTheDocument();
      expect(onVisibleChanged).not.toHaveBeenCalled();

      panel.getAnimations = () => [];
      fireEvent.animationEnd(panel);
      expect(panel).not.toBeInTheDocument();
      expect(onVisibleChanged.mock.calls).toEqual([[false]]);
    });

    it('finishes leave in a shadow root with the original cancel event', () => {
      const { container: host } = render(null);
      const root = host.attachShadow({ mode: 'open' });
      const onLeaveEnd = jest.fn();
      const { panel, onVisibleChanged } = startLeave({ onLeaveEnd }, root);
      const event = new Event('transitioncancel', { bubbles: true });
      fireEvent(panel, event);
      advance();

      expect(panel).not.toBeInTheDocument();
      expect(onLeaveEnd).toHaveBeenCalledTimes(1);
      expect(onLeaveEnd.mock.calls[0][1]).toBe(event);
      expect(onVisibleChanged.mock.calls).toEqual([[false]]);
    });

    it('discards a pending cancellation when the panel reopens', () => {
      const { panel, onVisibleChanged, reopen } = startLeave();
      fireEvent(panel, new Event('transitioncancel'));
      reopen();
      advance();
      expect(panel).toHaveClass('fade-enter-active');
      expect(onVisibleChanged).not.toHaveBeenCalled();

      fireEvent.transitionEnd(panel);
      expect(panel).toBeInTheDocument();
      expect(onVisibleChanged.mock.calls).toEqual([[true]]);
    });

    it('ignores cancellations from children and pseudo-elements', () => {
      const { panel, onVisibleChanged } = startLeave();
      const child = panel.appendChild(document.createElement('span'));
      fireEvent(child, new Event('transitioncancel', { bubbles: true }));
      advance();
      const event = new Event('animationcancel');
      Object.assign(event, { pseudoElement: '::before' });
      fireEvent(panel, event);
      advance();
      expect(panel).toBeInTheDocument();
      expect(onVisibleChanged).not.toHaveBeenCalled();
    });

    it.each([0, 1000])(
      'respects an explicit motionDeadline of %i',
      motionDeadline => {
        const { panel, onVisibleChanged } = startLeave({ motionDeadline });
        fireEvent(panel, new Event('animationcancel'));
        advance();
        expect(panel).toHaveClass('fade-leave-active');
        expect(onVisibleChanged).not.toHaveBeenCalled();
      },
    );

    it('lets onLeaveEnd keep waiting after a cancellation', () => {
      const onLeaveEnd = jest.fn().mockReturnValueOnce(false);
      const { panel, onVisibleChanged } = startLeave({ onLeaveEnd });
      const event = new Event('transitioncancel');
      fireEvent(panel, event);
      advance();
      expect(onLeaveEnd).toHaveBeenCalledWith(panel, event);
      expect(panel).toBeInTheDocument();
      expect(onVisibleChanged).not.toHaveBeenCalled();

      fireEvent.transitionEnd(panel);
      expect(onVisibleChanged.mock.calls).toEqual([[false]]);
    });
  });

  describe('animation', () => {
    const actionList = [
      {
        name: 'appear',
        props: { motionAppear: true },
        visibleQueue: [true],
      },
      {
        name: 'enter',
        props: { motionEnter: true },
        visibleQueue: [false, true],
      },
      {
        name: 'leave',
        props: { motionLeave: true },
        visibleQueue: [true, false],
      },
    ];

    actionList.forEach(({ name, visibleQueue, props }) => {
      const Demo = ({ visible }: { visible: boolean }) => (
        <CSSMotion
          motionName="animation"
          motionAppear={false}
          motionEnter={false}
          motionLeave={false}
          visible={visible}
          {...props}
        >
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>
      );

      it(name, () => {
        const { container, rerender } = render(
          <Demo visible={visibleQueue[0]} />,
        );
        const nextVisible = visibleQueue[1];

        function doStartTest() {
          // Motion active
          act(() => {
            jest.runAllTimers();
          });

          const activeBoxNode = container.querySelector('.motion-box');
          expect(activeBoxNode).toHaveClass('animation');
          expect(activeBoxNode).toHaveClass(`animation-${name}`);
          expect(activeBoxNode).toHaveClass(`animation-${name}-active`);
        }

        // Delay for the visible finished
        if (nextVisible !== undefined) {
          rerender(<Demo visible={nextVisible} />);
          doStartTest();
        } else {
          doStartTest();
        }
      });
    });
  });

  it('not block motion when motion set delay', () => {
    const genMotion = (props?: CSSMotionProps) => (
      <CSSMotion visible {...props}>
        {({ style, className }) => (
          <div style={style} className={clsx('motion-box', className)} />
        )}
      </CSSMotion>
    );

    const { container, rerender } = render(genMotion());

    rerender(
      genMotion({
        motionName: 'animation',
        motionLeave: true,
        visible: false,
      }),
    );

    act(() => {
      jest.runAllTimers();
    });

    const activeBoxNode = container.querySelector('.motion-box');
    expect(activeBoxNode).toHaveClass(`animation-leave-active`);
  });

  it('styleReady returns NONE on first mount when status is STATUS_NONE', () => {
    const mockRender = jest.fn(() => null) as jest.Mock;
    (mockRender as any).mock.calls = [] as any;

    render(
      <CSSMotion visible motionAppear motionName="test">
        {mockRender}
      </CSSMotion>,
    );

    // First render (prepare stage)
    expect(mockRender.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        className: 'test-appear test-appear-prepare test',
      }),
    );
  });

  it('renders content on first mount when motionName is not provided but motionAppear is true', () => {
    const mockRender = jest.fn(() => <div>content</div>) as jest.Mock;
    (mockRender as any).mock.calls = [] as any;

    render(
      <CSSMotion visible motionAppear>
        {mockRender}
      </CSSMotion>,
    );

    // When motionName is not provided, styleReady should not be 'NONE',
    // so content should render immediately
    expect(mockRender).toHaveBeenCalled();
    expect(mockRender.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        visible: true,
      }),
    );
  });

  describe('immediately', () => {
    it('motionLeaveImmediately', async () => {
      const { container } = render(
        <CSSMotion
          motionName="transition"
          motionLeaveImmediately
          visible={false}
        >
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>,
      );

      const boxNode = container.querySelector('.motion-box');
      expect(boxNode).toHaveClass('transition');
      expect(boxNode).toHaveClass('transition-leave');
      expect(boxNode).not.toHaveClass('transition-leave-active');

      // Motion active
      await act(async () => {
        jest.runAllTimers();
        await Promise.resolve();
      });

      const activeBoxNode = container.querySelector('.motion-box');
      expect(activeBoxNode).toHaveClass('transition');
      expect(activeBoxNode).toHaveClass('transition-leave');
      expect(activeBoxNode).toHaveClass('transition-leave-active');
    });
  });

  it('no motion name but appear', () => {
    const { container } = render(
      <CSSMotion
        visible
        motionAppear
        onAppearPrepare={() => new Promise(() => {})}
      >
        {({ style, className }) => (
          <div style={style} className={clsx('motion-box', className)} />
        )}
      </CSSMotion>,
    );

    act(() => {
      jest.runAllTimers();
    });

    // Not any other className
    expect(container.querySelector('.motion-box').className).toEqual(
      'motion-box',
    );
  });

  it('MotionProvider to disable motion', () => {
    const onAppearPrepare = jest.fn();
    const onAppearStart = jest.fn();

    const Demo = ({
      motion,
      visible,
    }: {
      motion?: boolean;
      visible?: boolean;
    }) => (
      <Provider motion={motion}>
        <CSSMotion
          motionName="test"
          visible={visible}
          removeOnLeave={false}
          leavedClassName="hidden"
          motionAppear
          onAppearPrepare={onAppearPrepare}
          onAppearStart={onAppearStart}
        >
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>
      </Provider>
    );

    const { container, rerender } = render(<Demo motion={false} visible />);
    expect(container.querySelector('.motion-box')).toBeTruthy();

    act(() => {
      jest.runAllTimers();
    });

    expect(onAppearPrepare).toHaveBeenCalled();
    expect(onAppearStart).not.toHaveBeenCalled();

    // hide immediately since motion is disabled
    rerender(<Demo motion={false} visible={false} />);

    expect(container.querySelector('.hidden')).toBeTruthy();
  });

  it('no transition', () => {
    const NoCSSTransition = genCSSMotion({
      transitionSupport: false,
    });

    const { container } = render(
      <NoCSSTransition motionName="transition">
        {({ style, className }) => (
          <div style={style} className={clsx('motion-box', className)} />
        )}
      </NoCSSTransition>,
    );

    const boxNode = container.querySelector('.motion-box');
    expect(boxNode).not.toHaveClass('transition');
    expect(boxNode).not.toHaveClass('transition-appear');
    expect(boxNode).not.toHaveClass('transition-appear-active');
  });

  it('forwardRef', () => {
    const domRef = React.createRef<CSSMotionRef>();
    render(
      <RefCSSMotion motionName="transition" ref={domRef}>
        {({ style, className }, ref) => (
          <div
            ref={ref}
            style={style}
            className={clsx('motion-box', className)}
          />
        )}
      </RefCSSMotion>,
    );

    expect(domRef.current.nativeElement instanceof HTMLElement).toBeTruthy();
  });

  it("onMotionEnd shouldn't be fired by inner element", () => {
    const onLeaveEnd = jest.fn();

    const genMotion = (props?: CSSMotionProps) => (
      <CSSMotion
        visible
        motionName="bamboo"
        onLeaveEnd={onLeaveEnd}
        removeOnLeave={false}
        {...props}
      >
        {(_, ref) => (
          <div className="outer-block" ref={ref}>
            <div className="inner-block" />
          </div>
        )}
      </CSSMotion>
    );
    const { container, rerender } = render(genMotion());

    function resetLeave() {
      rerender(genMotion({ visible: true }));
      act(() => {
        jest.runAllTimers();
      });

      rerender(genMotion({ visible: false }));
      act(() => {
        jest.runAllTimers();
      });
    }

    // Outer
    resetLeave();
    fireEvent.transitionEnd(container.querySelector('.outer-block'));
    expect(onLeaveEnd).toHaveBeenCalledTimes(1);

    // Outer
    resetLeave();
    fireEvent.transitionEnd(container.querySelector('.outer-block'));
    expect(onLeaveEnd).toHaveBeenCalledTimes(2);

    // Inner
    resetLeave();
    fireEvent.transitionEnd(container.querySelector('.inner-block'));
    expect(onLeaveEnd).toHaveBeenCalledTimes(2);
  });

  it('switch dom should work', () => {
    const onLeaveEnd = jest.fn();

    const genMotion = (Component: any, visible: boolean) => (
      <CSSMotion
        visible={visible}
        onLeaveEnd={onLeaveEnd}
        motionDeadline={233}
        motionName="bamboo"
      >
        {({ style, className }) => (
          <Component style={style} className={clsx('motion-box', className)} />
        )}
      </CSSMotion>
    );

    const { rerender } = render(genMotion('div', true));

    // Active
    act(() => {
      jest.runAllTimers();
    });

    // Hide
    rerender(genMotion('p', false));

    // Active
    act(() => {
      jest.runAllTimers();
    });

    // Deadline
    act(() => {
      jest.runAllTimers();
    });

    expect(onLeaveEnd).toHaveBeenCalled();
  });

  it('prepare should block motion start', async () => {
    let lockResolve: Function;
    const onAppearPrepare = jest.fn(
      () =>
        new Promise(resolve => {
          lockResolve = resolve;
        }),
    );

    const { container } = render(
      <CSSMotion visible motionName="bamboo" onAppearPrepare={onAppearPrepare}>
        {({ style, className }) => (
          <div style={style} className={clsx('motion-box', className)} />
        )}
      </CSSMotion>,
    );

    act(() => {
      jest.runAllTimers();
    });

    // Locked
    expect(container.querySelector('.motion-box')).toHaveClass(
      'bamboo-appear-prepare',
    );

    // Release
    await act(async () => {
      lockResolve();
      await Promise.resolve();
    });

    act(() => {
      jest.runAllTimers();
    });

    expect(container.querySelector('.motion-box')).not.toHaveClass(
      'bamboo-appear-prepare',
    );
  });

  it('forceRender', () => {
    const genMotion = (props?: CSSMotionProps) => (
      <CSSMotion forceRender motionName="bamboo" visible={false} {...props}>
        {({ style, className }) => (
          <div style={style} className={clsx('motion-box', className)} />
        )}
      </CSSMotion>
    );

    const { container, rerender } = render(genMotion());

    expect(container.querySelector('.motion-box')).toHaveStyle({
      display: 'none',
    });

    // Reset should hide
    rerender(genMotion({ forceRender: false }));
    expect(container.querySelector('.motion-box')).toBeFalsy();
  });

  it('render null on first when removeOnLeave is false', () => {
    const genMotion = (props?: CSSMotionProps) => (
      <CSSMotion
        motionName="bamboo"
        removeOnLeave={false}
        leavedClassName="removed"
        visible={false}
        {...props}
      >
        {({ style, className }) => (
          <div style={style} className={clsx('motion-box', className)} />
        )}
      </CSSMotion>
    );

    const { container, rerender } = render(genMotion());

    expect(container.querySelector('.motion-box')).toBeFalsy();

    // Visible
    rerender(genMotion({ visible: true }));
    act(() => {
      jest.runAllTimers();
    });
    expect(container.querySelector('.motion-box')).toBeTruthy();

    // Hide again
    rerender(genMotion({ visible: false }));
    act(() => {
      jest.runAllTimers();
    });

    fireEvent.transitionEnd(container.querySelector('.motion-box'));
    act(() => {
      jest.runAllTimers();
    });

    expect(container.querySelector('.motion-box')).toBeTruthy();
    expect(container.querySelector('.motion-box')).toHaveClass('removed');
  });

  describe('strict mode', () => {
    let hasFindDOMNode = false;
    let originalFindDOMNode: unknown;

    beforeEach(() => {
      hasFindDOMNode = 'findDOMNode' in ReactDOM;
      originalFindDOMNode = (ReactDOM as any).findDOMNode;

      if (!('findDOMNode' in ReactDOM)) {
        Object.defineProperty(ReactDOM, 'findDOMNode', {
          value: jest.fn(),
          writable: true,
          configurable: true,
        });
      }
      jest.spyOn(ReactDOM, 'findDOMNode');
    });

    afterEach(() => {
      jest.restoreAllMocks();

      if (hasFindDOMNode) {
        Object.defineProperty(ReactDOM, 'findDOMNode', {
          value: originalFindDOMNode,
          writable: true,
          configurable: true,
        });
      } else {
        delete (ReactDOM as any).findDOMNode;
      }
    });

    it('not crash when no refs are passed', () => {
      const Div = () => <div />;
      const cssMotionRef = React.createRef<CSSMotionRef>();
      render(
        <CSSMotion motionName="transition" visible ref={cssMotionRef}>
          {() => <Div />}
        </CSSMotion>,
      );

      act(() => {
        jest.runAllTimers();
      });

      expect(cssMotionRef.current.nativeElement).toBeFalsy();
      expect(ReactDOM.findDOMNode).not.toHaveBeenCalled();
    });

    it('does not call findDOMNode when ref is passed internally', () => {
      render(
        <CSSMotion motionName="transition" visible>
          {(props, ref) => <div ref={ref} />}
        </CSSMotion>,
      );

      act(() => {
        jest.runAllTimers();
      });

      expect(ReactDOM.findDOMNode).not.toHaveBeenCalled();
    });

    it('support nativeElement of ref', () => {
      const domRef = React.createRef<CSSMotionRef>();
      const Div = React.forwardRef<
        {
          nativeElement: HTMLDivElement;
        },
        object
      >((props, ref) => {
        const divRef = React.useRef<HTMLDivElement>(null);

        React.useImperativeHandle(ref, () => ({
          nativeElement: divRef.current!,
        }));

        return <div {...props} ref={divRef} className="bamboo" />;
      });

      const { container } = render(
        <CSSMotion motionName="transition" visible ref={domRef}>
          {() => <Div />}
        </CSSMotion>,
      );

      act(() => {
        jest.runAllTimers();
      });

      expect(domRef.current.nativeElement).toBe(
        container.querySelector('.bamboo'),
      );
      expect(ReactDOM.findDOMNode).not.toHaveBeenCalled();
    });

    it('does not call findDOMNode when refs are forwarded and assigned', () => {
      const domRef = React.createRef<CSSMotionRef>();

      render(
        <CSSMotion motionName="transition" visible ref={domRef}>
          {(props, ref) => <div ref={ref} />}
        </CSSMotion>,
      );

      act(() => {
        jest.runAllTimers();
      });

      expect(ReactDOM.findDOMNode).not.toHaveBeenCalled();
    });

    it('supports existing child refs for motion end', () => {
      const motionRef = React.createRef<CSSMotionRef>();
      const childRef = React.createRef<HTMLDivElement>();

      const Demo = ({ visible }: { visible: boolean }) => (
        <CSSMotion
          motionName="transition"
          motionAppear={false}
          visible={visible}
          ref={motionRef}
        >
          {({ style, className }) => (
            <div
              ref={childRef}
              style={style}
              className={clsx('motion-box', className)}
            />
          )}
        </CSSMotion>
      );

      const { container, rerender } = render(<Demo visible />);

      act(() => {
        jest.runAllTimers();
      });

      expect(motionRef.current.nativeElement).toBe(childRef.current);

      rerender(<Demo visible={false} />);

      act(() => {
        jest.runAllTimers();
      });

      fireEvent.transitionEnd(childRef.current!);

      act(() => {
        jest.runAllTimers();
      });

      expect(container.querySelector('.motion-box')).toBeFalsy();
      expect(ReactDOM.findDOMNode).not.toHaveBeenCalled();
    });
  });

  describe('onVisibleChanged', () => {
    it('visible', () => {
      const onVisibleChanged = jest.fn();

      const { unmount } = render(
        <CSSMotion
          motionName="transition"
          motionAppear={false}
          motionEnter={false}
          motionLeave={false}
          visible
          onVisibleChanged={onVisibleChanged}
        >
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>,
      );

      expect(onVisibleChanged).toHaveBeenCalled();

      unmount();
    });

    it('!visible', () => {
      const onVisibleChanged = jest.fn();

      const { unmount } = render(
        <CSSMotion
          motionName="transition"
          motionAppear={false}
          motionEnter={false}
          motionLeave={false}
          visible={false}
          onVisibleChanged={onVisibleChanged}
        >
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>,
      );

      expect(onVisibleChanged).not.toHaveBeenCalled();

      unmount();
    });

    it('removes the node before notifying a new callback when leave is disabled', () => {
      const motion = (props: CSSMotionProps) => (
        <CSSMotion motionName="transition" motionAppear={false} {...props}>
          {({ className }, ref) => (
            <div className={className} ref={ref} data-testid="panel" />
          )}
        </CSSMotion>
      );

      const { queryByTestId, rerender } = render(motion({ visible: true }));
      rerender(motion({ visible: false }));
      act(() => {
        jest.runAllTimers();
      });
      expect(queryByTestId('panel')).toHaveClass('transition-leave-active');

      const onVisibleChanged = jest.fn(() => {
        expect(queryByTestId('panel')).toBeNull();
      });
      rerender(
        motion({ visible: false, motionLeave: false, onVisibleChanged }),
      );

      expect(onVisibleChanged).toHaveBeenCalledTimes(1);
      expect(onVisibleChanged).toHaveBeenCalledWith(false);
    });

    it('fast visible to !visible', () => {
      const onVisibleChanged = jest.fn();

      const Demo = ({ visible }: { visible: boolean }) => (
        <CSSMotion
          motionName="transition"
          motionAppear
          motionEnter
          motionLeave
          visible={visible}
          onVisibleChanged={onVisibleChanged}
        >
          {({ style, className }) => (
            <div style={style} className={clsx('motion-box', className)} />
          )}
        </CSSMotion>
      );

      const { unmount, rerender, container } = render(<Demo visible />);
      rerender(<Demo visible={false} />);
      act(() => {
        jest.runAllTimers();
      });

      fireEvent.animationEnd(container.querySelector('.motion-box'));

      expect(onVisibleChanged).toHaveBeenCalledTimes(1);
      expect(onVisibleChanged).toHaveBeenCalledWith(false);

      unmount();
    });
  });
});
