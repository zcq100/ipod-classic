import {Component, lazy, Suspense, useCallback, useEffect, useRef, useState} from 'react';
import {cameraDistance, deviceDimensions as dimensions, faceDepth, wheelRecess} from './dimensions.js';
import {ClickWheel, RearFace} from './faces.jsx';

const DeviceScene = lazy(() => import('./DeviceScene.jsx'));
const startupTimeout = 8000;
const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
const radians = value => value * Math.PI / 180;
const initial = {x: -6, y: -12};
const mm = value => `${100 * value / dimensions.width}cqw`;
const sizing = {
  '--case-aspect': `${dimensions.width} / ${dimensions.height}`,
  '--camera-distance': mm(cameraDistance), '--case-radius': mm(dimensions.cornerRadius),
  '--case-depth': mm(dimensions.depth), '--case-half-height': mm(dimensions.height / 2),
  '--face-depth': mm(faceDepth), '--lcd-width': mm(dimensions.lcdWidth), '--lcd-height': mm(dimensions.lcdHeight),
  '--lcd-top': mm(dimensions.lcdTop), '--lcd-bezel': mm(dimensions.lcdBezel), '--lcd-corner': mm(dimensions.lcdCorner),
  '--wheel-diameter': mm(dimensions.wheelDiameter), '--wheel-top': mm(dimensions.wheelTop),
  '--wheel-recess': mm(wheelRecess), '--center-diameter': `${100 * dimensions.centerDiameter / dimensions.wheelDiameter}%`,
};

function casingStyle({x, y}) {
  const facing = Math.cos(radians(x)) * Math.cos(radians(y));
  const yaw = Math.sin(radians(y)), pitch = Math.sin(radians(x));
  return {
    '--rx': `${x}deg`, '--ry': `${y}deg`, '--chrome-angle': `${115 + yaw * 65 + x}deg`,
    '--light-x': `${50 + yaw * 58}%`, '--light-y': `${22 - x * .65}%`,
    '--glass-angle': `${112 - 23 * pitch - 15 * yaw}deg`, '--glass-cut': `${61 - 63 * yaw + 19 * pitch}%`,
    '--glass-glint': .26 + (1 - clamp(facing, 0, 1)) * .22,
  };
}

const deviceStyle = {...sizing, ...casingStyle(initial)};
function visibleFace({x, y}) {
  const depth = Math.cos(radians(x)) * Math.cos(radians(y)) * cameraDistance;
  return depth > faceDepth ? 'front' : depth < -faceDepth ? 'rear' : 'edge';
}

