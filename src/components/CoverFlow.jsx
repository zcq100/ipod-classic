import {useRef, useState} from 'react';
import {albumName} from '../player/demo.js';
import {Cover} from './Cover.jsx';

export function CoverFlow({flow, source, player}) {
  const {albums, index, more, loading, error} = flow;
  const album = albums[index];
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const [drag, setDrag] = useState(null);

  function start(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    gesture.current = {id: event.pointerId, start: event.clientX, delta: 0};
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const state = gesture.current;
    if (state?.id !== event.pointerId) return;
    state.delta = event.clientX - state.start;
    if (Math.abs(state.delta) < 6 && !state.dragging) return;
    state.dragging = true;
    setDrag(Math.max(-30, Math.min(30, state.delta * .32)));
  }

  function finish(event) {
    const state = gesture.current;
    if (state?.id !== event.pointerId) return;
    gesture.current = null;
    suppressClick.current = state.dragging;
    setDrag(null);
    if (event.type !== 'pointerup' || Math.abs(state.delta) < 18) return;
    const steps = Math.min(3, Math.max(1, Math.round(Math.abs(state.delta) / (event.currentTarget.clientWidth * .38))));
    player.moveFlow(-Math.sign(state.delta) * steps);
  }

  const first = Math.max(0, index - 3);
  return <>
    <div className="flow-stage">
      <button type="button" className="flow-prev" aria-label="上一张专辑" disabled={index === 0} onClick={() => player.moveFlow(-1)}>‹</button>
      <button type="button" className="flow-select" disabled={!album && !error}
        aria-label={album ? '打开专辑 ' + albumName(album) : '重新读取专辑'}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onClick={event => {
          if (suppressClick.current && event.detail) { suppressClick.current = false; return; }
          player.selectFlow();
        }}>
        <span className={`flow-cards${drag !== null ? ' flow-dragging' : ''}`} style={{'--flow-drag': `${drag ?? 0}px`}} aria-hidden="true">
          {albums.slice(first, index + 4).map((card, i) => (
            <span key={first + i} className="flow-card" data-side={first + i - index}>
              <Cover art={card} source={source} album />
            </span>
          ))}
        </span>
      </button>
      <button type="button" className="flow-next" aria-label="下一张专辑" disabled={loading || index >= albums.length - 1 && !more}
        onClick={() => player.moveFlow(1)}>›</button>
    </div>
    <div className="flow-caption" aria-live="polite">
      <strong>{album ? albumName(album) : loading ? '正在读取…' : error ? '无法读取专辑' : '没有专辑'}</strong>
      <small>{error || (loading && album ? '正在读取…' : album?.artist || '')}</small>
    </div>
  </>;
}
