import {useRef} from 'react';
import {albumName, formatTime} from '../player/demo.js';
import {Cover, Marquee} from './Cover.jsx';

function ArtworkButton({art, source, action, album = false, full = false}) {
  return <button type="button" className={`artwork-button${full ? ' artwork-full' : ''}`}
    onClick={action} aria-label={full ? '关闭专辑封面' : '放大专辑封面'}>
    <Cover art={art} source={source} album={album} size={full ? 640 : 240} />
  </button>;
}

function AlbumCaption({title, artist}) {
  return <div className="lcd-album-caption"><strong>{title}</strong>{artist && <small>{artist}</small>}</div>;
}

export function AlbumHeader({album, source, player}) {
  return <div className="lcd-album-header">
    <ArtworkButton art={album} source={source} album action={() => player.showArtwork(album)} />
    <AlbumCaption title={albumName(album)} artist={album.artist} />
  </div>;
}

function VolumeSlider({view, player}) {
  const dragging = useRef(false);
  const finish = () => {
    dragging.current = false;
    if (player.getSnapshot().showVolume) player.showVolumeFor(2500);
  };
  return <input className="lcd-volume" type="range" min="0" max="100" step="1" aria-label="音量"
    value={view.volume} disabled={view.volumeByDevice}
    onChange={event => player.setVolume(Number(event.currentTarget.value), dragging.current ? 0 : 2500)}
    onPointerDown={() => { dragging.current = true; player.pauseVolumeTimer(); }}
    onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} onBlur={finish} />;
}

export function Artwork({view, player}) {
  const {album} = view.page.artwork;
  const art = album ?? view.track;
  return <>
    <ArtworkButton art={art} source={view.client} album={Boolean(album)} full action={() => player.back()} />
    <AlbumCaption title={album ? albumName(album) : art?.album || art?.title || '专辑封面'} artist={art?.artist} />
    {!album && <div className="artwork-volume" hidden={!view.showVolume} style={{'--volume': `${view.volume}%`}}>
      <span className="artwork-volume-label" role="status">{view.volumeByDevice ? '请用设备音量键调节' : `音量 ${view.volume}%`}</span>
      <VolumeSlider view={view} player={player} />
    </div>}
  </>;
}

export function NowPlaying({view, player}) {
  const {track, client, trackIndex, queueLength, duration, position, canSeek, nowMode, rating, volume, volumeByDevice} = view;
  if (!track) return <p className="empty">按播放键随机播放，或从音乐库选一首歌。</p>;
  const [label, value] = {
    volume: volumeByDevice ? ['请用设备音量键调节', ''] : ['音量', `${volume}%`],
    scrub: ['', ''],
    shuffle: ['随机播放', view.shuffleMode ? '歌曲' : '关闭'],
    rating: ['评分', '★'.repeat(rating) + '☆'.repeat(5 - rating)],
  }[nowMode];
  const modeVisible = nowMode !== 'scrub' && (nowMode !== 'volume' || view.showVolume);
  const percent = duration ? Math.min(100, position / duration * 100) : 0;
  return <>
    <div className="now-grid">
      <ArtworkButton key={track.id} art={track} source={client} action={() => player.showArtwork()} />
      <div className="lcd-track-meta">
        <Marquee>{track.title || '未知歌曲'}</Marquee><small>{track.artist || '未知歌手'}</small>
        {track.album && <small className="lcd-album">{track.album}</small>}
        <small className="lcd-index">{trackIndex + 1} / {queueLength}</small>
      </div>
    </div>
    <div className="now-controls">
      <div className="progress" hidden={modeVisible}>
        <input type="range" className={`lcd-seek${nowMode === 'scrub' ? ' scrubbing' : ''}`}
          min="0" max={duration} step="0.1" value={Math.min(duration, Math.round(position * 10) / 10)}
          style={{'--position': `${percent.toFixed(1)}%`}} disabled={!canSeek}
          aria-label={nowMode === 'scrub' ? '拖移播放进度' : '播放进度'} onChange={event => player.seekTo(Number(event.currentTarget.value))} />
        <small className="lcd-times"><span>{formatTime(position)}</span><span>−{formatTime(Math.max(0, duration - position))}</span></small>
      </div>
      <div className="wheel-mode" hidden={!modeVisible} data-mode={nowMode} style={{'--volume': `${volume}%`}}>
        <strong className="mode-label">{label}</strong><span className="mode-value" role="status">{value}</span>
        <VolumeSlider view={view} player={player} />
      </div>
    </div>
  </>;
}
