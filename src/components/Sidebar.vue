<template>
  <aside class="sidebar" :class="{ hidden: !visible }">
    <div class="sidebar-inner">
      <div class="sidebar-section">
        <div class="sidebar-section-title">浏览</div>
        <div class="sidebar-item" :class="{ active: $route.path === '/' && !$route.query.favorites }" @click="$emit('select', 'home')">
          <span class="material-symbols-outlined mat-icon">library_music</span>
          <span>我的音声库</span>
        </div>
        <div class="sidebar-item" :class="{ active: $route.query.favorites }" @click="$emit('select', 'favorites')">
          <span class="material-symbols-outlined mat-icon">favorite</span>
          <span>我的收藏</span>
        </div>
        <div class="sidebar-item" :class="{ active: $route.path === '/history' }" @click="$emit('select', 'history')">
          <span class="material-symbols-outlined mat-icon">history</span>
          <span>播放历史</span>
        </div>
      </div>

      <div class="sidebar-divider"></div>

      <div class="sidebar-section">
        <div class="sidebar-section-title" style="display:flex;align-items:center;justify-content:space-between;">
          <span>播放列表</span>
          <button class="mini-icon-btn" @click="showNewInput = true" title="新建播放列表">
            <span class="material-symbols-outlined" style="font-size:16px;">add</span>
          </button>
        </div>
        <div v-if="showNewInput" class="sidebar-item" style="padding: 4px 8px;">
          <input
            ref="newInput"
            v-model="newName"
            type="text"
            placeholder="列表名称"
            @keyup.enter="createPlaylist"
            @blur="cancelNew"
            style="flex:1;font-size:12px;padding:4px 6px;width:100%;box-sizing:border-box;"
          />
        </div>
        <div v-if="playlists.length === 0 && !showNewInput" class="sidebar-item" style="cursor: default; color: var(--text-muted); font-size: 12px;">
          暂无播放列表
        </div>
        <div
          v-for="pl in playlists"
          :key="pl.id"
          class="sidebar-item"
          :class="{ active: $route.path === '/playlist/' + pl.id }"
          @click="selectPlaylist(pl)"
        >
          <span class="material-symbols-outlined mat-icon">playlist_play</span>
          <span>{{ pl.name }}</span>
        </div>
      </div>

      <div style="margin-top: auto;">
        <div class="sidebar-divider"></div>
        <button class="sidebar-action-btn" @click="$emit('scan-folder')">
          <span class="material-symbols-outlined">add_circle</span>
          <span>导入音声</span>
        </button>
      </div>
    </div>
  </aside>
</template>

<script>
import { ref, onMounted, watch, nextTick } from "vue";
import { useRoute } from "vue-router";
import { useAppStore } from "../store.js";

export default {
  name: "AppSidebar",
  props: {
    visible: Boolean,
  },
  emits: ["select", "scan-folder"],
  setup(props, { emit }) {
    const route = useRoute();
    const store = useAppStore();
    const playlists = ref([]);
    const showNewInput = ref(false);
    const newName = ref("");
    const newInput = ref(null);

    async function loadPlaylists() {
      try {
        playlists.value = await window.electronAPI.getPlaylists();
      } catch (e) {
        console.error("Failed to load playlists:", e);
      }
    }

    async function createPlaylist() {
      const name = newName.value.trim();
      if (!name) return;
      try {
        await window.electronAPI.createPlaylist(name);
        newName.value = "";
        showNewInput.value = false;
        store.bumpPlaylistVersion();
        await loadPlaylists();
      } catch (e) {
        alert("创建失败: " + e.message);
      }
    }

    function cancelNew() {
      if (!newName.value.trim()) {
        showNewInput.value = false;
        newName.value = "";
      }
    }

    function selectPlaylist(pl) {
      emit("select", { id: pl.id, name: pl.name });
    }

    watch(() => showNewInput.value, async (val) => {
      if (val) await nextTick();
      if (val && newInput.value) newInput.value.focus();
    });

    watch(() => store.playlistVersion, () => loadPlaylists());

    onMounted(loadPlaylists);

    return { playlists, createPlaylist, selectPlaylist, cancelNew, route, showNewInput, newName, newInput };
  },
};
</script>
