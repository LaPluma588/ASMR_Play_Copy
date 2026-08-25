<template>
  <aside class="sidebar" :class="{ hidden: !visible }">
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
        <button class="mini-icon-btn" @click="createPlaylist" title="新建播放列表">
          <span class="material-symbols-outlined" style="font-size:16px;">add</span>
        </button>
      </div>
      <div v-if="playlists.length === 0" class="sidebar-item" style="cursor: default; color: var(--text-muted); font-size: 12px;">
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
        <span class="material-symbols-outlined">folder_open</span>
        <span>扫描文件夹</span>
      </button>
    </div>
  </aside>
</template>

<script>
import { ref, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";

export default {
  name: "AppSidebar",
  props: {
    visible: Boolean,
  },
  emits: ["select", "scan-folder"],
  setup(props, { emit }) {
    const route = useRoute();
    const router = useRouter();
    const playlists = ref([]);

    async function loadPlaylists() {
      try {
        playlists.value = await window.electronAPI.getPlaylists();
      } catch (e) {
        console.error("Failed to load playlists:", e);
      }
    }

    async function createPlaylist() {
      const name = window.prompt("新建播放列表名称:");
      if (!name || !name.trim()) return;
      try {
        await window.electronAPI.createPlaylist(name.trim());
        await loadPlaylists();
      } catch (e) {
        alert("创建失败: " + e.message);
      }
    }

    function selectPlaylist(pl) {
      emit("select", { id: pl.id, name: pl.name });
    }

    onMounted(loadPlaylists);

    return { playlists, createPlaylist, selectPlaylist, route };
  },
};
</script>
