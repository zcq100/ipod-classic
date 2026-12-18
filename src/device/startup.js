// 先给 CSS 机身一次独立的绘制机会，再把可选的 3D 工作交给空闲时段。
export function afterPaintAndIdle(task, timeout = 600) {
  let frame = 0;
  let cancelIdle = () => {};
  frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      if (typeof requestIdleCallback === 'function') {
        const idle = requestIdleCallback(task, {timeout});
        cancelIdle = () => cancelIdleCallback(idle);
      } else {
        const timer = setTimeout(task, 0);
        cancelIdle = () => clearTimeout(timer);
      }
    });
  });
  return () => { cancelAnimationFrame(frame); cancelIdle(); };
}
