const prefix = 'pocket-stereo:playback:v1:';
const queueLimit = 100;

export function trackRecord(track) {
  if (typeof track?.id !== 'string' || !track.id) return null;
  const record = {id: track.id};
  for (const field of ['title', 'artist', 'album', 'coverArt', 'albumId', 'albumCoverArt']) {
    if (typeof track[field] === 'string') record[field] = track[field];
  }
  if (Number.isFinite(track.duration) && track.duration > 0) record.duration = track.duration;
  return record;
}

export function storePlayback(key, {queue, index, position, playing, shuffle}) {
  const start = Math.max(0, Math.min(index - 20, queue.length - queueLimit));
  const before = queue.slice(start, index).map(trackRecord).filter(Boolean);
  const current = trackRecord(queue[index]);
  if (!current) return;
  const after = queue.slice(index + 1, start + queueLimit).map(trackRecord).filter(Boolean);
  try {
    localStorage.setItem(prefix + key, JSON.stringify({
      tracks: [...before, current, ...after], index: before.length, position, playing, shuffle,
    }));
  } catch {
    // 浏览器禁用存储或空间不足时，不影响当前播放。
  }
}

export function readPlayback(key, demo) {
  try {
    const saved = JSON.parse(localStorage.getItem(prefix + key));
    if (!Array.isArray(saved?.tracks) || !saved.tracks.length || saved.tracks.length > queueLimit ||
        !Number.isInteger(saved.index) || saved.index < 0 || saved.index >= saved.tracks.length) return null;
    const queue = saved.tracks.map(track => demo ? demo.find(song => song.id === track?.id) : trackRecord(track));
    if (queue.some(track => !track)) return null;
    return {
      queue, index: saved.index,
      position: Number.isFinite(saved.position) ? Math.max(0, saved.position) : 0,
      playing: saved.playing === true, shuffle: saved.shuffle === true,
    };
  } catch {
    return null;
  }
}