class SceneBoundary extends Component {
  state = {failed: false};
  static getDerivedStateFromError() { return {failed: true}; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function DeviceView({wheelRef, children}) {
  const deviceRef = useRef(null);
  const viewportRef = useRef(null);
  const gesture = useRef(null);
  const angles = useRef(initial);
  const frame = useRef(0);
  const [rotation] = useState(() => ({angles: initial, listeners: new Set()}));
  const [face, setFace] = useState('front');
  const [dragging, setDragging] = useState(false);
  const [finish, setFinish] = useState('silver');
  const [display, setDisplay] = useState('loading');
  const abandonScene = useRef(false);
  const [cssOnly, setCSSOnly] = useState(false);
  const loading = display === 'loading';
  const rendered = display === 'sdr' || display === 'hdr';
  const reportDisplay = useCallback(mode => {
    if (!abandonScene.current) setDisplay(mode);
  }, []);
  const fallBackToCSS = useCallback(() => {
    abandonScene.current = true;
    setCSSOnly(true);
    setDisplay('css');
  }, []);

  // 两个渲染层读取同一帧的角度，拖动不需要重新渲染播放器 JSX。
  function applyRotation() {
    frame.current = 0;
    rotation.angles = angles.current;
    for (const [key, value] of Object.entries(casingStyle(rotation.angles))) deviceRef.current.style.setProperty(key, value);
    setFace(visibleFace(rotation.angles));
    for (const listener of rotation.listeners) listener();
  }

  useEffect(() => {
    function cancelDrag() {
      const state = gesture.current;
      if (!state) return;
      gesture.current = null;
      if (state.node.hasPointerCapture(state.id)) state.node.releasePointerCapture(state.id);
      setDragging(false);
    }
    window.addEventListener('blur', cancelDrag);
    return () => {
      cancelAnimationFrame(frame.current);
      window.removeEventListener('blur', cancelDrag);
    };
  }, []);

  useEffect(() => {
    if (!loading) return;
    // 超时后本次页面继续使用 CSS，避免迟到的 3D 又触发一次换壳。
    const timer = setTimeout(fallBackToCSS, startupTimeout);
    return () => clearTimeout(timer);
  }, [fallBackToCSS, loading]);

  useEffect(() => {
    const visual = window.visualViewport;
    const viewport = viewportRef.current;
    if (!visual) return;
    let updateFrame = 0;
    function fitMagnifiedView() {
      updateFrame = 0;
      const magnified = visual.scale > 1.01;
      viewport.toggleAttribute('data-magnified', magnified);
      if (!magnified) return;
      // 双指缩放不改变布局视口；单独将机身限制在用户当前能看到的区域。
      viewport.style.setProperty('--zoom-left', `${visual.offsetLeft}px`);
      viewport.style.setProperty('--zoom-top', `${visual.offsetTop}px`);
      viewport.style.setProperty('--zoom-width', `${visual.width}px`);
      viewport.style.setProperty('--zoom-height', `${visual.height}px`);
    }
    function scheduleFit() {
      if (!updateFrame) updateFrame = requestAnimationFrame(fitMagnifiedView);
    }
    fitMagnifiedView();
    visual.addEventListener('resize', scheduleFit);
    visual.addEventListener('scroll', scheduleFit);
    return () => {
      cancelAnimationFrame(updateFrame);
      visual.removeEventListener('resize', scheduleFit);
      visual.removeEventListener('scroll', scheduleFit);
    };
  }, []);

  function pointerDown(event) {
    if (loading || gesture.current || !event.isPrimary || event.button !== 0 || event.target.closest('.wheel, .screen')) return;
    const node = event.currentTarget;
    node.setPointerCapture(event.pointerId);
    gesture.current = {node, id: event.pointerId, x: event.clientX, y: event.clientY, threshold: event.pointerType === 'touch' ? 5 : 0};
    setDragging(true);
  }

  function pointerMove(event) {
    const state = gesture.current;
    if (event.pointerId !== state?.id) return;
    const dx = event.clientX - state.x, dy = event.clientY - state.y;
    if (!state.dragging && Math.hypot(dx, dy) <= state.threshold) return;
    state.dragging = true;
    state.x = event.clientX;
    state.y = event.clientY;
    angles.current = {x: clamp(angles.current.x - dy * .48, -75, 75), y: (angles.current.y + dx * .85) % 360};
    if (!frame.current) frame.current = requestAnimationFrame(applyRotation);
  }

  function endDrag(event) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
  }

  function rotateWithKeys(event) {
    if (loading || event.target !== event.currentTarget || !event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
    const next = {...angles.current};
    switch (event.key) {
      case 'ArrowLeft': next.y = (next.y - 15) % 360; break;
      case 'ArrowRight': next.y = (next.y + 15) % 360; break;
      case 'ArrowUp': next.x = clamp(next.x - 15, -75, 75); break;
      case 'ArrowDown': next.x = clamp(next.x + 15, -75, 75); break;
      default: return;
    }
    event.preventDefault();
    event.stopPropagation();
    angles.current = next;
    cancelAnimationFrame(frame.current);
    applyRotation();
  }

  const frontHidden = face !== 'front';

  return <section className="device-area" data-loading={loading || undefined} aria-label="3D 随身听">
    <div className="glow" aria-hidden="true">{Array.from({length: 8}, (_, i) => <span key={i} />)}</div>
    <div className="device-view">
      <div ref={viewportRef} className="device-viewport">
        <div ref={deviceRef} id="device" className={`device${rendered ? ' rendered' : ''}${dragging ? ' dragging' : ''}`}
          data-finish={finish} data-display-range={display} tabIndex={loading ? -1 : 0}
          aria-label="机身预览，拖动或按 Shift 加方向键旋转" style={deviceStyle}
          onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
          onLostPointerCapture={event => { if (event.target === event.currentTarget) endDrag(event); }} onKeyDown={rotateWithKeys}
          onContextMenu={event => { if (!event.target.closest('input, textarea')) event.preventDefault(); }}>
          {!cssOnly && <SceneBoundary onFailure={fallBackToCSS}>
            <Suspense fallback={null}>
              <DeviceScene rotation={rotation} finish={finish} deviceRef={deviceRef} onReady={reportDisplay} />
            </Suspense>
          </SceneBoundary>}
          {loading && <div className="device-loading" role="status">正在加载 iPod…</div>}
          <div className="device-drag-surface" aria-hidden="true" />
          <div className="device-faces" inert={loading}>
            {['left', 'right', 'top', 'bottom'].map(side => <div key={side} className={`fallback-side side-${side}`} />)}
            <RearFace hidden={face !== 'rear'} />
            <div className="front-face" hidden={frontHidden} inert={frontHidden}>
              <div className="shell" />
              {children}
              <ClickWheel wheelRef={wheelRef} />
            </div>
          </div>
        </div>
      </div>
      <div className="device-panel">
        <div className="finishes" role="group" aria-label="外观">
          {[['silver', '白色'], ['black', '黑色']].map(([value, label]) => (
            <button key={value} type="button" data-finish={value} aria-label={label} aria-pressed={finish === value}
              aria-controls="device" onClick={() => setFinish(value)}><span className="finish-swatch" aria-hidden="true" /></button>
          ))}
        </div>
      </div>
    </div>
  </section>;
}
