<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="modal-overlay" @mousedown.self="close">
    <div class="modal-card" style="width: 540px">
      <h3 style="display: flex; align-items: center; gap: 8px">
        <span class="material-symbols-outlined">settings</span>
        编辑信息
      </h3>

      <!-- Cover -->
      <div class="modal-field">
        <label>封面</label>
        <div style="display: flex; align-items: center; gap: 16px">
          <div
            class="cover-uploader"
            :class="{ dragging: dragActive }"
            @click="pickCover"
            @dragover.prevent="dragActive = true"
            @dragleave.prevent="dragActive = false"
            @drop.prevent="onDropCover"
            title="点击或拖拽图片更换封面"
          >
            <img v-if="coverPreview" :src="coverPreview" class="cover-uploader-img" />
            <div v-else class="cover-uploader-empty">
              <span class="material-symbols-outlined">music_note</span>
            </div>
            <div class="cover-uploader-overlay">
              <span class="material-symbols-outlined">photo_camera</span>
              <span>更换封面</span>
            </div>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px; font-size: 12px; color: var(--text-muted)">
            <span>点击图片或拖拽图片到封面区域</span>
            <button
              v-if="form.cover_path"
              class="btn btn-outline"
              @click="removeCover"
              style="font-size: 12px; padding: 4px 10px; color: var(--danger)"
            >
              <span class="material-symbols-outlined" style="font-size: 14px">delete</span>
              移除封面
            </button>
          </div>
        </div>
      </div>

      <div class="modal-field">
        <label>库名</label>
        <input v-model="form.title" type="text" />
      </div>

      <div class="modal-field">
        <label>社团</label>
        <input v-model="form.circle" type="text" />
      </div>

      <div class="modal-field">
        <label>声优</label>
        <input v-model="form.artist" type="text" />
      </div>

      <div class="modal-field">
        <label>评分 (0-5)</label>
        <input v-model="form.rating" type="number" min="0" max="5" step="0.1" />
      </div>

      <div class="modal-field">
        <label>标签（逗号分隔）</label>
        <input v-model="form.tagsText" type="text" placeholder="ASMR, 添い寝, 耳舐め" />
      </div>

      <div class="modal-field">
        <label>仓库地址</label>
        <div style="display: flex; gap: 8px">
          <input v-model="form.folder_path" type="text" disabled style="flex: 1; opacity: 0.6" />
          <button
            class="btn btn-outline"
            @click="pickFolder"
            style="font-size: 12px; padding: 4px 10px; flex-shrink: 0"
          >
            <span class="material-symbols-outlined" style="font-size: 14px">folder</span>
            更换
          </button>
        </div>
      </div>

      <div class="modal-actions">
        <button class="btn btn-outline" @click="close">取消</button>
        <button class="btn btn-primary" @click="save" :disabled="saving">{{ saving ? "保存中..." : "保存" }}</button>
      </div>
    </div>

    <!-- Image cropper -->
    <ImageCropperModal
      v-if="cropperSrc"
      :imageSrc="cropperSrc"
      :aspectRatio="4 / 3"
      @close="cropperSrc = null"
      @cropped="onCropped"
    />
  </div>
</template>

<script setup>
/**
 * SettingsModal — 设置/编辑信息模态框
 * 可编辑：封面（点击/拖拽 + 裁剪）、库名、社团、声优、评分、标签、仓库地址。
 * 保存后通过 store.bumpWorksVersion() 触发音声库响应式刷新。
 */
import { ref } from "vue";
import { useAppStore } from "@/store.js";
import ImageCropperModal from "./ImageCropperModal.vue";

defineOptions({ name: "SettingsModal" });
const props = defineProps({
  work: { type: Object, required: true },
});
const emit = defineEmits(["close", "saved"]);

const store = useAppStore();
// 兼容字符串 / 数组两种 tags 存储格式
const tags = Array.isArray(props.work.tags)
  ? props.work.tags
  : typeof props.work.tags === "string"
    ? JSON.parse(props.work.tags || "[]")
    : [];
