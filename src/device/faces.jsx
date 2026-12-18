import {wheelPlaneCorners} from '../player/wheel-input.js';

export function RearFace({hidden}) {
  return <div className="rear-face" hidden={hidden} aria-hidden="true">
    <div className="rear-finish" />
    <div className="rear-engraving" />
  </div>;
}

export function ClickWheel({wheelRef}) {
  return <div className="wheel" ref={wheelRef} aria-label="触控转盘">
    <button type="button" className="wheel-key menu" data-action="menu" aria-label="返回上一层，长按返回主菜单">MENU</button>
    <button type="button" className="wheel-key prev" data-action="prev" aria-label="上一首"><svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 1h2v10H2zm3 5 8-5v10zm8 0 8-5v10z"/></svg></button>
    <button type="button" className="wheel-key next" data-action="next" aria-label="下一首"><svg viewBox="0 0 24 12" aria-hidden="true"><path d="m3 1 8 5-8 5zm8 0 8 5-8 5zm9 0h2v10h-2z"/></svg></button>
    <button type="button" className="wheel-key play" data-action="play" aria-label="播放或暂停"><svg viewBox="0 0 24 12" aria-hidden="true"><path d="m3 1 9 5-9 5zm11 0h2v10h-2zm4 0h2v10h-2z"/></svg></button>
    {wheelPlaneCorners.map(([x, y]) => <span key={`${x}-${y}`} aria-hidden="true" className="wheel-plane-point"
      style={{left: `${x}%`, top: `${y}%`}} />)}
    <button type="button" className="wheel-key center" data-action="select" aria-label="确认，长按时打开选中歌曲的播放列表选项"></button>
  </div>;
}
