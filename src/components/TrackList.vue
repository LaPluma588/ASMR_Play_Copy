<template>
  <div class="track-section">
    <h2 v-if="showTitle">音轨列表 ({{ tracks.length }})</h2>
    <div class="track-list">
      <div
        v-for="(track, index) in tracks"
        :key="track.id"
        class="track-item"
        :class="{ playing: currentTrackId === track.id }"
        @click="$emit('play-track', { track, work, queue: tracks })"
      >
        <span class="track-number">{{ track.track_number || index + 1 }}</span>
        <button class="track-play-btn" @click.stop="$emit('play-track', { track, work, queue: tracks })">
          <span class="material-symbols-outlined">{{ currentTrackId === track.id && isPlaying ? "pause" : "play_arrow" }}</span>
        </button>
        <span class="track-title" :title="track.title">{{ track.title || "未知音轨" }}</span>
        <span class="track-duration">{{ formatDuration(track.duration) }}</span>
      </div>
    </div>
  </div>
</template>

<script>
import { computed } from "vue";
import { useAppStore } from "../store.js";

export default {
  name: "TrackList",
  props: {
    tracks: { type: Array, required: true },
    work: { type: Object, required: true },
    showTitle: { type: Boolean, default: true },
  },
  emits: ["play-track"],
  setup() {
    const store = useAppStore();

    const currentTrackId = computed(() => store.currentTrack?.id);
    const isPlaying = computed(() => store.isPlaying);

    function formatDuration(seconds) {
      if (!seconds) return "0:00";
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    return { currentTrackId, isPlaying, formatDuration };
  },
};
</script>
