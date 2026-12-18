import {trackRecord} from '../player/playback-state.js';

const prefix = 'pocket-stereo:playlists:v1:';
const onTheGo = '随身播放列表';

function load(key) {
  try {
    const records = JSON.parse(localStorage.getItem(prefix + key));
    if (Array.isArray(records)) {
      const lists = records.filter(item => typeof item?.name === 'string' && Array.isArray(item.tracks))
        .map(item => ({name: item.name, tracks: item.tracks.map(trackRecord).filter(Boolean)}));
      if (!lists.some(list => list.name === onTheGo)) lists.unshift({name: onTheGo, tracks: []});
      return lists;
    }
  } catch {
    // 存储受限或旧数据不可读时使用空列表。
  }
  return [{name: onTheGo, tracks: []}];
}

function save(key, playlists) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(playlists));
  } catch {
    throw new Error('无法保存。请检查浏览器是否允许本地存储。');
  }
}

export function readLocalLists(key, demo) {
  return load(key).map(list => ({...list, tracks: demo
    ? list.tracks.map(saved => demo.find(track => track.id === saved.id)).filter(Boolean)
    : list.tracks}));
}

export function createLocalList(key, name, song) {
  const clean = name.trim();
  if (!clean) throw new Error('请输入播放列表名称。');
  if (clean.length > 48) throw new Error('列表名称最多 48 个字符。');
  const playlists = load(key);
  if (playlists.some(list => list.name.toLowerCase() === clean.toLowerCase())) throw new Error('已存在同名播放列表。');
  const track = song ? trackRecord(song) : null;
  if (song && !track) throw new Error('无法识别这首歌曲。');
  playlists.push({name: clean, tracks: track ? [track] : []});
  save(key, playlists);
  return clean;
}

export function addToLocalList(key, name, song) {
  const playlists = load(key);
  const list = playlists.find(item => item.name === name);
  if (!list) throw new Error('播放列表不存在。');
  const track = trackRecord(song);
  if (!track) throw new Error('无法识别这首歌曲。');
  if (list.tracks.some(item => item.id === track.id)) return false;
  list.tracks.push(track);
  save(key, playlists);
  return true;
}

export function removeFromLocalList(key, name, id) {
  const playlists = load(key);
  const list = playlists.find(item => item.name === name);
  if (!list) return;
  list.tracks = list.tracks.filter(track => track.id !== id);
  save(key, playlists);
}
