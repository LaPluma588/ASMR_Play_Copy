<template>
  <div id="app-root" :class="{ 'dark-mode': store.isDarkMode }">
    <AppHeader @toggle-sidebar="store.toggleSidebar()" @search="handleSearch" />
    <div class="app-layout">
      <Sidebar :visible="store.sidebarVisible" @select="handleSidebarSelect" @scan-folder="store.toggleScanModal()" />
      <main class="main-content">
        <router-view :key="$route.fullPath" />
      </main>
    </div>
    <AudioPlayer
      ref="player"
      :track="store.currentTrack"
      :work="store.currentWork"
      :visible="store.playerVisible"
      @close="store.closePlayer()"
      @next="store.playNext()"
      @prev="store.playPrev()"
    />
    <!-- Scan Modal -->
    <ScanModal v-if="store.scanModalVisible" @close="store.toggleScanModal()" @imported="onImported" />
    <!-- Scan progress overlay (keep for the old auto-scan) -->
    <div v-if="store.scanning" class="scan-overlay">
      <div class="scan-card">
        <div class="scan-spinner"></div>
        <p>正在扫描音声文件夹...</p>
        <p class="scan-result" v-if="store.scanResult">
          导入 {{ store.scanResult.imported }}，更新 {{ store.scanResult.updated }}，跳过 {{ store.scanResult.skipped }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from "vue-router";
import { useAppStore } from "./store.js";
import AppHeader from "./components/AppHeader.vue";
import Sidebar from "./components/Sidebar.vue";
import AudioPlayer from "./components/AudioPlayer.vue";
import ScanModal from "./components/ScanModal.vue";

const router = useRouter();
const store = useAppStore();

/** 顶部搜索：跳转到音声库页并携带搜索关键词 */
function handleSearch(query) {
  store.lastSearchQuery = query;
  router.push({ path: "/", query: { search: query } });
}

/** 侧边栏导航选择 */
function handleSidebarSelect(item) {
  if (item === "home") router.push("/");
  else if (item === "favorites") router.push("/?favorites=1");
  else if (item === "history") router.push("/history");
  else if (item && item.id !== undefined) router.push(`/playlist/${item.id}`);
}

/** 导入完成回调：关闭模态框并触发音声库响应式刷新 */
function onImported() {
  store.toggleScanModal();
  store.bumpWorksVersion();
}
</script>
