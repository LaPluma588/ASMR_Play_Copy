<template>
  <div class="works-page">
    <div class="works-header">
      <h1>{{ pageTitle }}</h1>
      <div class="works-controls">
        <select v-model="selectedTag" @change="onTagChange" title="按标签筛选">
          <option value="">全部标签</option>
          <option v-for="t in allTags" :key="t" :value="t">{{ t }}</option>
        </select>
        <select v-model="sortOption" @change="loadWorks">
          <option value="created_at">收录时间</option>
          <option value="duration">时长</option>
          <option value="rating">评分</option>
          <option value="play_count">播放次数</option>
          <option value="title">名称</option>
        </select>
        <select v-model="sortOrder" @change="loadWorks">
          <option value="DESC">降序</option>
          <option value="ASC">升序</option>
        </select>
        <div class="view-toggle">
          <button :class="{ active: viewMode === 'grid' }" @click="viewMode = 'grid'" title="网格视图">
            <span class="material-symbols-outlined">grid_view</span>
          </button>
          <button :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'" title="列表视图">
            <span class="material-symbols-outlined">view_list</span>
          </button>
          <button :class="{ active: viewMode === 'compact' }" @click="viewMode = 'compact'" title="紧凑视图">
            <span class="material-symbols-outlined">grid_on</span>
          </button>
        </div>
      </div>
    </div>

    <div v-if="loading" class="empty-state">
      <div class="scan-spinner" style="margin: 0 auto 16px;"></div>
      <p>加载中...</p>
    </div>

    <div v-else-if="works.length > 0" class="works-grid" :class="viewMode + '-view'">
      <WorkCard
        v-for="work in works"
        :key="work.id"
        :work="work"
        :viewMode="viewMode"
        @play-track="handlePlayTrack"
      />
    </div>

    <!-- Empty state -->
    <div v-else class="empty-state">
      <div class="empty-icon">
        <span class="material-symbols-outlined" style="font-size: 64px;">library_music</span>
      </div>
      <h3>{{ emptyTitle }}</h3>
      <p>{{ emptyDesc }}</p>
      <button v-if="!historyMode && !favoritesMode" class="btn btn-primary" @click="$emit('scan-folder')">
        <span class="material-symbols-outlined">folder_open</span>
        扫描文件夹
      </button>
    </div>

    <!-- Pagination -->
    <div class="pagination" v-if="totalPages > 1">
      <button :disabled="currentPage <= 1" @click="goPage(currentPage - 1)">上一页</button>
      <button
        v-for="p in displayedPages"
        :key="p"
        :class="{ active: p === currentPage }"
        @click="goPage(p)"
      >{{ p }}</button>
      <button :disabled="currentPage >= totalPages" @click="goPage(currentPage + 1)">下一页</button>
      <span class="page-info">共 {{ totalItems }} 个作品</span>
    </div>
  </div>
</template>

<script>
import { ref, watch, onMounted, computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAppStore } from "../store.js";
import WorkCard from "../components/WorkCard.vue";

export default {
  name: "WorksPage",
  components: { WorkCard },
  props: {
    historyMode: { type: Boolean, default: false },
  },
  emits: ["play-track", "scan-folder"],
  setup(props, { emit }) {
    const route = useRoute();
    const router = useRouter();
    const store = useAppStore();

    watch(() => store.worksVersion, () => {
      if (!props.historyMode) loadWorks();
    });

    const works = ref([]);
    const loading = ref(false);
    const viewMode = ref("grid");
    const sortOption = ref("created_at");
    const sortOrder = ref("DESC");
    const currentPage = ref(1);
    const totalItems = ref(0);
    const pageSize = ref(20);
    const allTags = ref([]);
    const selectedTag = ref("");

    const favoritesMode = computed(() => !!route.query.favorites);
    const pageTitle = computed(() => props.historyMode ? "播放历史" : favoritesMode.value ? "我的收藏" : "我的音声库");
    const emptyTitle = computed(() => props.historyMode ? "暂无播放历史" : favoritesMode.value ? "暂无收藏" : "还没有导入音声作品");
    const emptyDesc = computed(() => props.historyMode
      ? "播放音声后，历史记录会出现在这里"
      : favoritesMode.value
        ? "点击作品上的❤️按钮添加到收藏"
        : "点击左侧「扫描文件夹」按钮导入你的音声文件");

    const totalPages = computed(() => Math.max(1, Math.ceil(totalItems.value / pageSize.value)));

    const displayedPages = computed(() => {
      const pages = [];
      const total = totalPages.value;
      const current = currentPage.value;
      let start = Math.max(1, current - 2);
      let end = Math.min(total, current + 2);
      if (end - start < 4) {
        if (start === 1) end = Math.min(total, start + 4);
        else start = Math.max(1, end - 4);
      }
      for (let i = start; i <= end; i++) pages.push(i);
      return pages;
    });

    async function loadTags() {
      try {
        allTags.value = await window.electronAPI.getAllTags();
      } catch (e) {
        console.error(e);
      }
    }

    async function loadWorks() {
      loading.value = true;
      try {
        const search = route.query.search || "";
        const tags = route.query.tags ? [route.query.tags] : [];

        if (props.historyMode) {
          const history = await window.electronAPI.getPlayHistory();
          works.value = history.map((h) => ({
            id: h.work_id,
            title: h.work_title,
            cover_path: h.cover_path,
            circle: "",
            artist: "",
            rating: 0,
            duration: 0,
            play_count: 0,
            tags: [],
          }));
          totalItems.value = history.length;
        } else {
          const result = await window.electronAPI.getWorks({
            search,
            tags,
            sort: sortOption.value,
            order: sortOrder.value,
            page: currentPage.value,
            pageSize: pageSize.value,
            favoritesOnly: favoritesMode.value || false,
          });
          works.value = result.works.map((w) => ({
            ...w,
            tags: typeof w.tags === "string" ? JSON.parse(w.tags) : w.tags || [],
          }));
          totalItems.value = result.total;
        }
      } catch (e) {
        console.error("Failed to load works:", e);
        works.value = [];
      } finally {
        loading.value = false;
      }
    }

    function goPage(page) {
      currentPage.value = page;
      loadWorks();
    }

    function onTagChange() {
      if (selectedTag.value) {
        router.push({ path: "/", query: { ...route.query, tags: selectedTag.value } });
      } else {
        const q = { ...route.query };
        delete q.tags;
        router.push({ path: "/", query: q });
      }
    }

    function handlePlayTrack(data) {
      store.playTrack(data);
    }

    watch(
      () => route.query,
      () => {
        currentPage.value = 1;
        selectedTag.value = route.query.tags || "";
        loadWorks();
      }
    );

    onMounted(() => {
      selectedTag.value = route.query.tags || "";
      loadTags();
      loadWorks();
    });

    return {
      works, loading, viewMode, sortOption, sortOrder, currentPage, totalItems,
      totalPages, displayedPages, favoritesMode, pageTitle, emptyTitle, emptyDesc,
      allTags, selectedTag, loadWorks, goPage, onTagChange, handlePlayTrack,
    };
  },
};
</script>
