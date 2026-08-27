<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="work-detail" v-if="work">
    <div class="work-detail-header">
      <div class="work-detail-cover">
        <img v-if="coverUrl" :src="coverUrl" :alt="work.title" />
        <div v-else class="no-cover">
          <span class="material-symbols-outlined">music_note</span>
        </div>
      </div>
      <div class="work-detail-info">
        <h1>{{ work.title || "未知作品" }}</h1>
        <div class="work-detail-meta">
          <span class="meta-item" v-if="work.rj_code">
            <span class="meta-label">RJ编号:</span> {{ work.rj_code }}
          </span>
          <span class="meta-item" v-if="work.circle"> <span class="meta-label">社团:</span> {{ work.circle }} </span>
          <span class="meta-item" v-if="work.artist"> <span class="meta-label">声优:</span> {{ work.artist }} </span>
          <span class="meta-item"> <span class="meta-label">时长:</span> {{ formatDuration(work.duration) }} </span>
          <span class="meta-item" v-if="work.rating > 0">
            <span class="material-symbols-outlined" style="font-size: 16px; color: #f59e0b">star</span>
            {{ work.rating.toFixed(1) }}
          </span>
          <span class="meta-item"> <span class="meta-label">播放:</span> {{ work.play_count || 0 }} 次 </span>
        </div>
        <div class="work-detail-tags">
          <span class="tag-chip" v-for="tag in work.tags" :key="tag" @click="filterByTag(tag)">{{ tag }}</span>
          <span v-if="!work.tags || work.tags.length === 0" style="font-size: 13px; color: var(--text-muted)"
            >暂无标签</span
          >
        </div>
        <div class="work-detail-actions">
          <button class="btn btn-primary" @click="playAll">
            <span class="material-symbols-outlined">play_arrow</span>
            播放全部
          </button>
          <button class="btn" :class="work.isFavorite ? 'btn-fav active' : 'btn-outline'" @click="toggleFavorite">
            <span class="material-symbols-outlined">{{ work.isFavorite ? "favorite" : "favorite_border" }}</span>
            {{ work.isFavorite ? "已收藏" : "收藏" }}
          </button>
          <button class="btn btn-outline" @click="openFolder">
            <span class="material-symbols-outlined">folder</span>
            打开文件夹
          </button>
          <button class="btn btn-outline" @click="showPlaylistModal = true">
            <span class="material-symbols-outlined">playlist_add</span>
            添加到播放列表
          </button>
          <button class="btn btn-outline" @click="showSettingsModal = true">
            <span class="material-symbols-outlined">settings</span>
            设置
          </button>
          <button class="btn btn-outline btn-danger" @click="deleteWork">
            <span class="material-symbols-outlined">delete</span>
            从库中删除
          </button>
        </div>
        <div style="margin-top: 8px; font-size: 12px; color: var(--text-muted)">
          {{ work.folder_path }}
        </div>
      </div>
    </div>

    <!-- Tracks -->
    <TrackList :tracks="work.tracks || []" :work="work" @play-track="handlePlayTrack" />

    <!-- Add to playlist modal -->
    <div v-if="showPlaylistModal" class="modal-overlay" @mousedown.self="showPlaylistModal = false">
      <div class="modal-card">
        <h3>添加到播放列表</h3>
        <div v-if="playlists.length === 0" style="font-size: 13px; color: var(--text-muted); margin-bottom: 12px">
          暂无播放列表，请先新建
        </div>
        <div v-for="pl in playlists" :key="pl.id" class="playlist-option" @click="addToPlaylist(pl)">
          <span class="material-symbols-outlined" style="font-size: 18px">playlist_play</span>
          <span>{{ pl.name }}</span>
        </div>
        <div class="modal-actions">
          <input
            v-model="newPlaylistName"
            type="text"
            placeholder="新列表名称"
            @keyup.enter="createAndAdd"
            style="flex: 1; margin-right: 8px"
          />
          <button class="btn btn-primary" @click="createAndAdd">新建并添加</button>
          <button class="btn btn-outline" @click="showPlaylistModal = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- Settings modal -->
    <SettingsModal v-if="showSettingsModal && work" :work="work" @close="showSettingsModal = false" @saved="loadWork" />
  </div>

  <!-- Loading -->
  <div v-else-if="loading" class="empty-state">
    <div class="scan-spinner" style="margin: 0 auto 16px"></div>
    <p>加载中...</p>
  </div>

  <!-- Error -->
  <div v-else class="empty-state">
    <div class="empty-icon">
      <span class="material-symbols-outlined" style="font-size: 64px">error_outline</span>
    </div>
    <h3>作品未找到</h3>
    <p>无法找到该作品，可能已被删除。</p>
    <button class="btn btn-primary" @click="$router.push('/')">返回列表</button>
  </div>
