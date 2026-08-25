<template>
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
          <span class="meta-item" v-if="work.circle">
            <span class="meta-label">社团:</span> {{ work.circle }}
          </span>
          <span class="meta-item" v-if="work.artist">
            <span class="meta-label">声优:</span> {{ work.artist }}
          </span>
          <span class="meta-item">
            <span class="meta-label">时长:</span> {{ formatDuration(work.duration) }}
          </span>
          <span class="meta-item" v-if="work.rating > 0">
            <span class="material-symbols-outlined" style="font-size: 16px; color: #f59e0b;">star</span>
            {{ work.rating.toFixed(1) }}
          </span>
          <span class="meta-item">
            <span class="meta-label">播放:</span> {{ work.play_count || 0 }} 次
          </span>
        </div>
        <div class="work-detail-tags">
          <span class="tag-chip" v-for="tag in work.tags" :key="tag" @click="filterByTag(tag)">{{ tag }}</span>
          <span v-if="!work.tags || work.tags.length === 0" style="font-size: 13px; color: var(--text-muted);">暂无标签</span>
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
          <button class="btn btn-outline" @click="showEditModal = true">
            <span class="material-symbols-outlined">edit</span>
            编辑元数据
          </button>
          <button class="btn btn-outline" @click="showPlaylistModal = true">
            <span class="material-symbols-outlined">playlist_add</span>
            添加到播放列表
          </button>
        </div>
        <div style="margin-top: 8px; font-size: 12px; color: var(--text-muted);">
          {{ work.folder_path }}
        </div>
      </div>
    </div>

    <!-- Tracks -->
    <TrackList
      :tracks="work.tracks || []"
      :work="work"
      @play-track="handlePlayTrack"
    />

    <!-- Edit metadata modal -->
    <div v-if="showEditModal" class="modal-overlay" @click.self="showEditModal = false">
      <div class="modal-card">
        <h3>编辑元数据</h3>
        <div class="modal-field">
          <label>作品标题</label>
          <input v-model="editForm.title" type="text" />
        </div>
        <div class="modal-field">
          <label>社团</label>
          <input v-model="editForm.circle" type="text" />
        </div>
        <div class="modal-field">
          <label>声优</label>
          <input v-model="editForm.artist" type="text" />
        </div>
        <div class="modal-field">
          <label>评分 (0-5)</label>
          <input v-model="editForm.rating" type="number" min="0" max="5" step="0.1" />
        </div>
        <div class="modal-field">
          <label>标签（逗号分隔）</label>
          <input v-model="editForm.tagsText" type="text" placeholder="ASMR, 添い寝, 耳舐め" />
        </div>
        <div class="modal-actions">
          <button class="btn btn-outline" @click="showEditModal = false">取消</button>
          <button class="btn btn-primary" @click="saveMetadata">保存</button>
        </div>
      </div>
    </div>

    <!-- Add to playlist modal -->
    <div v-if="showPlaylistModal" class="modal-overlay" @click.self="showPlaylistModal = false">
      <div class="modal-card">
        <h3>添加到播放列表</h3>
        <div v-if="playlists.length === 0" style="font-size:13px;color:var(--text-muted);margin-bottom:12px;">暂无播放列表，请先新建</div>
        <div
          v-for="pl in playlists"
          :key="pl.id"
          class="playlist-option"
          @click="addToPlaylist(pl)"
        >
          <span class="material-symbols-outlined" style="font-size:18px;">playlist_play</span>
          <span>{{ pl.name }}</span>
        </div>
        <div class="modal-actions">
          <input v-model="newPlaylistName" type="text" placeholder="新列表名称" @keyup.enter="createAndAdd" style="flex:1;margin-right:8px;" />
          <button class="btn btn-primary" @click="createAndAdd">新建并添加</button>
          <button class="btn btn-outline" @click="showPlaylistModal = false">关闭</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Loading -->
  <div v-else-if="loading" class="empty-state">
    <div class="scan-spinner" style="margin: 0 auto 16px;"></div>
    <p>加载中...</p>
  </div>

  <!-- Error -->
  <div v-else class="empty-state">
    <div class="empty-icon">
      <span class="material-symbols-outlined" style="font-size: 64px;">error_outline</span>
    </div>
    <h3>作品未找到</h3>
    <p>无法找到该作品，可能已被删除。</p>
    <button class="btn btn-primary" @click="$router.push('/')">返回列表</button>
  </div>
