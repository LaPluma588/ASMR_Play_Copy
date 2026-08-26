<template>
  <div id="app-root" :class="{ 'dark-mode': store.isDarkMode }">
    <AppHeader @toggle-sidebar="store.toggleSidebar()" @search="handleSearch" />
    <div class="app-layout">
      <Sidebar :visible="store.sidebarVisible" @select="handleSidebarSelect" @scan-folder="store.toggleScanModal()" />
      <main class="main-content">
        <router-view :key="$route.fullPath" />
      </main>
    </div>
    <AudioPlayer ref="player" :track="store.currentTrack" :work="store.currentWork" :visible="store.playerVisible"
      @close="store.closePlayer()" @next="store.playNext()" @prev="store.playPrev()" />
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

<script>
import { useAppStore } from "./store.js";
import AppHeader from "./components/AppHeader.vue";
import Sidebar from "./components/Sidebar.vue";
import AudioPlayer from "./components/AudioPlayer.vue";
import ScanModal from "./components/ScanModal.vue";

export default {
  name: "App",
  components: { AppHeader, Sidebar, AudioPlayer, ScanModal },
  setup() {
    const store = useAppStore();
    return { store };
  },
  methods: {
    handleSearch(query) {
      this.$router.push({ path: "/", query: { search: query } });
    },
    handleSidebarSelect(item) {
      if (item === "home") this.$router.push("/");
      else if (item === "favorites") this.$router.push("/?favorites=1");
      else if (item === "history") this.$router.push("/history");
      else if (item && item.id !== undefined) this.$router.push(`/playlist/${item.id}`);
    },
    onImported(count) {
      this.store.toggleScanModal();
      this.store.bumpWorksVersion();
    },
  },
};
</script>
