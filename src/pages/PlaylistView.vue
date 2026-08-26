<template>
  <div class="playlist-page">
    <div class="playlist-header">
      <div>
        <h1>{{ playlist ? playlist.name : "播放列表" }}</h1>
        <p v-if="items.length > 0" style="color: var(--text-muted); font-size: 13px;">共 {{ items.length }} 个音轨</p>
      </div>
      <div class="playlist-actions">
        <button class="btn btn-primary" @click="playAll" :disabled="items.length === 0">
          <span class="material-symbols-outlined">play_arrow</span>
          播放全部
        </button>
        <button class="btn btn-outline" @click="deletePlaylist">
          <span class="material-symbols-outlined">delete</span>
          删除列表
        </button>
      </div>
    </div>

    <div v-if="items.length > 0" class="track-list" style="margin-top: 16px;">
      <div
        v-for="(item, index) in items"
        :key="item.id"
        class="track-item"
        :class="{ playing: currentTrackId === item.track_id }"
        @click="playItem(item)"
      >
        <span class="track-number">{{ index + 1 }}</span>
        <button class="track-play-btn" @click.stop="playItem(item)">
          <span class="material-symbols-outlined">{{ currentTrackId === item.track_id && isPlaying ? "pause" : "play_arrow" }}</span>
        </button>
        <div class="track-cover-mini" v-if="item.cover_url">
          <img :src="item.cover_url" style="width:36px;height:36px;border-radius:4px;object-fit:cover;" />
        </div>
        <div class="track-cover-mini no-cover" v-else>
          <span class="material-symbols-outlined" style="font-size:18px;">music_note</span>
        </div>
        <div style="flex:1;overflow:hidden;">
          <div class="track-title" :title="item.track_title">{{ item.track_title || "未知音轨" }}</div>
          <div style="font-size:12px;color:var(--text-muted);">{{ item.work_title }}</div>
        </div>
        <span class="track-duration">{{ formatDuration(item.duration) }}</span>
        <button class="mini-icon-btn" @click.stop="removeItem(item)" title="从列表移除">
          <span class="material-symbols-outlined" style="font-size:16px;">remove_circle_outline</span>
        </button>
      </div>
    </div>

    <div v-else class="empty-state">
      <div class="empty-icon">
        <span class="material-symbols-outlined" style="font-size:64px;">playlist_add</span>
      </div>
      <h3>列表为空</h3>
      <p>在作品详情页点击「添加到播放列表」即可加入音轨</p>
    </div>
  </div>
</template>

<script>
import { ref, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "../store.js";

export default {
  name: "PlaylistView",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const store = useAppStore();

    const playlist = ref(null);
    const items = ref([]);
    const loading = ref(false);

    const currentTrackId = computed(() => store.currentTrack?.id);
    const isPlaying = computed(() => store.isPlaying);

    async function loadPlaylist() {
      loading.value = true;
      try {
        const id = route.params.id;
        const playlists = await window.electronAPI.getPlaylists();
        playlist.value = playlists.find(p => String(p.id) === String(id)) || null;
        const raw = await window.electronAPI.getPlaylistItems(id);
        items.value = await Promise.all(raw.map(async (item) => {
          const coverUrl = item.cover_path
            ? await window.electronAPI.getCoverUrl(item.cover_path).catch(() => null)
            : null;
          return { ...item, cover_url: coverUrl };
        }));
      } catch (e) {
        console.error("Failed to load playlist:", e);
      } finally {
        loading.value = false;
      }
    }

    function playItem(item) {
      const queue = items.value.map(i => ({
        id: i.track_id,
        title: i.track_title,
        file_path: i.file_path,
        duration: i.duration,
        work_id: i.work_id
      }));
      const track = queue.find(t => t.id === item.track_id) || queue[0];
      const work = {
        id: item.work_id,
        title: item.work_title,
        cover_path: item.cover_path,
        circle: "",
        artist: ""
      };
      store.playTrack({ track, work, queue });
    }

    function playAll() {
      if (items.value.length > 0) playItem(items.value[0]);
    }

    async function removeItem(item) {
      try {
        await window.electronAPI.removePlaylistItem(item.id);
        store.bumpPlaylistVersion();
        await loadPlaylist();
      } catch (e) {
        alert("移除失败: " + e.message);
      }
    }

    async function deletePlaylist() {
      if (!playlist.value) return;
      if (!confirm(`确定删除播放列表「${playlist.value.name}」？`)) return;
      try {
        await window.electronAPI.deletePlaylist(playlist.value.id);
        store.bumpPlaylistVersion();
        router.push("/");
      } catch (e) {
        alert("删除失败: " + e.message);
      }
    }

    function formatDuration(seconds) {
      if (!seconds) return "0:00";
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    onMounted(loadPlaylist);

    return {
      playlist, items, loading, currentTrackId, isPlaying,
      playItem, playAll, removeItem, deletePlaylist, formatDuration
    };
  }
};
</script>
