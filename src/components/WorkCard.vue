<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="work-card" :class="viewMode" @click="goToDetail" @contextmenu.prevent="showContextMenu($event)">
    <div class="work-card-cover">
      <img v-if="coverUrl" :src="coverUrl" :alt="work.title" loading="lazy" />
      <div v-else class="no-cover">
        <span class="material-symbols-outlined">music_note</span>
      </div>
      <button
        class="fav-btn"
        :class="{ active: isFavorite }"
        :title="isFavorite ? '取消收藏' : '收藏'"
        @click.stop="toggleFavorite"
      >
        <span class="material-symbols-outlined">{{ isFavorite ? "favorite" : "favorite_border" }}</span>
      </button>
    </div>
    <div class="work-card-info">
      <div class="work-card-title" :title="work.title">{{ work.title || "未知作品" }}</div>
      <div class="work-card-circle" v-if="work.circle || work.artist">
        {{ work.circle || work.artist }}
      </div>
      <div class="work-card-meta">
        <div class="work-card-tags">
          <span class="tag-chip" v-for="tag in displayTags" :key="tag" @click.stop="filterByTag(tag)">{{ tag }}</span>
        </div>
      </div>
      <div class="work-card-stats">
        <span v-if="work.rating > 0" class="rating">
          <span class="material-symbols-outlined" style="font-size: 14px">star</span>
          {{ work.rating.toFixed(1) }}
        </span>
        <span v-if="work.duration > 0">{{ formatDuration(work.duration) }}</span>
        <span v-if="work.play_count > 0">{{ work.play_count }} 次播放</span>
      </div>
    </div>
    <!-- Context menu (teleported to body to avoid card overflow/transform clipping) -->
    <Teleport to="body">
      <div v-if="ctxVisible" class="context-menu" :style="ctxStyle" @click.stop @contextmenu.prevent>
        <div class="context-menu-item" @click="toggleFavoriteFromMenu">
          <span class="material-symbols-outlined" style="font-size: 16px">{{
            isFavorite ? "favorite" : "favorite_border"
          }}</span>
          {{ isFavorite ? "取消收藏" : "收藏" }}
        </div>
        <div class="context-menu-item" @click="openSettings">
          <span class="material-symbols-outlined" style="font-size: 16px">settings</span>
          设置
        </div>
        <div class="context-menu-item danger" @click="deleteWork">
          <span class="material-symbols-outlined" style="font-size: 16px">delete</span>
          从库中删除
        </div>
      </div>
    </Teleport>
    <!-- Settings modal (teleported to avoid card overflow/transform clipping) -->
    <Teleport to="body">
      <SettingsModal
        v-if="showSettingsModal"
        :work="work"
        @close="showSettingsModal = false"
        @saved="onSettingsSaved"
      />
    </Teleport>
  </div>
</template>

<script setup>
/**
 * WorkCard — 作品卡片（音声库网格/列表/紧凑三种视图共用）
 * 功能：点击进入详情、封面爱心收藏、右键菜单（收藏/设置/删除）、标签筛选。
 * 封面路径与收藏状态通过 watch 响应式同步。
 */
import { computed, ref, watch, onMounted, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import { useAppStore } from "@/store.js";
import SettingsModal from "./SettingsModal.vue";

defineOptions({ name: "WorkCard" });
const props = defineProps({
  work: { type: Object, required: true },
  viewMode: { type: String, default: "grid" },
});

const router = useRouter();
const store = useAppStore();
const coverUrl = ref(null);
const isFavorite = ref(!!props.work.isFavorite);
const ctxVisible = ref(false);
const ctxStyle = ref({});
const showSettingsModal = ref(false);

/** 点击菜单外任意处（含右键其他卡片）时关闭菜单 */
function onAnyMouseDown(e) {
  if (!ctxVisible.value) return;
  if (e.target.closest(".context-menu")) return;
  ctxVisible.value = false;
}

/** 显示右键菜单（定位在鼠标位置，防溢出视口） */
function showContextMenu(e) {
  ctxStyle.value = {
    left: Math.min(e.clientX, window.innerWidth - 180) + "px",
    top: Math.min(e.clientY, window.innerHeight - 80) + "px",
  };
  ctxVisible.value = true;
}

onMounted(() => window.addEventListener("mousedown", onAnyMouseDown));
onUnmounted(() => window.removeEventListener("mousedown", onAnyMouseDown));

/** 封面路径变化时加载封面 URL */
watch(
  () => props.work.cover_path,
  async (path) => {
    if (path) {
      try {
        coverUrl.value = await window.electronAPI.getCoverUrl(path);
      } catch {
        coverUrl.value = null;
      }
    } else {
      coverUrl.value = null;
    }
  },
  { immediate: true }
);

/** 收藏状态变化时同步本地 */
watch(
  () => props.work.isFavorite,
  (val) => {
    isFavorite.value = !!val;
  },
  { immediate: true }
);

/** 展示标签（最多 3 个） */
const displayTags = computed(() => {
  if (!props.work.tags) return [];
  const tags = typeof props.work.tags === "string" ? JSON.parse(props.work.tags) : props.work.tags;
  return tags.slice(0, 3);
});

/** 切换收藏状态（store.bumpWorksVersion 会触发列表刷新，无需修改 props） */
async function toggleFavorite() {
  const res = await window.electronAPI.toggleFavorite(props.work.id);
  isFavorite.value = res;
  store.bumpWorksVersion();
}

/** 右键菜单：收藏 / 取消收藏 */
async function toggleFavoriteFromMenu() {
  ctxVisible.value = false;
  await toggleFavorite();
}

/** 右键菜单：打开设置 */
function openSettings() {
  ctxVisible.value = false;
  showSettingsModal.value = true;
}

/** 设置保存后关闭菜单（列表由 worksVersion 自动刷新） */
function onSettingsSaved() {
  ctxVisible.value = false;
}

/** 从库中删除（仅删除数据库记录，不删除磁盘文件） */
async function deleteWork() {
  ctxVisible.value = false;
  if (!confirm(`确定将「${props.work.title}」从库中删除吗？`)) return;
  await window.electronAPI.deleteWork(props.work.id);
  store.bumpWorksVersion();
}

/** 跳转到详情页 */
function goToDetail() {
  router.push({ name: "work-detail", params: { id: props.work.id } });
}

/** 按标签筛选（跳回首页并携带 tags 参数） */
function filterByTag(tag) {
  router.push({ path: "/", query: { tags: tag } });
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
</script>