const form = ref({
  title: props.work.title || "",
  circle: props.work.circle || "",
  artist: props.work.artist || "",
  rating: props.work.rating || 0,
  folder_path: props.work.folder_path || "",
  cover_path: props.work.cover_path || null,
  tagsText: tags.join(", "),
});
const coverPreview = ref(null); // 封面预览 URL
const cropperSrc = ref(null); // 裁剪器图片来源
const saving = ref(false); // 是否保存中
const dragActive = ref(false); // 是否拖拽图片到封面区域

/** 加载当前封面预览 */
async function loadCoverPreview() {
  if (form.value.cover_path) {
    coverPreview.value = await window.electronAPI.getCoverUrl(form.value.cover_path).catch(() => null);
  } else {
    coverPreview.value = null;
  }
}
loadCoverPreview();

/** 重新选择仓库文件夹 */
async function pickFolder() {
  const folder = await window.electronAPI.selectFolder();
  if (!folder) return;
  form.value.folder_path = folder;
}

/** 点击封面：选择图片后打开裁剪器 */
function pickCover() {
  window.electronAPI
    .selectImage()
    .then((filePath) => {
      if (!filePath) return;
      return window.electronAPI.getFileUrl(filePath);
    })
    .then((url) => {
      if (url) cropperSrc.value = url;
    });
}

/** 拖拽图片到封面区域 */
function onDropCover(e) {
  dragActive.value = false;
  const file = e.dataTransfer?.files?.[0];
  if (!file || !file.type.startsWith("image/")) return;
  const reader = new FileReader();
  reader.onload = () => {
    cropperSrc.value = reader.result;
  };
  reader.readAsDataURL(file);
}

/** 裁剪完成：保存到文件夹并更新预览 */
async function onCropped(dataUrl) {
  cropperSrc.value = null;
  const res = await window.electronAPI.saveCroppedImage({ dataUrl, folderPath: form.value.folder_path });
  if (res.success) {
    form.value.cover_path = res.path;
    coverPreview.value = res.path ? await window.electronAPI.getCoverUrl(res.path) : null;
  } else {
    alert("保存封面失败: " + (res.error || ""));
  }
}

/** 移除封面 */
function removeCover() {
  form.value.cover_path = null;
  coverPreview.value = null;
}

/** 保存所有设置 */
async function save() {
  saving.value = true;
  try {
    const tagsArr = form.value.tagsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await window.electronAPI.updateWorkSettings(props.work.id, {
      title: form.value.title,
      circle: form.value.circle,
      artist: form.value.artist,
      rating: parseFloat(form.value.rating) || 0,
      cover_path: form.value.cover_path,
      folder_path: form.value.folder_path,
      tags: JSON.stringify(tagsArr),
    });
    store.bumpWorksVersion(); // 触发音声库响应式刷新
    emit("saved");
    emit("close");
  } catch (e) {
    alert("保存失败: " + e.message);
  } finally {
    saving.value = false;
  }
}

/** 关闭（裁剪器打开时不允许关闭外层） */
function close() {
  if (cropperSrc.value) return;
  emit("close");
}
</script>

<style scoped>
.cover-uploader {
  position: relative;
  width: 128px;
  height: 128px;
  border-radius: 10px;
  overflow: hidden;
  cursor: pointer;
  flex-shrink: 0;
  border: 1px solid var(--border-color);
  background: var(--bg-tertiary);
}
.cover-uploader-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.cover-uploader-empty {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 40px;
  color: var(--text-muted);
}
.cover-uploader-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 12px;
  opacity: 0;
  transition: opacity 0.2s ease;
}
.cover-uploader:hover .cover-uploader-overlay {
  opacity: 1;
}
.cover-uploader.dragging {
  border: 2px solid var(--accent);
}
</style>
