<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <header class="app-header">
    <button class="header-btn" @click="$emit('toggle-sidebar')" title="切换侧边栏">
      <span class="material-symbols-outlined">menu</span>
    </button>
    <div class="header-logo">
      <span class="material-symbols-outlined logo-icon">headphones</span>
      <span>ASMR Local</span>
    </div>
    <div class="header-search">
      <span class="material-symbols-outlined search-icon">search</span>
      <input
        type="text"
        v-model="searchQuery"
        placeholder="搜索作品、声优、社团..."
        @input="onSearchInput"
        @keyup.enter="$emit('search', searchQuery)"
      />
    </div>
    <div class="header-actions">
      <button class="header-btn" @click="toggleDark" :title="isDark ? '切换亮色模式' : '切换深色模式'">
        <span class="material-symbols-outlined">{{ isDark ? "light_mode" : "dark_mode" }}</span>
      </button>
    </div>
  </header>
</template>

<script setup>
/**
 * AppHeader — 顶部导航栏
 * 包含：侧边栏开关、Logo、搜索框（400ms 防抖）、暗色/亮色切换。
 * 图标：Google Material Symbols（见模板顶部注释）。
 */
import { ref, computed } from "vue";
import { useAppStore } from "@/store.js";

const emit = defineEmits(["toggle-sidebar", "search"]);

const store = useAppStore();
const searchQuery = ref("");
let searchTimeout = null;

/** 是否为暗色模式 */
const isDark = computed(() => store.isDarkMode);

/** 切换暗色 / 亮色模式 */
function toggleDark() {
  store.toggleDarkMode();
}

/** 输入防抖搜索（400ms） */
function onSearchInput() {
  if (searchTimeout) clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    emit("search", searchQuery.value);
  }, 400);
}
</script>
