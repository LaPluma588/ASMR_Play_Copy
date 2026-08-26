import { defineStore } from 'pinia';

export const useAppStore = defineStore('app', {
  state: () => ({
    isDarkMode: false,
    sidebarVisible: true,
    scanning: false,
    scanResult: null,
    scanModalVisible: false,
    playerVisible: false,
    currentTrack: null,
    currentWork: null,
    playQueue: [],
    queueIndex: -1,
    playMode: 'list-loop', // 'list-loop', 'single-loop', 'shuffle'
    volume: 0.8,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    worksCache: {},
    lastSearchQuery: '',
    lastSortOption: 'created_at',
    lastSortOrder: 'DESC',
    playlistVersion: 0,
    worksVersion: 0
  }),

  getters: {
    currentTrackInfo: (state) => {
      if (!state.currentTrack || !state.currentWork) return null;
      return {
        track: state.currentTrack,
        work: state.currentWork,
        queue: state.playQueue,
        index: state.queueIndex
      };
    },
    hasNext: (state) => state.queueIndex < state.playQueue.length - 1,
    hasPrev: (state) => state.queueIndex > 0
  },

  actions: {
    toggleDarkMode() {
      this.isDarkMode = !this.isDarkMode;
    },
    toggleSidebar() {
      this.sidebarVisible = !this.sidebarVisible;
    },
    toggleScanModal() {
      this.scanModalVisible = !this.scanModalVisible;
    },
    setScanning(val) {
      this.scanning = val;
    },
    setScanResult(val) {
      this.scanResult = val;
    },
    async startScan() {
      const folder = await window.electronAPI.selectFolder();
      if (!folder) return;
      this.scanning = true;
      this.scanResult = null;
      try {
        const result = await window.electronAPI.scanFolder(folder);
        this.scanResult = result;
        this.bumpWorksVersion();
        setTimeout(() => { this.scanning = false; }, 1500);
      } catch (e) {
        this.scanning = false;
        throw e;
      }
    },
    playTrack({ track, work, queue }) {
      this.currentTrack = track;
      this.currentWork = work;
      this.playQueue = queue || [track];
      this.queueIndex = this.playQueue.findIndex((t) => t.id === track.id);
      if (this.queueIndex === -1) { this.playQueue = [track]; this.queueIndex = 0; }
      this.playerVisible = true;
      this.isPlaying = true;
      window.electronAPI.updatePlayCount(work.id);
      window.electronAPI.addPlayHistory({ trackId: track.id, workId: work.id });
    },
    playNext() {
      if (this.playQueue.length === 0) return;
      let idx = this.queueIndex + 1;
      if (idx >= this.playQueue.length) idx = 0; // wrap for list-loop
      this.queueIndex = idx;
      this.currentTrack = this.playQueue[idx];
    },
    playPrev() {
      if (this.playQueue.length === 0) return;
      let idx = this.queueIndex - 1;
      if (idx < 0) idx = this.playQueue.length - 1; // wrap for list-loop
      this.queueIndex = idx;
      this.currentTrack = this.playQueue[idx];
    },
    closePlayer() {
      this.playerVisible = false;
      this.isPlaying = false;
    },
    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, val));
    },
    setPlayMode(mode) {
      this.playMode = mode;
    },
    bumpPlaylistVersion() {
      this.playlistVersion++;
    },
    bumpWorksVersion() {
      this.worksVersion++;
    },
    setCurrentTime(time) {
      this.currentTime = time;
    },
    setDuration(dur) {
      this.duration = dur;
    },
    setIsPlaying(val) {
      this.isPlaying = val;
    }
  }
});

