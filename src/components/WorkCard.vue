<template>
  <div class="work-card" :class="viewMode" @click="goToDetail">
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
          <span class="material-symbols-outlined" style="font-size: 14px;">star</span>
          {{ work.rating.toFixed(1) }}
        </span>
        <span v-if="work.duration > 0">{{ formatDuration(work.duration) }}</span>
        <span v-if="work.play_count > 0">{{ work.play_count }} 次播放</span>
      </div>
    </div>
  </div>
</template>

<script>
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";

export default {
  name: "WorkCard",
  props: {
    work: { type: Object, required: true },
    viewMode: { type: String, default: "grid" },
  },
  emits: ["play-track", "favorite-changed"],
  setup(props) {
    const router = useRouter();
    const coverUrl = ref(null);
    const isFavorite = ref(!!props.work.isFavorite);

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

    watch(
      () => props.work.isFavorite,
      (val) => { isFavorite.value = !!val; },
      { immediate: true }
    );

    const displayTags = computed(() => {
      if (!props.work.tags) return [];
      const tags = typeof props.work.tags === "string" ? JSON.parse(props.work.tags) : props.work.tags;
      return tags.slice(0, 3);
    });

    async function toggleFavorite() {
      const res = await window.electronAPI.toggleFavorite(props.work.id);
      isFavorite.value = res;
      props.work.isFavorite = res;
    }

    function goToDetail() {
      router.push({ name: "work-detail", params: { id: props.work.id } });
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

    return { coverUrl, isFavorite, displayTags, goToDetail, filterByTag, toggleFavorite, formatDuration };
  },
};
</script>
