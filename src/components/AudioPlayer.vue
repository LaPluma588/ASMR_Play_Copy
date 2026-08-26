<template>
  <Transition name="player-swap" mode="out-in">
    <!-- Footer (collapsed) - spans main content width -->
    <div v-if="visible && collapsed" class="player-footer" :style="footerStyle">
      <div class="footer-progress" @click="seekTo($event, footerProgressBar)">
        <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
      </div>
      <div class="footer-main">
        <div class="footer-info" @click="expanded">
          <img v-if="coverUrl" :src="coverUrl" class="footer-cover" />
          <div v-else class="footer-cover footer-no-cover">
            <span class="material-symbols-outlined">music_note</span>
          </div>
          <div class="footer-titles">
            <div class="footer-track">{{ currentTrack?.title || "未播放" }}</div>
            <div class="footer-work">{{ currentWork?.title || "" }}</div>
          </div>
        </div>

        <div class="footer-controls">
          <button class="ctrl-btn" @click.stop="prevTrack" title="上一首">
            <span class="material-symbols-outlined">skip_previous</span>
          </button>
          <button class="ctrl-btn play-btn" @click.stop="togglePlay" title="播放/暂停">
            <span class="material-symbols-outlined">{{ isPlaying ? "pause" : "play_arrow" }}</span>
          </button>
          <button class="ctrl-btn" @click.stop="nextTrack" title="下一首">
            <span class="material-symbols-outlined">skip_next</span>
          </button>
        </div>

        <div class="footer-right">
          <span class="vol-icon material-symbols-outlined" @click.stop="toggleMute" title="静音">
            {{ volume === 0 || isMuted ? "volume_off" : volume < 0.5 ? "volume_down" : "volume_up" }}
          </span>
          <button class="mini-btn" @click.stop="expanded" title="展开">
            <span class="material-symbols-outlined">open_in_full</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Floating panel (expanded, bottom-right) -->
    <div v-else-if="visible" class="audio-player-overlay">
      <div class="player-collapse-bar" @click="collapsed = true" title="收起">
        <span class="collapse-line"></span>
      </div>

      <div class="player-body">
        <div class="player-cover-row">
          <img v-if="coverUrl" :src="coverUrl" class="player-cover" />
          <div v-else class="player-cover" style="display:flex;align-items:center;justify-content:center;font-size:24px;color:var(--text-muted);">
            <span class="material-symbols-outlined">music_note</span>
          </div>
          <div class="player-track-info">
            <div class="track-name">{{ currentTrack?.title || "未选择音轨" }}</div>
            <div class="work-name">{{ currentWork?.title || "" }}</div>
          </div>
          <button class="mini-btn" @click="$emit('close')" title="关闭">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <!-- Progress bar -->
        <div class="player-progress">
          <div class="progress-bar" ref="progressBar" @click="seekTo($event, progressBar)">
            <div class="progress-fill" :style="{ width: progressPercent + '%' }"></div>
          </div>
          <div class="progress-times">
            <span>{{ formatTime(currentTime) }}</span>
            <span>{{ formatTime(duration) }}</span>
          </div>
        </div>

        <!-- Controls -->
        <div class="player-controls">
          <button class="ctrl-btn" @click="prevTrack" title="上一首">
            <span class="material-symbols-outlined">skip_previous</span>
          </button>
          <button class="ctrl-btn" @click="rewind" title="后退 5秒">
            <span class="material-symbols-outlined">replay_5</span>
          </button>
          <button class="ctrl-btn play-btn" @click="togglePlay">
            <span class="material-symbols-outlined">{{ isPlaying ? "pause" : "play_arrow" }}</span>
          </button>
          <button class="ctrl-btn" @click="forward" title="前进 30秒">
            <span class="material-symbols-outlined">forward_30</span>
          </button>
          <button class="ctrl-btn" @click="nextTrack" title="下一首">
            <span class="material-symbols-outlined">skip_next</span>
          </button>
        </div>

        <!-- Play mode & Volume -->
        <div class="player-volume">
          <span class="vol-icon material-symbols-outlined" @click="toggleMute" title="静音">
            {{ volume === 0 || isMuted ? "volume_off" : volume < 0.5 ? "volume_down" : "volume_up" }}
          </span>
          <input
            type="range"
            class="vol-slider"
            min="0"
            max="1"
            step="0.01"
            :value="isMuted ? 0 : volume"
            @input="onVolumeChange"
          />
          <button class="ctrl-btn" :class="{ 'active-mode': playMode === 'shuffle' }" @click="cyclePlayMode" :title="playModeLabel" style="width: 28px; height: 28px; font-size: 16px;">
            <span class="material-symbols-outlined">{{ playModeIcon }}</span>
          </button>
        </div>

        <div class="player-footer-actions">
          <button class="footer-btn" @click="showQueue = !showQueue">
            {{ showQueue ? "隐藏队列" : "播放队列 (" + playQueue.length + ")" }}
          </button>
        </div>

        <!-- Queue -->
        <div v-if="showQueue" style="margin-top: 8px; max-height: 160px; overflow-y: auto;">
          <div
            v-for="(t, i) in playQueue"
            :key="t.id"
            style="display:flex;align-items:center;gap:8px;padding:4px 8px;border-radius:4px;font-size:12px;cursor:pointer;"
            :style="{ background: i === queueIndex ? 'var(--accent-light)' : 'transparent' }"
            @click="jumpToTrack(i)"
          >
            <span style="color:var(--text-muted);width:16px;">{{ i + 1 }}</span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">{{ t.title }}</span>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<script>
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useAppStore } from "../store.js";

