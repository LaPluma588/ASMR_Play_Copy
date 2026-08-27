<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="playlist-page">
    <div class="playlist-header">
      <div>
        <h1>播放历史</h1>
        <p v-if="items.length > 0" style="color: var(--text-muted); font-size: 13px">共 {{ items.length }} 条记录</p>
      </div>
    </div>

    <div v-if="items.length > 0" class="track-list" style="margin-top: 16px">
      <div
        v-for="(item, index) in items"
        :key="item.id"
        class="track-item"
        :class="{ playing: currentTrackId === item.track_id }"
        @click="playItem(item)"
      >
        <span class="track-number">{{ index + 1 }}</span>
        <button class="track-play-btn" @click.stop="playItem(item)">
          <span class="material-symbols-outlined">{{
            currentTrackId === item.track_id && isPlaying ? "pause" : "play_arrow"
          }}</span>
        </button>
        <div class="track-cover-mini" v-if="item.cover_path">
          <img :src="item.cover_url || ''" style="width: 36px; height: 36px; border-radius: 4px; object-fit: cover" />
        </div>
        <div style="flex: 1; overflow: hidden">
          <div class="track-title" :title="item.track_title">{{ item.track_title || "未知音轨" }}</div>
          <div style="font-size: 12px; color: var(--text-muted)">{{ item.work_title }}</div>
        </div>
        <span style="font-size: 11px; color: var(--text-muted); margin-right: 12px; white-space: nowrap">{{
          timeAgo(item.played_at)
        }}</span>
        <span class="track-duration">{{ formatDuration(item.duration) }}</span>
      </div>
    </div>

    <div v-else class="empty-state">
      <div class="empty-icon">
        <span class="material-symbols-outlined" style="font-size: 64px">history</span>
      </div>
      <h3>暂无播放历史</h3>
      <p>播放音声后，历史记录会出现在这里</p>
    </div>
  </div>
</template>

<script setup>
/**
 * HistoryView — 播放历史页
 * 按播放时间倒序展示历史音轨（带封面缩略图、相对时间），点击即可重新播放。
 */
import { ref, computed, onMounted } from "vue";
import { useAppStore } from "@/store.js";

defineOptions({ name: "HistoryView" });

const store = useAppStore();
const items = ref([]); // 播放历史记录（含封面 URL）
const loading = ref(false); // 加载中状态

const currentTrackId = computed(() => store.currentTrack?.id);
const isPlaying = computed(() => store.isPlaying);

/** 加载播放历史（按播放时间倒序） */
async function loadHistory() {
  loading.value = true;
  try {
    const raw = await window.electronAPI.getPlayHistory();
    items.value = await Promise.all(
      raw.map(async (h) => {
        const coverUrl = h.cover_path ? await window.electronAPI.getCoverUrl(h.cover_path).catch(() => null) : null;
        return {
          ...h,
          cover_url: coverUrl,
        };
      })
    );
  } catch (e) {
    console.error("Failed to load history:", e);
  } finally {
    loading.value = false;
  }
}

/** 播放历史中的音轨（单曲队列） */
function playItem(item) {
  const track = {
    id: item.track_id,
    title: item.track_title,
    file_path: "",
    duration: item.duration,
    work_id: item.work_id,
  };
  const work = {
    id: item.work_id,
    title: item.work_title,
    cover_path: item.cover_path,
    circle: "",
    artist: "",
  };
  store.playTrack({ track, work, queue: [track] });
}

/** 相对时间（如「3分钟前」） */
function timeAgo(dateStr) {
  if (!dateStr) return "";
  const now = Date.now();
  const then = new Date(dateStr + "Z").getTime();
  const diff = Math.floor((now - then) / 1000);
  if (diff < 60) return "刚刚";
  if (diff < 3600) return Math.floor(diff / 60) + "分钟前";
  if (diff < 86400) return Math.floor(diff / 3600) + "小时前";
  if (diff < 2592000) return Math.floor(diff / 86400) + "天前";
  return new Date(dateStr).toLocaleDateString();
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

onMounted(loadHistory);
</script>
