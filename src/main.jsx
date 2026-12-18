import {useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {Cover} from './components/Cover.jsx';
import {Header} from './components/Header.jsx';
import {Screen} from './components/Screen.jsx';
import {defaultSource} from './config.js';
import {DeviceView} from './device/DeviceView.jsx';
import {bindControls} from './player/controls.js';
import {createPlayer} from './player/player.js';
import './styles/stage.css';
import './styles/lcd.css';

function ConnectionDialog({player, connection}) {
  const ref = useRef(null);
  const form = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (connection.open && !dialog.open) dialog.showModal();
    if (!connection.open && dialog.open) {
      form.current.elements.password.value = '';
      dialog.close();
    }
  }, [connection.open]);

  return <dialog ref={ref} aria-labelledby="connection-title" onCancel={event => { event.preventDefault(); player.closeConnection(); }}>
    <form ref={form} onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      player.connect(fields.get('server'), fields.get('username'), fields.get('password'));
    }}>
      <div className="dialog-head"><h2 id="connection-title">音乐源</h2>
        <button type="button" aria-label="关闭" onClick={player.closeConnection}>×</button>
      </div>
      <p>连接 Subsonic、Navidrome 或兼容服务。连接信息仅保留在当前页面会话的内存中。</p>
      <label>服务器地址<input name="server" type="url" placeholder="https://music.example.com" defaultValue={defaultSource.server} required /></label>
      <label>用户名<input name="username" autoComplete="username" defaultValue={defaultSource.username} required /></label>
      <label>密码<input name="password" type="password" autoComplete="current-password" required /></label>
      <p className="form-status" role="status">{connection.status}</p>
      <div className="dialog-actions">
        <button type="button" onClick={player.useDemo}>使用内置试听</button>
        <button id="connect-button" type="submit" disabled={connection.pending}>连接</button>
      </div>
    </form>
  </dialog>;
}

function App() {
  const [player] = useState(createPlayer);
  const view = useSyncExternalStore(player.subscribe, player.getSnapshot);
  const audio = useRef(null), wheel = useRef(null);
  useEffect(() => player.start(audio.current), [player]);
  useEffect(() => bindControls(wheel.current, player), [player]);
  useLayoutEffect(() => {
    document.body.classList.toggle('music-playing', view.ringPlaying);
    return () => document.body.classList.remove('music-playing');
  }, [view.ringPlaying]);

  const {track, client, activeAudio, paused} = view;
  return <>
    <Header source={view.source} />
    <main className="layout">
      <section className="intro">
        <h1>iPod classic</h1>
        <p className="mode" lang="en">7th Generation　160 GB</p>
        <div className="stage-card">
          <Cover as="div" art={track} source={client} />
          <div className="track-meta">
            <span>{client ? activeAudio ? '当前曲目' : '音乐库' : '内置试听'}</span>
            <strong>{track?.title || '选择一首歌曲'}</strong>
            {track?.artist && <span>{track.artist}</span>}
          </div>
          <button className="round" type="button" aria-label={paused ? '播放' : '暂停'} onClick={player.toggle}>{paused ? '▶' : 'Ⅱ'}</button>
        </div>
      </section>
      <DeviceView wheelRef={wheel}><Screen view={view} player={player} /></DeviceView>
    </main>
    <ConnectionDialog player={player} connection={view.connection} />
    <audio ref={audio} preload="metadata" />
    <div className="visually-hidden" role="status" aria-atomic="true">{view.announcement}</div>
  </>;
}

if (navigator.userAgentData?.platform === 'Android' || /Android\b/i.test(navigator.userAgent)) {
  document.body.classList.add('android-stage');
}
createRoot(document.getElementById('root')).render(<App />);
