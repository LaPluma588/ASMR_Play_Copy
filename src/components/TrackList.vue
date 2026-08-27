<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="track-section">
    <h2 v-if="showTitle">音轨列表 ({{ tracks.length }})</h2>
    <div class="track-list">
      <div
        v-for="(track, index) in tracks"
        :key="track.id"
        class="track-item"
        :class="{ playing: currentTrackId === track.id }"
        @click="handlePlayTrack(track)"
      >
        <span class="track-number">{{ track.track_number || index + 1 }}</span>
        <button class="track-play-btn" @click.stop="handlePlayTrack(track)">
          <span class="material-symbols-outlined">{{
            currentTrackId === track.id && isPlaying ? "pause" : "play_arrow"
          }}</span>
        </button>
        <span class="track-title" :title="track.title">{{ track.title || "未知音轨" }}</span>
        <span class="track-duration">{{ formatDuration(track.duration) }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * TrackList — 音轨列表（作品详情页 / 播放列表 / 播放历史共用样式）
 * 点击音轨或播放按钮即触发 play-track 事件，将整轨列表作为播放队列。
 */
import { computed } from "vue";
import { useAppStore } from "@/store.js";

defineOptions({ name: "TrackList" });
const props = defineProps({
  tracks: { type: Array, required: true },
  work: { type: Object, required: true },
  showTitle: { type: Boolean, default: true },
});
const emit = defineEmits(["play-track"]);

const store = useAppStore();

/** 当前正在播放的音轨 id */
const currentTrackId = computed(() => store.currentTrack?.id);
/** 是否播放中 */
const isPlaying = computed(() => store.isPlaying);

/** 播放指定音轨（同时把整轨列表作为播放队列） */
function handlePlayTrack(track) {
  emit("play-track", { track, work: props.work, queue: props.tracks });
}

/** 秒数 → 人类可读时长 */
function formatDuration(seconds) {
  if (!seconds) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}
</script>
