import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {albumName} from '../player/demo.js';
import {Cover, Marquee, reducedMotion} from './Cover.jsx';
import {previewPaths} from './preview-icons.js';

function Preview({row, track, active, source, loadAlbums, exiting}) {
  const [rotation, setRotation] = useState(null);
  const kind = row?.preview ?? 'music';
  const library = kind === 'library' && !exiting;
  useEffect(() => {
    if (!library) return;
    let cancelled = false;
    let timer, index = 0;
    loadAlbums(source, 0).then(albums => {
      if (cancelled || !albums.length) return;
      const withArt = albums.filter(album => album.coverArt || album.demoArt !== undefined);
      const covers = (withArt.length ? withArt : albums).slice(0, 12);
      function roll() {
        if (!document.hidden || index === 0) {
          setRotation({album: covers[index], source});
          index = (index + 1) % covers.length;
        }
        if (!reducedMotion.matches && covers.length > 1) timer = setTimeout(roll, 3700);
      }
      roll();
    }).catch(() => {});
    return () => { cancelled = true; clearTimeout(timer); };
  }, [library, loadAlbums, source]);

  const floating = kind === 'library' && rotation?.source === source && Boolean(rotation?.album);
  const album = floating ? rotation.album : row?.album;
  const art = album || (kind === 'track' && track);
  const item = art ? {key: `cover-${art.id}-${Boolean(album)}-${floating}`, art, album: Boolean(album), floating,
    current: !album && active, title: album ? albumName(art) : art.title || '未知歌曲'} : {key: kind, kind};
  const old = useRef(item);
  const [previous, setPrevious] = useState(null);
  const frame = useRef(null);
  useLayoutEffect(() => {
    const before = old.current;
    old.current = item;
    if (before.key === item.key || exiting || reducedMotion.matches) {
      setPrevious(null);
      return;
    }
    setPrevious(before);
    const ms = item.floating ? 550 : item.art ? 190 : 360;
    const animation = frame.current.animate([{opacity: 0}, {opacity: 1}], {duration: ms, easing: 'ease-out'});
    animation.onfinish = () => setPrevious(null);
    return () => animation.cancel();
  }, [item.key, exiting]);

  function slide(entry, ref) {
    return <div key={entry.key} ref={ref} className={`preview-slide${entry.floating ? ' preview-floating' : ''}${entry.current ? ' preview-current' : ''}`}>
      {entry.art ? <>
        <Cover as="div" className="preview-cover" art={entry.art} source={source} album={entry.album} />
        {!entry.floating && <Marquee as="small">{entry.title}</Marquee>}
      </> : <svg viewBox="0 0 48 48"><path d={previewPaths[entry.kind] ?? previewPaths.music} fillRule="evenodd" /></svg>}
    </div>;
  }

  return <div className="lcd-preview" aria-hidden="true">
    {previous && previous.key !== item.key && slide(previous)}{slide(item, frame)}
  </div>;
}

export function MenuRows({view, player, exiting}) {
  const {page, selection, client, track, activeAudio} = view;
  const listRef = useRef(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.children[selection];
    if (!row || exiting) return;
    if (list.contains(document.activeElement) && row !== document.activeElement) row.focus({preventScroll: true});
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    const bottom = row.offsetTop + row.offsetHeight;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }, [selection, page.rows, exiting]);

  if (!page.rows?.length) return null;
  return <>
    <div className="lcd-menu-list" ref={listRef}>
      {page.rows.map(({label, hint = '›'}, index) => <button key={index} type="button"
        className={`row${index === selection ? ' active' : ''}`} tabIndex={index === selection ? 0 : -1}
        aria-current={index === selection ? 'true' : undefined}
        onClick={() => player.selectRow(index)} onFocus={() => player.setSelection(index)}>
        <span className="row-label">{label}</span><span className="row-hint" aria-hidden={hint !== '开' && hint !== '关' ? true : undefined}>{hint}</span>
      </button>)}
    </div>
    {page.split && <Preview row={page.rows[selection]} track={track} active={activeAudio} source={client}
      loadAlbums={player.loadAlbums} exiting={exiting} />}
  </>;
}

export function SearchForm({query, search, exiting}) {
  const input = useRef(null);
  useLayoutEffect(() => { if (!exiting) input.current?.focus({preventScroll: true}); }, [exiting]);
  return <form className="search" onSubmit={event => { event.preventDefault(); search(input.current.value); }}>
    <input ref={input} type="search" placeholder="搜索音乐" aria-label="搜索音乐" defaultValue={query} />
    <button>搜索</button>
  </form>;
}

export function PlaylistForm({song, saveList, exiting}) {
  const input = useRef(null);
  const [error, setError] = useState('');
  useLayoutEffect(() => { if (!exiting) input.current?.focus({preventScroll: true}); }, [exiting]);
  return <>
    <form className="search" onSubmit={event => {
      event.preventDefault();
      try { saveList(input.current.value); }
      catch (error) { setError(error.message); }
    }}>
      <input ref={input} placeholder="列表名称" aria-label="播放列表名称" required maxLength={48} />
      <button>保存</button>
    </form>
    <p className="empty" role="status">{error || (song ? '保存后将加入当前歌曲。' : '播放列表保存在此浏览器。')}</p>
  </>;
}