export default {
  name: "AudioPlayer",
  props: {
    track: Object,
    work: Object,
    visible: Boolean,
  },
  emits: ["close", "next", "prev"],
  setup(props, { emit }) {
    const store = useAppStore();
    const collapsed = ref(false);
    const showQueue = ref(false);
    const coverUrl = ref(null);
    const audioContext = ref(null);
    const audioElement = ref(null);
    const gainNode = ref(null);
    const isMuted = ref(false);
    const prevVolume = ref(0.8);
    const progressBar = ref(null);
    const footerProgressBar = ref(null);

    // Derive state from store
    const currentTrack = computed(() => store.currentTrack);
    const currentWork = computed(() => store.currentWork);
    const isPlaying = computed(() => store.isPlaying);
    const currentTime = computed(() => store.currentTime);
    const duration = computed(() => store.duration);
    const volume = computed(() => store.volume);
    const playMode = computed(() => store.playMode);
    const playQueue = computed(() => store.playQueue);
    const queueIndex = computed(() => store.queueIndex);

    const footerStyle = computed(() => ({
      left: store.sidebarVisible ? "240px" : "0",
    }));

    const progressPercent = computed(() => {
      if (duration.value === 0) return 0;
      return (currentTime.value / duration.value) * 100;
    });

    const playModeIcon = computed(() => {
      if (playMode.value === "shuffle") return "shuffle";
      if (playMode.value === "single-loop") return "repeat_one";
      return "repeat";
    });

    const playModeLabel = computed(() => {
      if (playMode.value === "shuffle") return "随机播放";
      if (playMode.value === "single-loop") return "单曲循环";
      return "列表循环";
    });

    function expanded() {
      collapsed.value = false;
    }

    watch(
      () => props.work?.cover_path,
      async (path) => {
        if (path) {
          try {
            coverUrl.value = await window.electronAPI.getCoverUrl(path);
          } catch {
            coverUrl.value = null;
          }
        } else {
          coverUrl.value = null;
        }
      },
      { immediate: true }
    );

    // Audio engine
    function initAudio() {
      if (!audioElement.value) {
        audioElement.value = new Audio();
        audioContext.value = new (window.AudioContext || window.webkitAudioContext)();
        const source = audioContext.value.createMediaElementSource(audioElement.value);
        gainNode.value = audioContext.value.createGain();
        source.connect(gainNode.value);
        gainNode.value.connect(audioContext.value.destination);
        gainNode.value.gain.value = store.volume;

        audioElement.value.addEventListener("timeupdate", () => {
          store.setCurrentTime(audioElement.value.currentTime);
        });
        audioElement.value.addEventListener("loadedmetadata", () => {
          store.setDuration(audioElement.value.duration || 0);
        });
        audioElement.value.addEventListener("ended", () => {
          handleTrackEnd();
        });
        audioElement.value.addEventListener("play", () => store.setIsPlaying(true));
        audioElement.value.addEventListener("pause", () => store.setIsPlaying(false));
      }
    }

    function handleTrackEnd() {
      const q = playQueue.value;
      if (!q.length) return;
      if (playMode.value === "single-loop") {
        audioElement.value.currentTime = 0;
        audioElement.value.play();
        return;
      }
      let nextIdx;
      if (playMode.value === "shuffle") {
        nextIdx = Math.floor(Math.random() * q.length);
      } else {
        nextIdx = queueIndex.value + 1;
        if (nextIdx >= q.length) nextIdx = 0; // list-loop wraps
      }
      const track = q[nextIdx];
      if (track) {
        store.playTrack({ track, work: currentWork.value, queue: q });
      }
    }

    watch(
      () => props.track,
      async (track) => {
        if (!track) return;
        initAudio();
        try {
          const url = await window.electronAPI.getFileUrl(track.file_path);
          audioElement.value.src = url;
          audioElement.value.load();
          if (store.isPlaying) {
            audioElement.value.play().catch(() => {});
          }
        } catch (e) {
          console.error("Failed to load audio:", e);
        }
      },
      { immediate: false }
    );

    watch(
      () => store.volume,
      (val) => {
        if (gainNode.value) {
          gainNode.value.gain.value = val;
        }
        if (audioElement.value) {
          audioElement.value.volume = val;
        }
      }
    );

    function togglePlay() {
      if (!audioElement.value) return;
      initAudio();
      if (audioElement.value.paused) {
        audioElement.value.play().catch(() => {});
        if (audioContext.value?.state === "suspended") {
          audioContext.value.resume();
        }
      } else {
        audioElement.value.pause();
      }
    }

    function seekTo(e, barEl) {
      if (!audioElement.value || !barEl) return;
      const rect = barEl.getBoundingClientRect();
      const percent = (e.clientX - rect.left) / rect.width;
      const time = percent * duration.value;
      audioElement.value.currentTime = time;
      store.setCurrentTime(time);
    }

    function rewind() {
      if (audioElement.value) {
        audioElement.value.currentTime = Math.max(0, audioElement.value.currentTime - 5);
      }
    }

    function forward() {
      if (audioElement.value) {
        audioElement.value.currentTime = Math.min(duration.value, audioElement.value.currentTime + 30);
      }
    }

    function prevTrack() {
      emit("prev");
    }

    function nextTrack() {
      emit("next");
    }

    function jumpToTrack(index) {
      const track = playQueue.value[index];
      if (track) {
        store.playTrack({ track, work: currentWork.value, queue: playQueue.value });
      }
    }

    function onVolumeChange(e) {
      const val = parseFloat(e.target.value);
      store.setVolume(val);
      if (val > 0) isMuted.value = false;
    }

    function toggleMute() {
      if (isMuted.value) {
        store.setVolume(prevVolume.value);
        isMuted.value = false;
      } else {
        prevVolume.value = store.volume;
        store.setVolume(0);
        isMuted.value = true;
      }
    }

    function cyclePlayMode() {
      const modes = ["list-loop", "single-loop", "shuffle"];
      const idx = modes.indexOf(playMode.value);
      store.setPlayMode(modes[(idx + 1) % modes.length]);
    }

    function formatTime(seconds) {
      if (!seconds || isNaN(seconds)) return "0:00";
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = Math.floor(seconds % 60);
      if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    // Keyboard shortcuts
    function handleKeydown(e) {
      if (!props.visible) return;
      if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

      switch (e.code) {
        case "Space":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowLeft":
          e.preventDefault();
          rewind();
          break;
        case "ArrowRight":
          e.preventDefault();
          forward();
          break;
        case "ArrowUp":
          e.preventDefault();
          store.setVolume(Math.min(1, store.volume + 0.1));
          break;
        case "ArrowDown":
          e.preventDefault();
          store.setVolume(Math.max(0, store.volume - 0.1));
          break;
      }
    }

    onMounted(() => {
      window.addEventListener("keydown", handleKeydown);
    });

    onUnmounted(() => {
      window.removeEventListener("keydown", handleKeydown);
      if (audioElement.value) {
        audioElement.value.pause();
        audioElement.value = null;
      }
    });

    return {
      collapsed, expanded,
      showQueue,
      coverUrl,
      isMuted,
      progressBar,
      footerProgressBar,
      footerStyle,
      currentTrack,
      currentWork,
      isPlaying,
      currentTime,
      duration,
      volume,
      playMode,
      playQueue,
      queueIndex,
      progressPercent,
      playModeIcon,
      playModeLabel,
      togglePlay,
      seekTo,
      rewind,
      forward,
      prevTrack,
      nextTrack,
      jumpToTrack,
      onVolumeChange,
      toggleMute,
      cyclePlayMode,
      formatTime,
    };
  },
};
</script>
