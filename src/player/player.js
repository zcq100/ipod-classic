import {defaultSource} from '../config.js';
import {createSubsonic, createSubsonicWithToken, defaultSubsonic} from '../music/subsonic.js';
import {addToLocalList, createLocalList, readLocalLists, removeFromLocalList} from '../music/local-playlists.js';
import {clickSound, clickerEnabled, setClickerEnabled} from './clicker.js';
import {demo} from './demo.js';
import {createLibrary} from './library.js';
import {readPlayback, storePlayback} from './playback-state.js';

const nowModes = ['volume', 'scrub', 'rating', 'shuffle'];

// 播放、导航和异步请求不依赖页面 DOM。React 订阅快照，音频元素由视图传入。
export function createPlayer() {
  let audio, client;
  let pages, selection = 0, pageId = 0, transition;
  let queue = demo, trackIndex = 0, activeAudio = false, pendingRestore, demoBlobURL;
  let nowMode = 'volume', shuffleMode = false, showVolume = false, volumeTimer, volumeByDevice = false;
  let lastPlaybackSave = 0, operation = 0, connectionAttempt = 0;
  let announcement = '', ringPlaying = false;
  let source = {state: 'demo', label: '内置试听'};
  let connection = {open: false, pending: false, status: ''};
  const ratings = new Map();
  const listeners = new Set();
  const currentPage = () => pages.at(-1);
  const library = createLibrary({
    getSource: () => client, getOperation: () => operation, nextOperation: () => ++operation,
    currentPage, open, render, announce,
    playSongs(songs, index) { queue = songs; playTrack(index); },
  });
  pages = [{...root(), key: ++pageId}];
  let snapshot = readSnapshot();

  function readSnapshot() {
    const page = currentPage();
    const track = queue[trackIndex];
    const duration = Number.isFinite(audio?.duration) ? audio.duration : track?.duration || 0;
    const ranges = audio?.seekable;
    return {
      page: {...page, flow: page.flow && {...page.flow}}, selection, transition, client, source, connection, announcement,
      track, trackIndex, queueLength: queue.length, activeAudio, ringPlaying, paused: audio?.paused ?? true,
      nowMode, showVolume, volumeByDevice, shuffleMode,
      volume: Math.round((audio?.volume ?? 1) * 100), rating: track ? trackRating(track) : 0,
      position: pendingRestore?.position ?? audio?.currentTime ?? 0, duration,
      canSeek: Number.isFinite(audio?.duration) && Boolean(ranges?.length && ranges.end(ranges.length - 1) > ranges.start(0)),
    };
  }

  function publish() {
    snapshot = readSnapshot();
    for (const listener of listeners) listener();
  }

  function announce(message) {
    announcement = message;
    publish();
  }

  function render() {
    const page = currentPage();
    refreshPlaylistRows(page);
    refreshLocalList(page);
    selection = Math.max(0, Math.min(page.rows?.length - 1 || 0, page.selection ?? 0));
    publish();
  }

  function setSelection(index) {
    const page = currentPage();
    if (!page.rows?.length) return false;
    const next = Math.max(0, Math.min(page.rows.length - 1, index));
    if (next === selection) return false;
    page.selection = selection = next;
    publish();
    return true;
  }

  function selectRow(index) {
    setSelection(index);
    currentPage().rows?.[index]?.action();
  }

  function navigate(direction) {
    const {transition: _, ...outgoing} = snapshot;
    transition = direction ? {id: operation, direction, outgoing} : undefined;
    render();
  }

  function open(page) {
    operation++;
    page.key = ++pageId;
    pages.push(page);
    navigate(1);
  }

  function back(animate = true) {
    if (pages.length <= 1) return;
    operation++;
    pages.pop();
    navigate(animate === false ? 0 : -1);
  }

  function goHome() {
    if (pages.length <= 1) return false;
    operation++;
    pages.length = 1;
    navigate(-1);
    return true;
  }

  function reset(restore = true) {
    transition = undefined;
    operation++;
    pendingRestore = undefined;
    activeAudio = false;
    ringPlaying = false;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    releaseDemoBlob();
    queue = client ? [] : demo;
    trackIndex = 0;
    shuffleMode = false;
    pages = [{...root(), key: ++pageId}];
    render();
    if (restore) restorePlayback();
  }

  function sourceStatus(state, label) {
    source = {state, label};
    publish();
  }

  async function connectDefault() {
    const attempt = ++connectionAttempt;
    sourceStatus('loading', '正在连接默认音乐源');
    try {
      const candidate = defaultSource.mode === 'direct'
        ? createSubsonicWithToken(defaultSource.server, defaultSource.username, defaultSource.auth)
        : defaultSubsonic();
      await candidate.request('ping');
      if (attempt !== connectionAttempt) return;
      savePlayback(true);
      client = candidate;
      sourceStatus('online', '默认 Subsonic 已连接');
      reset();
    } catch (error) {
      if (attempt !== connectionAttempt) return;
      sourceStatus('error', '默认源连接失败 · ' + error.message);
      if (!activeAudio) restorePlayback();
    }
  }

  function openConnection() {
    connection = {open: true, pending: false, status: ''};
    publish();
  }

  function closeConnection() {
    if (!connection.open) return;
    if (connection.pending) connectionAttempt++;
    connection = {open: false, pending: false, status: ''};
    publish();
  }

  function useDemo() {
    connectionAttempt++;
    savePlayback(true);
    client = undefined;
    sourceStatus('demo', '内置试听');
    reset();
    closeConnection();
  }

  async function connect(server, username, password) {
    const attempt = ++connectionAttempt;
    if (source.state === 'loading') sourceStatus('demo', '内置试听');
    connection = {open: true, pending: true, status: '正在验证连接…'};
    publish();
    try {
      const candidate = createSubsonic(server.trim(), username.trim(), password);
      await candidate.request('ping');
      if (attempt !== connectionAttempt || !connection.open) return;
      savePlayback(true);
      client = candidate;
      sourceStatus('online', 'Subsonic 已连接 · ' + client.host);
      reset();
      closeConnection();
      announce('已连接到 ' + client.host);
    } catch (error) {
      if (attempt !== connectionAttempt) return;
      connection = {open: true, pending: false, status: error.message};
      publish();
    }
  }

  function saveList(name) {
    const {song} = currentPage().playlistForm;
    const saved = createLocalList(playbackKey(), name, song);
    if (song) back(false);
    back();
    announce(song ? '已加入「' + saved + '」' : '已新建「' + saved + '」');
  }

  function start(element) {
    audio = element;
    const lifetime = new AbortController();
    const listen = (target, names, callback) => {
      for (const name of names.split(' ')) target.addEventListener(name, callback, {signal: lifetime.signal});
    };
    const setRingMotion = playing => {
      ringPlaying = playing && !audio.paused && !audio.ended && !audio.seeking;
      publish();
    };
    listen(audio, 'playing', () => setRingMotion(true));
    listen(audio, 'pause waiting seeking ended emptied error', () => setRingMotion(false));
    listen(audio, 'timeupdate durationchange loadedmetadata canplay volumechange play pause', publish);
    listen(audio, 'loadedmetadata canplay', finishRestore);
    listen(audio, 'timeupdate', () => savePlayback());
    listen(audio, 'seeked', () => {
      setRingMotion(audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA);
      savePlayback(true);
    });
    listen(audio, 'play pause', () => savePlayback(true));
    listen(audio, 'ended', () => {
      if (shuffleMode && queue.length > 1) randomNext();
      else if (trackIndex + 1 < queue.length) playTrack(trackIndex + 1);
      else savePlayback(true);
    });
    listen(audio, 'error', () => {
      if (activeAudio) announce('播放失败，请检查音乐源连接或音频格式。');
    });
    listen(window, 'pagehide', () => savePlayback(true));
    listen(document, 'visibilitychange', () => { if (document.hidden) savePlayback(true); });
    client = undefined;
    reset(false);
    if (defaultSource.mode !== 'demo') connectDefault();
    else {
      sourceStatus('demo', '内置试听 · 前往「设置 → 音乐源设置」连接');
      restorePlayback();
    }
    return () => {
      lifetime.abort();
      savePlayback(true);
      operation++;
      connectionAttempt++;
      pendingRestore = undefined;
      clearTimeout(volumeTimer);
      audio.pause();
      releaseDemoBlob();
    };
  }

  function root() {
    return {
      title: 'iPod',
      split: true,
      rows: [
        {label: '音乐', preview: 'library', action: library.showMusic},
        {label: '设置', preview: 'settings', action: showSettings},
        {label: '随机播放', preview: 'shuffle', action: shuffleSongs},
        {label: '正在播放', preview: 'track', action: showNow},
      ],
    };
  }

  const localLists = () => readLocalLists(playbackKey(), client ? null : demo);

  function refreshPlaylistRows(page) {
    if (!page.playlists) return;
    page.rows = localLists().map(list => ({label: list.name, action: () => showLocalList(list.name)}));
    if (activeAudio && queue[trackIndex]) {
      page.rows.push({label: '加入当前歌曲', action: () => choosePlaylist(queue[trackIndex])});
    }
    page.rows.push({label: '新建播放列表…', action: () => showPlaylistForm()});
    page.rows.push(...page.playlists.remote);
  }

  function refreshLocalList(page) {
    if (!page.localList) return;
    const tracks = localLists().find(list => list.name === page.localList)?.tracks ?? [];
    page.rows = library.songRows(tracks);
    page.message = tracks.length ? '' : '长按中键可把歌曲加入此列表。';
  }

  function showLocalList(name) {
    const page = {title: name, localList: name};
    refreshLocalList(page);
    open(page);
  }

  function selectedTrack() {
    const page = currentPage();
    if (page.now || (page.artwork && !page.artwork.album)) return activeAudio ? queue[trackIndex] : undefined;
    return page.rows?.[selection]?.track;
  }

  function choosePlaylist(song = selectedTrack()) {
    if (!song) return false;
    const localList = currentPage().localList;
    const rows = localLists().map(list => ({label: list.name, action: () => {
      try {
        const added = addToLocalList(playbackKey(), list.name, song);
        back();
        announce(added ? '已加入「' + list.name + '」' : '这首歌已在「' + list.name + '」');
      } catch (error) { announce(error.message); }
    }}));
    rows.push({label: '新建并加入…', action: () => showPlaylistForm(song)});
    if (localList) rows.push({label: '从当前列表移除', action: () => {
      try {
        removeFromLocalList(playbackKey(), localList, song.id);
        back();
        announce('已从列表移除，音乐库不受影响。');
      } catch (error) { announce(error.message); }
    }});
    clickSound('confirm');
    open({title: '加入播放列表', rows});
    return true;
  }

  function showPlaylistForm(song) {
    open({title: '新建播放列表', playlistForm: {song}});
  }

  function settingsRows() {
    return [
      {label: '关于', action: () => open({title: '关于', about: true})},
      {label: '转盘音效', hint: clickerEnabled() ? '开' : '关', action: () => {
        setClickerEnabled(!clickerEnabled());
        if (clickerEnabled()) clickSound('confirm');
        currentPage().rows = settingsRows();
        render();
      }},
      {label: '音乐源设置', action: openConnection},
    ];
  }

  function showSettings() {
    open({title: '设置', rows: settingsRows()});
  }

  async function shuffleSongs() {
    if (client) {
      const current = currentPage();
      if (current.randomLoading) return;
      const page = current.random ? current : {title: '随机播放', random: true};
      page.randomLoading = true;
      page.message = '正在查找歌曲…';
      if (page === current) render();
      else open(page);
      try {
        const result = await client.request('getRandomSongs', {size: 50});
        if (currentPage() !== page) return;
        const songs = result.randomSongs?.song ?? [];
        if (!songs.length) {
          page.message = '音乐库暂无歌曲。';
          render();
          return;
        }
        queue = songs;
        back(false);
      } catch (error) {
        if (currentPage() !== page) return;
        page.message = error.message;
        render();
        return;
      } finally {
        page.randomLoading = false;
      }
    } else {
      queue = [...demo];
      for (let index = queue.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [queue[index], queue[other]] = [queue[other], queue[index]];
      }
    }
    playTrack(0);
  }

  function showNow() {
    if (currentPage().now) return;
    nowMode = 'volume';
    showVolume = false;
    clearTimeout(volumeTimer);
    open({title: '正在播放', now: true});
  }

  function showArtwork(album) {
    open({title: '专辑封面', artwork: {album}});
  }

  function seekTo(seconds) {
    const ranges = audio.seekable;
    if (!Number.isFinite(audio.duration) || !ranges.length) return false;
    const time = Math.max(0, Math.min(audio.duration, seconds));
    for (let index = 0; index < ranges.length; index++) {
      const start = ranges.start(index);
      const end = ranges.end(index);
      if (start < end && time >= start && time <= end) {
        audio.currentTime = time;
        publish();
        return true;
      }
    }
    return false;
  }

  const playbackKey = () => client?.playbackKey ?? 'demo';

  function savePlayback(force = false) {
    if (!activeAudio || pendingRestore || audio.error || (!force && performance.now() - lastPlaybackSave < 2500)) return;
    lastPlaybackSave = performance.now();
    storePlayback(playbackKey(), {
      queue, index: trackIndex, position: audio.ended ? 0 : audio.currentTime,
      playing: !audio.paused && !audio.ended, shuffle: shuffleMode,
    });
  }

  function restorePlayback() {
    const saved = readPlayback(playbackKey(), client ? null : demo);
    if (!saved) return;
    queue = saved.queue;
    shuffleMode = saved.shuffle;
    playTrack(saved.index, {position: saved.position, playing: saved.playing});
  }

  function releaseDemoBlob() {
    if (!demoBlobURL) return;
    URL.revokeObjectURL(demoBlobURL);
    demoBlobURL = undefined;
  }

  async function loadDemoForRestore(path, restore) {
    // 内置试听很短，使用 Blob 可让不支持 Range 的静态服务器也能续播。
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error('无法读取试听音频');
      const blob = await response.blob();
      if (pendingRestore !== restore) return;
      demoBlobURL = URL.createObjectURL(blob);
      audio.src = demoBlobURL;
    } catch {
      if (pendingRestore === restore) audio.src = path;
    }
  }

  function finishRestore() {
    const restore = pendingRestore;
    if (!restore || audio.readyState < HTMLMediaElement.HAVE_METADATA) return;
    const position = Math.min(restore.position, Math.max(0, audio.duration - 0.1));
    if (restore.position > 0 && (!Number.isFinite(position) || !seekTo(position))) {
      if (audio.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) return;
      announce('当前音频不支持恢复进度，将从头播放。');
    }
    pendingRestore = undefined;
    publish();
    if (restore.playing && audio.paused) resume(false);
  }

  function resume(notify = true) {
    audio.play().catch(error => {
      if (notify && error.name === 'NotAllowedError') announce('请再按一次播放键。');
    });
  }

  function playTrack(index, restore) {
    const song = queue[index];
    if (!song) return;
    trackIndex = index;
    pendingRestore = restore;
    releaseDemoBlob();
    audio.preload = restore?.position > 0 ? 'auto' : 'metadata';
    if (client) audio.src = client.url('stream', {id: song.id});
    else if (restore?.position > 0) loadDemoForRestore(song.path, restore);
    else audio.src = song.path;
    activeAudio = true;
    const page = currentPage();
    if (page.now || (page.artwork && !page.artwork.album)) {
      render();
    } else showNow();
    if (!restore) {
      resume();
      savePlayback(true);
    }
  }

  function toggle() {
    if (!activeAudio) shuffleSongs();
    else if (pendingRestore) {
      pendingRestore.playing = audio.paused;
      if (!pendingRestore.playing) audio.pause();
      else if (audio.hasAttribute('src')) resume();
    } else if (audio.paused) resume();
    else audio.pause();
  }

  function step(delta) {
    if (!queue.length) return;
    if (queue.length === 1 && activeAudio) {
      announce('当前队列只有一首歌曲。');
      return;
    }
    if (delta > 0 && shuffleMode && queue.length > 1) {
      randomNext();
      return;
    }
    playTrack((trackIndex + delta + queue.length) % queue.length);
  }

  function ratingKey(song) {
    return (client?.host ?? 'demo') + ':' + song.id;
  }

  function trackRating(track) {
    return Math.max(0, Math.min(5, Math.round(Number(ratings.get(ratingKey(track)) ?? track.userRating) || 0)));
  }

  function showVolumeFor(milliseconds) {
    showVolume = true;
    publish();
    clearTimeout(volumeTimer);
    if (milliseconds) volumeTimer = setTimeout(() => {
      showVolume = false;
      publish();
    }, milliseconds);
  }

  function setVolume(percent, milliseconds = 2500) {
    const volume = Math.max(0, Math.min(1, percent / 100));
    if (Math.abs(audio.volume - volume) > .004) {
      try {
        audio.volume = volume;
        volumeByDevice = Math.abs(audio.volume - volume) > .004;
      } catch {
        volumeByDevice = true;
      }
    }
    showVolumeFor(milliseconds);
  }

  function adjustVolume(deltaPercent, milliseconds) {
    setVolume(Math.round(audio.volume * 100) + deltaPercent, milliseconds);
    clickSound();
  }

  function wheelVolumePage() {
    const page = currentPage();
    if (!queue[trackIndex]) return null;
    return (page.now && nowMode === 'volume') || (page.artwork && !page.artwork.album) ? page : null;
  }

  function turnWheel(steps) {
    const page = currentPage();
    const track = queue[trackIndex];
    if (page.flow) {
      library.moveFlow(page, steps);
      return;
    }
    if (wheelVolumePage()) {
      adjustVolume(steps * 5);
      return;
    }
    if (page.now && track) {
      if (nowMode === 'scrub') {
        if (!seekTo(audio.currentTime + steps * 3)) announce('当前音频暂不支持跳转。');
      } else if (nowMode === 'shuffle') {
        shuffleMode = steps > 0;
      } else if (nowMode === 'rating') {
        ratings.set(ratingKey(track), Math.max(0, Math.min(5, trackRating(track) + steps)));
      }
      publish();
      clickSound();
      return;
    }
    if (setSelection(selection + steps)) clickSound();
  }

  function randomNext() {
    const offset = 1 + Math.floor(Math.random() * (queue.length - 1));
    playTrack((trackIndex + offset) % queue.length);
  }

  const actions = {
    menu: back, prev: () => step(-1), next: () => step(1),
    play: toggle, select: () => {
      const page = currentPage();
      if (page.now && queue.length) {
        nowMode = nowModes[(nowModes.indexOf(nowMode) + 1) % nowModes.length];
        showVolume = false;
        publish();
      } else if (page.flow) library.selectFlow(page);
      else if (page.artwork) back();
      else page.rows?.[selection]?.action();
    },
  };

  function runAction(name) {
    clickSound(name === 'menu' ? 'back' : 'confirm');
    actions[name]();
  }

  return {
    start, subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    getSnapshot: () => snapshot, turnWheel, adjustVolume, showVolumeFor,
    pauseVolumeTimer: () => clearTimeout(volumeTimer), wheelVolumePage, choosePlaylist, goHome,
    runAction, toggle, seekTo, setVolume, back, showArtwork, selectRow, setSelection,
    search: query => library.search(currentPage(), query.trim()), saveList, loadAlbums: library.loadAlbums,
    moveFlow: steps => { if (currentPage().flow) library.moveFlow(currentPage(), steps); },
    selectFlow: () => { if (currentPage().flow) library.selectFlow(currentPage()); },
    connect, closeConnection, useDemo,
  };
}