</template>

<script setup>
/**
 * WorkDetail — 作品详情页
 * 展示封面/元数据/音轨列表，支持：播放全部、收藏、打开文件夹、添加到播放列表、设置编辑、从库中删除。
 * 通过 watch(store.worksVersion) 响应式刷新（设置保存后自动生效）。
 */
import { ref, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "@/store.js";
import TrackList from "@/components/TrackList.vue";
import SettingsModal from "@/components/SettingsModal.vue";

defineOptions({ name: "WorkDetail" });
const props = defineProps({
  id: [String, Number],
});

const route = useRoute();
const router = useRouter();
const store = useAppStore();

const work = ref(null);
const loading = ref(true);
const coverUrl = ref(null);
const showPlaylistModal = ref(false);
const showSettingsModal = ref(false);
const playlists = ref([]);
const newPlaylistName = ref("");

/** 加载作品详情（含音轨、标签、收藏状态） */
async function loadWork() {
  loading.value = true;
  try {
    const workId = props.id || route.params.id;
    const data = await window.electronAPI.getWork(workId);
    work.value = data;
    if (data?.cover_path) {
      coverUrl.value = await window.electronAPI.getCoverUrl(data.cover_path);
    }
  } catch (e) {
    console.error("Failed to load work:", e);
    work.value = null;
  } finally {
    loading.value = false;
  }
}

/** 播放音轨（由 TrackList 触发） */
function handlePlayTrack(data) {
  store.playTrack(data);
}

/** 播放全部音轨 */
function playAll() {
  if (work.value?.tracks?.length > 0) {
    store.playTrack({
      track: work.value.tracks[0],
      work: work.value,
      queue: work.value.tracks,
    });
  }
}

/** 切换收藏 */
async function toggleFavorite() {
  if (!work.value) return;
  const isFav = await window.electronAPI.toggleFavorite(work.value.id);
  work.value.isFavorite = isFav;
  store.bumpWorksVersion();
}

/** 在系统文件管理器中打开作品文件夹 */
async function openFolder() {
  if (!work.value?.folder_path) return;
  const res = await window.electronAPI.openPath(work.value.folder_path);
  if (!res.success) alert("无法打开文件夹: " + (res.error || "未知错误"));
}

/** 加载播放列表（供「添加到播放列表」模态框使用） */
async function loadPlaylists() {
  try {
    playlists.value = await window.electronAPI.getPlaylists();
  } catch (e) {
    console.error(e);
  }
}

/** 添加当前音轨到指定播放列表 */
async function addToPlaylist(pl) {
  const track =
    store.currentTrack && store.currentTrack.work_id === work.value.id ? store.currentTrack : work.value.tracks[0];
  if (!track) return;
  try {
    await window.electronAPI.addToPlaylist({ playlistId: pl.id, trackId: track.id, workId: work.value.id });
    store.bumpPlaylistVersion();
    showPlaylistModal.value = false;
  } catch (e) {
    alert("添加失败: " + e.message);
  }
}

/** 新建播放列表并添加当前音轨 */
async function createAndAdd() {
  const name = newPlaylistName.value.trim();
  if (!name) return;
  try {
    const pl = await window.electronAPI.createPlaylist(name);
    await addToPlaylist(pl);
    newPlaylistName.value = "";
  } catch (e) {
    alert("创建失败: " + e.message);
  }
}

/** 点击标签筛选同类作品 */
function filterByTag(tag) {
  router.push({ path: "/", query: { tags: tag } });
}

/** 从库中删除（仅删除数据库记录，不删除磁盘文件） */
async function deleteWork() {
  if (!work.value) return;
  if (!confirm(`确定要将「${work.value.title}」从库中删除吗？文件不会被删除。`)) return;
  try {
    await window.electronAPI.deleteWork(work.value.id);
    store.bumpWorksVersion();
    router.push("/");
  } catch (e) {
    alert("删除失败: " + e.message);
  }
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

/** 路由 id 变化时重新加载 */
watch(
  () => props.id || route.params.id,
  () => loadWork()
);

/** 作品数据变化时重新加载（设置保存等操作自动生效） */
watch(
  () => store.worksVersion,
  () => loadWork()
);

onMounted(() => {
  loadWork();
  loadPlaylists();
});
</script>
