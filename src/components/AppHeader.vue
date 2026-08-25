<template>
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

<script>
import { ref, computed } from "vue";
import { useAppStore } from "../store.js";

export default {
  name: "AppHeader",
  emits: ["toggle-sidebar", "search"],
  setup(props, { emit }) {
    const store = useAppStore();
    const searchQuery = ref("");
    let searchTimeout = null;

    const isDark = computed(() => store.isDarkMode);

    function toggleDark() {
      store.toggleDarkMode();
    }

    function onSearchInput() {
      if (searchTimeout) clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        emit("search", searchQuery.value);
      }, 400);
    }

    return { searchQuery, isDark, toggleDark, onSearchInput };
  },
};
</script>
