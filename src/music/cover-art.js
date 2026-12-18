export const musicNotePath = 'M18 10 39 5v23.5c0 3.7-3.4 6.5-7.7 6.5-3.2 0-5.3-1.6-5.3-4 0-3.6 3.6-6.2 7.6-6.2.5 0 1 .03 1.4.12V14l-13 3.1v17.4c0 3.7-3.4 6.5-7.7 6.5C11.1 41 9 39.4 9 37c0-3.6 3.6-6.2 7.6-6.2.5 0 1 .03 1.4.12Z';

const albumCovers = new WeakMap();

function albumCache(source) {
  if (!albumCovers.has(source)) albumCovers.set(source, new Map());
  return albumCovers.get(source);
}

function cacheCover(cache, id, cover) {
  cache.set(id, cover);
  if (cache.size > 120) cache.delete(cache.keys().next().value);
}

export function rememberAlbumCover(source, album) {
  if (source && album?.id && album.coverArt) {
    cacheCover(albumCache(source), album.id, Promise.resolve(album.coverArt));
  }
}

function lookupAlbumCover(source, id) {
  const cache = albumCache(source);
  if (!cache.has(id)) {
    const cover = source.request('getAlbum', {id}).then(({album}) => album?.coverArt).catch(() => {
      if (cache.get(id) === cover) cache.delete(id);
    });
    cacheCover(cache, id, cover);
  }
  return cache.get(id);
}

export async function loadCoverURL(source, art, {album, size, signal}) {
  if (!source || !art || art.demoArt !== undefined) return null;
  const tried = new Set();
  async function decode(id) {
    if (!id || tried.has(id) || signal.aborted) return null;
    tried.add(id);
    const url = source.url('getCoverArt', {id, size});
    const image = new Image();
    image.referrerPolicy = 'no-referrer';
    image.src = url;
    try { await image.decode(); }
    catch { return null; }
    return signal.aborted ? null : url;
  }
  const found = await decode(art.coverArt) || await decode(art.albumCoverArt);
  if (found || signal.aborted) return found;
  const albumId = album ? art.id : art.albumId;
  return albumId ? decode(await lookupAlbumCover(source, albumId)) : null;
}
