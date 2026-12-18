import {clickSound, prepareClicker} from './clicker.js';
import {makeWheelPlane, volumeWheelStep, wheelArc, wheelStep} from './wheel-input.js';

// 原生 PointerEvent 保留合并采样及触摸点击的兼容逻辑。
export function bindControls(wheel, player) {
  const {turnWheel, adjustVolume, showVolumeFor, wheelVolumePage, choosePlaylist, goHome, runAction} = player;
  const lifetime = new AbortController();
  const on = (target, name, callback, options) => {
    target.addEventListener(name, callback, {...options, signal: lifetime.signal});
  };
  const measureWheel = makeWheelPlane(wheel);
  let gesture;
  let recentVolumeTurn;
  let suppressClick = false;
  on(wheel, 'pointerdown', event => {
    if (gesture || !event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    prepareClicker();
    const button = event.target.closest('[data-action]');
    const action = button?.dataset.action;
    const project = action === 'select' ? null : measureWheel();
    const volumePage = project ? wheelVolumePage() : null;
    const remainder = volumePage && recentVolumeTurn?.page === volumePage &&
      performance.now() - recentVolumeTurn.time < 1250 ? recentVolumeTurn.remainder : 0;
    recentVolumeTurn = undefined;
    const x = event.clientX, y = event.clientY;
    const state = gesture = {id: event.pointerId, button, project, volumePage, point: project?.(x, y), turn: {remainder}, x, y};
    if (action === 'select') {
      state.hold = setTimeout(() => { state.held = choosePlaylist(); }, 550);
    } else if (action === 'menu') {
      state.hold = setTimeout(() => {
        state.held = goHome();
        if (state.held) clickSound('back');
      }, 550);
    }
  });
  function moveWheelGesture(event) {
    const state = gesture;
    if (!state || state.held || event.pointerId !== state.id) return;
    if (!state.moved) {
      const threshold = state.volumePage && event.pointerType === 'touch' ? (state.button ? 4 : 3) : 7;
      if (Math.hypot(event.clientX - state.x, event.clientY - state.y) < threshold) return;
      clearTimeout(state.hold);
      state.moved = true;
      if (event.type === 'pointermove') wheel.setPointerCapture(state.id);
    }
    if (!state.project || state.volumePage !== wheelVolumePage()) return;
    const samples = event.getCoalescedEvents?.();
    let steps = 0;
    for (const sample of samples?.length ? samples : [event]) {
      const point = state.project(sample.clientX, sample.clientY);
      const delta = wheelArc(state.point, point);
      state.point = point;
      state.turn = state.volumePage ? volumeWheelStep(state.turn, delta) : wheelStep(state.turn.remainder, delta, .26);
      steps += state.turn.steps;
    }
    if (state.volumePage && steps) adjustVolume(steps, 0);
    else if (steps) turnWheel(steps);
  }
  on(window, 'pointermove', moveWheelGesture);
  function endWheelGesture(event) {
    if (!gesture || (event.type !== 'blur' && gesture.id !== event.pointerId)) return;
    if (event.type === 'pointerup' && event.pointerType === 'touch' && gesture.volumePage) moveWheelGesture(event);
    const {button, held, moved, hold, volumePage, turn: {remainder}} = gesture;
    clearTimeout(hold);
    gesture = undefined;
    if (moved && volumePage && volumePage === wheelVolumePage()) {
      if (player.getSnapshot().showVolume) showVolumeFor(2500);
      if (event.type === 'pointerup' && remainder) {
        recentVolumeTurn = {page: volumePage, remainder, time: performance.now()};
      }
    }
    // 触屏拖动后，浏览器可能不给紧接着的轻触补发 click。
    const tapped = event.type === 'pointerup' && event.pointerType === 'touch' && !held && !moved && button &&
      document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-action]') === button;
    suppressClick = moved || held || tapped || event.type !== 'pointerup';
    if (tapped) runAction(button.dataset.action);
  }
  on(window, 'pointerup', endWheelGesture);
  on(window, 'pointercancel', endWheelGesture);
  on(window, 'blur', endWheelGesture);
  on(wheel, 'lostpointercapture', event => {
    if (event.target === wheel) endWheelGesture(event);
  });
  on(wheel, 'click', event => {
    if (suppressClick && (event.detail || event.pointerType === 'touch')) {
      suppressClick = false;
      return;
    }
    const key = event.target.closest('[data-action]');
    if (key) runAction(key.dataset.action);
  });
  on(wheel, 'wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    const delta = event.deltaY || event.deltaX;
    if (!delta) return;
    event.preventDefault();
    turnWheel(Math.sign(delta));
  }, {passive: false});
  on(document, 'keydown', event => {
    if (event.defaultPrevented || player.getSnapshot().connection.open || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input, textarea, select') && event.key !== 'Escape') return;
    if (event.key === 'Enter' && event.shiftKey && choosePlaylist()) {
      event.preventDefault();
      return;
    }
    if (event.target.closest('button, a') && ['Enter', ' '].includes(event.key)) return;
    const shortcuts = {
      ArrowDown: () => turnWheel(1), ArrowUp: () => turnWheel(-1),
      ArrowLeft: () => player.getSnapshot().page.flow ? turnWheel(-1) : runAction('prev'),
      ArrowRight: () => player.getSnapshot().page.flow ? turnWheel(1) : runAction('next'),
      Enter: () => runAction('select'), Escape: () => runAction('menu'), Home: goHome,
      ' ': () => runAction('play'),
    };
    if (shortcuts[event.key]) {
      event.preventDefault();
      shortcuts[event.key]();
    }
  });

  on(document, 'pointerdown', prepareClicker, {once: true});
  on(document, 'keydown', prepareClicker, {once: true});

  return () => {
    lifetime.abort();
    clearTimeout(gesture?.hold);
  };
}
