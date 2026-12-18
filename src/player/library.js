import {rememberAlbumCover} from '../music/cover-art.js';
import {clickSound} from './clicker.js';
import {albumName, demo, demoAlbums, formatTime} from './demo.js';

export function createLibrary({getSource, getOperation, nextOperation, currentPage, open, render, playSongs, announce}) {
  const firstAlbumPage = new WeakMap();

  function showMusic() {
    open({
      title: '音乐',
      split: true,
      rows: [
        {label: 'Cover Flow', preview: 'library', action: showCoverFlow},
        {label: '播放列表', preview: 'lists', action: showPlaylists},
        {label: '艺人', preview: 'music', action: showArtists},
        {label: '专辑', preview: 'albums', action: () => showAlbums(0)},
        {label: '歌曲', preview: 'music', action: () => showLibrarySongs(0)},
        {label: '搜索', preview: 'search', action: showSearch},
      ],
    });
  }

  async function showLibraryPage(title, loadRows, split = false) {
    const page = {title, message: '正在读取…', split};
    open(page);
    try {
      page.rows = await loadRows();
      page.message = page.rows.length ? '' : '暂无内容。';
    } catch (error) {
      page.message = error.message;
    }
    if (currentPage() === page) render();
  }

  async function showPlaylists() {
    const source = getSource();
    const page = {title: '播放列表', playlists: {remote: []}};
    if (!source) page.playlists.remote.push({label: '内置试听', action: () => showSongs('内置试听', demo)});
    open(page);
    if (!source) return;
    try {
      const result = await source.request('getPlaylists');
      page.playlists.remote = (result.playlists?.playlist ?? []).map(list => ({
        label: list.name,
        action: () => showLibraryPage(list.name, async () => {
          const detail = await source.request('getPlaylist', {id: list.id});
          return songRows(detail.playlist?.entry ?? []);
        }),
      }));
      if (currentPage() === page) {
        render();
      }
    } catch {
      if (currentPage() === page) announce('服务器播放列表暂不可用，本地列表仍可使用。');
    }
  }

  function showArtists() {
    showLibraryPage('艺人', async () => {
      const client = getSource();
      if (!client) return [{label: 'Pocket Sessions', action: () => showSongs('Pocket Sessions', demo)}];
      const result = await client.request('getArtists');
      return (result.artists?.index ?? []).flatMap(index => index.artist ?? []).map(artist => ({
        label: artist.name,
        action: () => showLibraryPage(artist.name, async () => {
          const detail = await client.request('getArtist', {id: artist.id});
          return albumRows(client, detail.artist?.album ?? []);
        }, true),
      }));
    });
  }

  function showLibrarySongs(offset) {
    const client = getSource();
    if (!client) {
      showSongs('歌曲', demo);
      return;
    }
    showLibraryPage('歌曲', async () => {
      const result = await client.request('search3', {
        query: '', songCount: 50, songOffset: offset, artistCount: 0, albumCount: 0,
      });
      const songs = result.searchResult3?.song ?? [];
      const rows = songRows(songs);
      if (songs.length === 50) rows.push({label: '下一页', action: () => showLibrarySongs(offset + 50)});
      return rows;
    });
  }

  function showSongs(title, songs, album) {
    open({
      title, album,
      message: songs.length ? '' : '暂无歌曲。',
      rows: songRows(songs),
    });
  }

  function songRows(songs) {
    return songs.map((song, index) => ({
      label: song.title,
      track: song,
      hint: song.duration ? formatTime(song.duration) : '♪',
      action: () => {
        playSongs(songs, index);
      },
    }));
  }

  const albumPageSize = 30;

  function albumRows(source, albums) {
    return albums.map(album => {
      rememberAlbumCover(source, album);
      return {label: albumName(album), album, action: () => showAlbum(album)};
    });
  }

  async function fetchAlbums(source, offset) {
    const result = await source.request('getAlbumList2', {type: 'alphabeticalByName', size: albumPageSize, offset});
    const albums = result.albumList2?.album ?? [];
    for (const album of albums) rememberAlbumCover(source, album);
    return albums;
  }

  async function loadAlbums(source, offset) {
    if (!source) return demoAlbums;
    if (offset) return fetchAlbums(source, offset);
    if (!firstAlbumPage.has(source)) {
      firstAlbumPage.set(source, fetchAlbums(source, 0).catch(error => {
        firstAlbumPage.delete(source);
        throw error;
      }));
    }
    return firstAlbumPage.get(source);
  }

  function showCoverFlow() {
    const page = {title: 'Cover Flow', flow: {albums: [], index: 0, more: true, source: getSource()}};
    open(page);
    loadFlowAlbums(page);
  }

  async function loadFlowAlbums(page) {
    const flow = page.flow;
    if (flow.loading || !flow.more) return;
    flow.loading = true;
    flow.error = '';
    const offset = flow.albums.length;
    if (currentPage() === page) render();
    try {
      const albums = await loadAlbums(flow.source, offset);
      flow.albums = [...flow.albums, ...albums];
      flow.more = Boolean(flow.source) && albums.length === albumPageSize;
      if (albums.length) flow.index = offset;
    } catch (error) {
      flow.error = error.message;
    } finally {
      flow.loading = false;
      if (currentPage() === page) render();
    }
  }

  function moveFlow(page, steps) {
    const {flow} = page;
    const next = Math.min(flow.albums.length - 1, Math.max(0, flow.index + steps));
    if (flow.albums.length && next !== flow.index) {
      flow.index = next;
      clickSound();
      render();
    } else if (steps > 0 && flow.more) {
      loadFlowAlbums(page);
    }
  }

  async function showAlbums(offset) {
    const client = getSource();
    const page = {title: '专辑', split: true, message: '正在读取…'};
    open(page);
    const ticket = getOperation();
    try {
      const albums = await loadAlbums(client, offset);
      if (ticket !== getOperation()) return;
      page.message = albums.length ? '' : '没有更多专辑。';
      page.rows = albumRows(client, albums);
      if (client && albums.length === albumPageSize) page.rows.push({label: '下一页', action: () => showAlbums(offset + albumPageSize)});
    } catch (error) {
      if (ticket !== getOperation()) return;
      page.message = error.message;
    }
    render();
  }

  async function showAlbum(album) {
    const client = getSource();
    if (!client) return showSongs(albumName(album), album.songs ?? [], album);
    const page = {title: albumName(album), message: '正在读取…'};
    open(page);
    const ticket = getOperation();
    try {
      const result = await client.request('getAlbum', {id: album.id});
      if (ticket !== getOperation()) return;
      const detail = result.album;
      page.album = {...album, ...detail, coverArt: detail?.coverArt || album.coverArt};
      rememberAlbumCover(client, page.album);
      const songs = (detail?.song ?? []).map(song => ({
        ...song, albumId: song.albumId || album.id, albumCoverArt: page.album.coverArt,
      }));
      page.rows = songRows(songs);
      page.message = songs.length ? '' : '暂无歌曲。';
    } catch (error) {
      if (ticket !== getOperation()) return;
      page.message = error.message;
    }
    render();
  }

  function showSearch() {
    open({title: '搜索歌曲', search: true, query: '', message: '输入曲名、歌手或关键词。'});
  }

  function selectFlow(page) {
    const album = page.flow.albums[page.flow.index];
    if (album) showAlbum(album);
    else if (page.flow.error) loadFlowAlbums(page);
  }

  async function search(page, query) {
    if (!query || page !== currentPage()) return;
    page.query = query;
    page.message = '正在搜索…';
    page.rows = [];
    const ticket = nextOperation();
    render();
    try {
      const client = getSource();
      const songs = client
        ? (await client.request('search3', {query, songCount: 50, artistCount: 0, albumCount: 0})).searchResult3?.song ?? []
        : demo.filter(song => (song.title + ' ' + song.artist).toLowerCase().includes(query.toLowerCase()));
      if (ticket !== getOperation()) return;
      page.rows = songRows(songs);
      page.message = songs.length ? '' : '没有匹配的歌曲。';
    } catch (error) {
      if (ticket !== getOperation()) return;
      page.message = error.message;
    }
    render();
  }

  return {showMusic, songRows, loadAlbums, moveFlow, selectFlow, search};
}
