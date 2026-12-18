import {useLayoutEffect, useRef, useState} from 'react';
import {version} from '../../package.json';
import {clickSound} from '../player/clicker.js';
import {reducedMotion} from './Cover.jsx';
import {CoverFlow} from './CoverFlow.jsx';
import {MenuRows, PlaylistForm, SearchForm} from './Menu.jsx';
import {AlbumHeader, Artwork, NowPlaying} from './NowPlaying.jsx';

function About() {
  return <dl className="lcd-about">
    {[['名称', 'Pocket Stereo'], ['软件版本', `v${version}`], ['机型', 'iPod classic'], ['容量', '160 GB']].map(([label, value]) => (
      <div key={label} className="lcd-about-row"><dt>{label}</dt><dd>{value}</dd></div>
    ))}
  </dl>;
}

function ScreenPage({view, player, exiting, elementRef}) {
  const {page} = view;
  const className = [
    'screen-content', exiting && 'lcd-exit', page.split && page.rows?.length && 'lcd-split',
    page.now && 'lcd-playing', page.flow && 'lcd-flow', page.artwork && 'lcd-artwork',
  ].filter(Boolean).join(' ');
  let content;
  if (page.playlistForm) content = <PlaylistForm song={page.playlistForm.song} saveList={player.saveList} exiting={exiting} />;
  else if (page.about) content = <About />;
  else if (page.now) content = <NowPlaying view={view} player={player} />;
  else if (page.flow) content = <CoverFlow flow={page.flow} source={view.client} player={player} />;
  else if (page.artwork) content = <Artwork view={view} player={player} />;
  else content = <>
    {page.album && <AlbumHeader album={page.album} source={view.client} player={player} />}
    {page.search && <SearchForm query={page.query} search={player.search} exiting={exiting} />}
    {page.message && <p className="empty">{page.message}</p>}
    <MenuRows view={view} player={player} exiting={exiting} />
  </>;
  return <div ref={elementRef} className={className} inert={exiting} aria-hidden={exiting || undefined}>
    {content}
  </div>;
}

function slide(node, from, to) {
  return node.animate([{transform: `translateX(${from}%)`}, {transform: `translateX(${to}%)`}], {
    duration: 220, easing: 'cubic-bezier(.24,.66,.27,1)',
  });
}

export function Screen({view, player}) {
  const incoming = useRef(null), outgoing = useRef(null);
  const [finished, setFinished] = useState(null);
  const transition = view.transition;
  const active = transition && finished !== transition.id && !reducedMotion.matches;
  useLayoutEffect(() => {
    if (!active) return;
    const next = incoming.current, old = outgoing.current;
    const wasFlow = old.classList.contains('lcd-flow');
    const isFlow = next.classList.contains('lcd-flow');
    const split = wasFlow ? next : old;
    const animations = [];
    if (wasFlow !== isFlow && split.classList.contains('lcd-split')) {
      if (wasFlow) next.classList.add('lcd-over');
      split.classList.add('lcd-split-moving');
      animations.push(slide(split.querySelector('.lcd-menu-list'), wasFlow ? -100 : 0, wasFlow ? 0 : -100),
        slide(split.querySelector('.lcd-preview'), wasFlow ? 100 : 0, wasFlow ? 0 : 100));
    } else if (transition.direction > 0) {
      next.classList.add('lcd-over');
      animations.push(slide(next, 100, 0));
    } else animations.push(slide(old, 0, 100));
    const finish = () => setFinished(transition.id);
    const preference = () => { if (reducedMotion.matches) finish(); };
    animations[0].onfinish = finish;
    reducedMotion.addEventListener('change', preference);
    return () => {
      next.classList.remove('lcd-over');
      split.classList.remove('lcd-split-moving');
      for (const animation of animations) animation.cancel();
      reducedMotion.removeEventListener('change', preference);
    };
  }, [active, transition]);

  return <section className="screen" aria-label="播放器屏幕" onClickCapture={event => {
    if (event.target.closest('button:not(.flow-prev, .flow-next)') && event.isTrusted) clickSound('confirm');
  }}>
    <div className="screen-top">
      <strong id="screen-title">{view.page.title}</strong>
      <span id="lcd-transport" aria-hidden="true">{view.activeAudio ? view.paused ? 'Ⅱ' : '▶' : ''}</span>
      <span className="lcd-battery" aria-hidden="true" />
    </div>
    {active && <ScreenPage key={transition.outgoing.page.key} view={transition.outgoing} player={player} exiting elementRef={outgoing} />}
    <ScreenPage key={view.page.key} view={view} player={player} exiting={false} elementRef={incoming} />
  </section>;
}
