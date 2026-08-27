import { ref, computed } from "vue";
import { defineStore } from "pinia";

/**
 * 应用全局状态（Pinia setup store 写法）
 *
 * 负责管理：主题、侧边栏、扫描状态、播放器状态、播放队列、
 * 音量与进度、工作列表缓存，以及用于触发页面响应式刷新的版本号。
 */
export const useAppStore = defineStore("app", () => {
  // ==================== 主题 & 布局 ====================
  const isDarkMode = ref(false); // 是否暗色模式
  const sidebarVisible = ref(true); // 侧边栏是否展开

  // ==================== 扫描 / 导入 ====================
  const scanning = ref(false); // 是否正在扫描
  const scanResult = ref(null); // 最近一次扫描结果 { imported, updated, skipped, errors }
  const scanModalVisible = ref(false); // 导入音声模态框是否显示

  // ==================== 播放器状态 ====================
  const playerVisible = ref(false); // 播放器是否显示
  const currentTrack = ref(null); // 当前音轨
  const currentWork = ref(null); // 当前作品
  const playQueue = ref([]); // 播放队列
  const queueIndex = ref(-1); // 当前队列索引
  const playMode = ref("list-loop"); // 播放模式：list-loop / single-loop / shuffle
  const volume = ref(0.8); // 音量 0-1
  const isPlaying = ref(false); // 是否播放中
  const currentTime = ref(0); // 当前播放时间（秒）
  const duration = ref(0); // 音频总时长（秒）

  // ==================== 作品列表缓存 & 筛选 ====================
  const worksCache = ref({}); // 按 id 缓存的作品数据
  const lastSearchQuery = ref(""); // 上次搜索关键词
  const lastSortOption = ref("created_at"); // 上次排序字段
  const lastSortOrder = ref("DESC"); // 上次排序方向

  // ==================== 响应式刷新版本号 ====================
  // 任意增删改后递增，页面通过 watch 这些值实现自动刷新（无需手动切页）
  const playlistVersion = ref(0); // 播放列表变更版本号
  const worksVersion = ref(0); // 作品（音声库）变更版本号

  // ==================== Getters ====================
  /** 当前播放信息（音轨 + 作品 + 队列 + 索引），无播放时返回 null */
  const currentTrackInfo = computed(() => {
    if (!currentTrack.value || !currentWork.value) return null;
    return {
      track: currentTrack.value,
      work: currentWork.value,
      queue: playQueue.value,
      index: queueIndex.value,
    };
  });

  /** 队列中是否存在下一首 */
  const hasNext = computed(() => queueIndex.value < playQueue.value.length - 1);
  /** 队列中是否存在上一首 */
  const hasPrev = computed(() => queueIndex.value > 0);

  // ==================== Actions ====================
  /** 切换暗色 / 亮色模式 */
  function toggleDarkMode() {
    isDarkMode.value = !isDarkMode.value;
  }

  /** 切换侧边栏展开 / 收起 */
  function toggleSidebar() {
    sidebarVisible.value = !sidebarVisible.value;
  }

  /** 切换导入音声模态框显示状态 */
  function toggleScanModal() {
    scanModalVisible.value = !scanModalVisible.value;
  }

  /** 设置扫描中状态 */
  function setScanning(val) {
    scanning.value = val;
  }

  /** 设置扫描结果 */
  function setScanResult(val) {
    scanResult.value = val;
  }

  /**
   * 选择文件夹并扫描导入音声
   * 流程：选择目录 → 扫描 → 记录结果 → 递增 worksVersion 触发页面刷新
   */
  async function startScan() {
    const folder = await window.electronAPI.selectFolder();
    if (!folder) return;
    scanning.value = true;
    scanResult.value = null;
    try {
      const result = await window.electronAPI.scanFolder(folder);
      scanResult.value = result;
      bumpWorksVersion();
      setTimeout(() => {
        scanning.value = false;
      }, 1500);
    } catch (e) {
      scanning.value = false;
      throw e;
    }
  }

  /**
   * 播放指定音轨
   * @param {Object} payload - { track, work, queue }
   * @param {Object} payload.track - 音轨对象
   * @param {Object} payload.work - 所属作品对象
   * @param {Array}  payload.queue - 播放队列（音轨数组）
   */
  function playTrack({ track, work, queue }) {
    currentTrack.value = track;
    currentWork.value = work;
    playQueue.value = queue || [track];
    queueIndex.value = playQueue.value.findIndex((t) => t.id === track.id);
    if (queueIndex.value === -1) {
      playQueue.value = [track];
      queueIndex.value = 0;
    }
    playerVisible.value = true;
    isPlaying.value = true;
    // 记录播放次数与播放历史
    window.electronAPI.updatePlayCount(work.id);
    window.electronAPI.addPlayHistory({ trackId: track.id, workId: work.id });
  }

  /** 播放下一首（列表循环模式自动回绕） */
  function playNext() {
    if (playQueue.value.length === 0) return;
    let idx = queueIndex.value + 1;
    if (idx >= playQueue.value.length) idx = 0;
    queueIndex.value = idx;
    currentTrack.value = playQueue.value[idx];
  }

  /** 播放上一首（列表循环模式自动回绕） */
  function playPrev() {
    if (playQueue.value.length === 0) return;
    let idx = queueIndex.value - 1;
    if (idx < 0) idx = playQueue.value.length - 1;
    queueIndex.value = idx;
    currentTrack.value = playQueue.value[idx];
  }

  /** 关闭播放器 */
  function closePlayer() {
    playerVisible.value = false;
    isPlaying.value = false;
  }

  /** 设置音量（0-1 夹取） */
  function setVolume(val) {
    volume.value = Math.max(0, Math.min(1, val));
  }

  /** 设置播放模式 */
  function setPlayMode(mode) {
    playMode.value = mode;
  }

  /** 设置当前播放时间（秒） */
  function setCurrentTime(time) {
    currentTime.value = time;
  }

  /** 设置音频总时长（秒） */
  function setDuration(dur) {
    duration.value = dur;
  }

  /** 设置播放 / 暂停状态 */
  function setIsPlaying(val) {
    isPlaying.value = val;
  }

  /** 递增播放列表版本号（用于侧边栏响应式刷新） */
  function bumpPlaylistVersion() {
    playlistVersion.value++;
  }

  /** 递增作品版本号（用于音声库 / 详情页响应式刷新） */
  function bumpWorksVersion() {
    worksVersion.value++;
  }

  return {
    // 状态
    isDarkMode,
    sidebarVisible,
    scanning,
    scanResult,
    scanModalVisible,
    playerVisible,
    currentTrack,
    currentWork,
    playQueue,
    queueIndex,
    playMode,
    volume,
    isPlaying,
    currentTime,
    duration,
    worksCache,
    lastSearchQuery,
    lastSortOption,
    lastSortOrder,
    playlistVersion,
    worksVersion,
    // Getters
    currentTrackInfo,
    hasNext,
    hasPrev,
    // Actions
    toggleDarkMode,
    toggleSidebar,
    toggleScanModal,
    setScanning,
    setScanResult,
    startScan,
    playTrack,
    playNext,
    playPrev,
    closePlayer,
    setVolume,
    setPlayMode,
    setCurrentTime,
    setDuration,
    setIsPlaying,
    bumpPlaylistVersion,
    bumpWorksVersion,
  };
});