</template>

<script>
import { ref, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "../store.js";
import TrackList from "../components/TrackList.vue";

export default {
  name: "WorkDetail",
  components: { TrackList },
  props: {
    id: [String, Number],
  },
  setup(props) {
    const route = useRoute();
    const router = useRouter();
    const store = useAppStore();

    const work = ref(null);
    const loading = ref(true);
    const coverUrl = ref(null);
    const showEditModal = ref(false);
    const showPlaylistModal = ref(false);
    const playlists = ref([]);
    const newPlaylistName = ref("");
    const editForm = ref({ title: "", circle: "", artist: "", rating: 0, tagsText: "" });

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

    function handlePlayTrack(data) {
      store.playTrack(data);
    }

    function playAll() {
      if (work.value?.tracks?.length > 0) {
        store.playTrack({
          track: work.value.tracks[0],
          work: work.value,
          queue: work.value.tracks,
        });
      }
    }

    async function toggleFavorite() {
      if (!work.value) return;
      const isFav = await window.electronAPI.toggleFavorite(work.value.id);
      work.value.isFavorite = isFav;
    }

    async function openFolder() {
      if (!work.value?.folder_path) return;
      const res = await window.electronAPI.openPath(work.value.folder_path);
      if (!res.success) alert("无法打开文件夹: " + (res.error || "未知错误"));
    }

    function openEdit() {
      editForm.value = {
        title: work.value.title || "",
        circle: work.value.circle || "",
        artist: work.value.artist || "",
        rating: work.value.rating || 0,
        tagsText: (work.value.tags || []).join(", "),
      };
      showEditModal.value = true;
    }

    async function saveMetadata() {
      try {
        await window.electronAPI.updateWork(work.value.id, {
          title: editForm.value.title,
          circle: editForm.value.circle,
          artist: editForm.value.artist,
          rating: parseFloat(editForm.value.rating) || 0,
          tags: JSON.stringify(editForm.value.tagsText.split(",").map(s => s.trim()).filter(Boolean)),
        });
        showEditModal.value = false;
        await loadWork();
      } catch (e) {
        alert("保存失败: " + e.message);
      }
    }

    async function loadPlaylists() {
      try {
        playlists.value = await window.electronAPI.getPlaylists();
      } catch (e) {
        console.error(e);
      }
    }

    async function addToPlaylist(pl) {
      const track = store.currentTrack && store.currentTrack.work_id === work.value.id
        ? store.currentTrack
        : work.value.tracks[0];
      if (!track) return;
      try {
        await window.electronAPI.addToPlaylist({ playlistId: pl.id, trackId: track.id, workId: work.value.id });
        showPlaylistModal.value = false;
      } catch (e) {
        alert("添加失败: " + e.message);
      }
    }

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

    function filterByTag(tag) {
      router.push({ path: "/", query: { tags: tag } });
    }

    function formatDuration(seconds) {
      if (!seconds) return "0:00";
      const h = Math.floor(seconds / 3600);
      const m = Math.floor((seconds % 3600) / 60);
      const s = seconds % 60;
      if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      return `${m}:${String(s).padStart(2, "0")}`;
    }

    watch(
      () => props.id || route.params.id,
      () => loadWork()
    );

    onMounted(() => {
      loadWork();
      loadPlaylists();
    });

    return {
      work, loading, coverUrl, showEditModal, showPlaylistModal, playlists, newPlaylistName, editForm,
      handlePlayTrack, playAll, toggleFavorite, openFolder, openEdit, saveMetadata,
      addToPlaylist, createAndAdd, filterByTag, formatDuration,
    };
  },
};
</script>
