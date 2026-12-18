const base = new URL(import.meta.env.BASE_URL, document.baseURI);

export const demo = ['First Light', 'Amber Lines', 'Blue Hour'].map((title, index) => ({
  title, album: title, id: String(index), artist: 'Pocket Sessions',
  path: new URL(`tracks/session-${index}.mp3`, base).href, demoArt: index,
}));

export const demoAlbums = demo.map(song => ({...song, name: song.album, songs: [song]}));

export function formatTime(seconds) {
  const value = Math.floor(Number.isFinite(seconds) ? seconds : 0);
  return Math.floor(value / 60) + ':' + String(value % 60).padStart(2, '0');
}

export function albumName(album) {
  return album.name || album.title || '未命名专辑';
}
