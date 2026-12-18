import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {loadCoverURL, musicNotePath} from '../music/cover-art.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

export function Cover({as: Tag = 'span', className = '', art, source, album = false, size = 240}) {
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    if (!art || !source) return;
    const controller = new AbortController();
    loadCoverURL(source, art, {album, size, signal: controller.signal}).then(url => {
      if (url && !controller.signal.aborted) setLoaded({url, art, source, album, size});
    }).catch(() => {});
    return () => controller.abort();
  }, [art, source, album, size]);
  const url = loaded?.art === art && loaded?.source === source && loaded?.album === album && loaded?.size === size ? loaded.url : null;
  const kind = url ? 'loaded' : art ? art.demoArt ?? 'placeholder' : 'empty';
  return <Tag className={`cover ${className}`} data-art={kind} aria-hidden="true">
    {url && <img src={url} alt="" referrerPolicy="no-referrer" draggable={false} />}
    {kind === 'placeholder' && <svg className="cover-placeholder" viewBox="0 0 48 48"><path d={musicNotePath} /></svg>}
  </Tag>;
}

export function Marquee({as: Tag = 'strong', children}) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const line = ref.current;
    function measure() {
      const distance = line.firstElementChild.scrollWidth - line.clientWidth;
      line.classList.toggle('lcd-marquee-moving', line.clientWidth > 0 && distance > 2 && !reducedMotion.matches);
      line.style.setProperty('--marquee-distance', `-${distance}px`);
      line.style.setProperty('--marquee-time', `${3000 + distance * 65}ms`);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(line);
    observer.observe(line.firstElementChild);
    reducedMotion.addEventListener('change', measure);
    measure();
    return () => {
      observer.disconnect();
      reducedMotion.removeEventListener('change', measure);
    };
  }, [children]);
  return <Tag ref={ref} className="lcd-marquee"><span>{children}</span></Tag>;
}
