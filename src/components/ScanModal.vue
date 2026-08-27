<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="modal-overlay" @mousedown.self="$emit('close')">
    <div class="modal-card" style="width: 680px; max-height: 80vh; display: flex; flex-direction: column">
      <h3 style="display: flex; align-items: center; gap: 8px">
        <span class="material-symbols-outlined">add_circle</span>
        导入音声
      </h3>

      <!-- Step 1: Folder picker -->
      <div style="margin: 12px 0 8px">
        <button class="btn btn-outline" @click="pickFolder" style="width: 100%; justify-content: center">
          <span class="material-symbols-outlined">folder</span>
          {{ selectedFolder ? selectedFolder : "选择音声文件夹" }}
        </button>
      </div>

      <!-- Step 2: Detected works list -->
      <div
        v-if="detecting"
        style="
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 12px;
          margin: 16px 0;
          color: var(--text-muted);
        "
      >
        <div class="scan-spinner"></div>
        <p style="font-size: 13px">正在检测音频文件...</p>
      </div>
      <div v-else-if="detectedWorks.length > 0" style="flex: 1; overflow-y: auto; margin: 8px 0">
        <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 8px">
          发现 {{ detectedWorks.length }} 个音声作品
        </p>
        <div
          v-for="(w, idx) in detectedWorks"
          :key="w.folder_path"
          style="border: 1px solid var(--border-color); border-radius: 8px; padding: 12px; margin-bottom: 10px"
        >
          <div style="display: flex; gap: 12px">
            <!-- Cover preview -->
            <div style="flex-shrink: 0">
              <div
                style="
                  width: 80px;
                  height: 80px;
                  border-radius: 6px;
                  overflow: hidden;
                  background: var(--bg-card);
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  cursor: pointer;
                  border: 1px solid var(--border-color);
                "
                @click="pickCover(idx)"
              >
                <img
                  v-if="w.cover_preview"
                  :src="w.cover_preview"
                  style="width: 100%; height: 100%; object-fit: cover"
                />
                <span v-else class="material-symbols-outlined" style="font-size: 28px; color: var(--text-muted)"
                  >image</span
                >
              </div>
              <button
                style="
                  font-size: 11px;
                  margin-top: 4px;
                  color: var(--accent);
                  background: none;
                  border: none;
                  cursor: pointer;
                  padding: 0;
                  width: 100%;
                  text-align: center;
                "
                @click="pickCover(idx)"
              >
                选择封面
              </button>
            </div>
            <!-- Info -->
            <div style="flex: 1; min-width: 0">
              <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 2px">{{ w.folder_name }}</div>
              <input
                v-model="w.user_title"
                type="text"
                placeholder="音声标题"
                style="
                  width: 100%;
                  padding: 6px 8px;
                  font-size: 14px;
                  border: 1px solid var(--border-color);
                  border-radius: 4px;
                  background: var(--bg-card);
                  color: var(--text-primary);
                  box-sizing: border-box;
                  margin-bottom: 6px;
                "
              />
              <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 2px">
                音频: {{ w.audio_count }} 个
              </div>
              <input
                v-model="w.user_tags"
                type="text"
                placeholder="标签（逗号分隔）"
                style="
                  width: 100%;
                  padding: 4px 6px;
                  font-size: 12px;
                  border: 1px solid var(--border-color);
                  border-radius: 4px;
                  background: var(--bg-card);
                  color: var(--text-primary);
                  box-sizing: border-box;
                "
              />
            </div>
          </div>
        </div>
      </div>
      <div
        v-else-if="selectedFolder && !scanError"
        style="
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--text-muted);
          font-size: 13px;
          margin: 16px 0;
        "
      >
        该文件夹中未检测到音频文件，请选择包含音频（mp3/wav/flac 等）的文件夹
      </div>

      <div v-if="scanError" style="color: var(--danger); font-size: 13px; margin: 8px 0">{{ scanError }}</div>

      <!-- Actions -->
      <div class="modal-actions" style="margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border-color)">
        <button class="btn btn-outline" @click="$emit('close')">取消</button>
        <button
          class="btn btn-primary"
          :disabled="importing || detecting || detectedWorks.length === 0"
          @click="confirmImport"
        >
          {{ importing ? "导入中..." : "确认导入 (" + detectedWorks.length + ")" }}
        </button>
      </div>
    </div>

    <!-- Image cropper -->
    <ImageCropperModal v-if="cropperSrc" :imageSrc="cropperSrc" @close="cropperSrc = null" @cropped="onCropped" />
  </div>
</template>

<script setup>
/**
 * ScanModal — 导入音声模态框
 * 流程：选择文件夹 → detectFolder 检测作品（不落库）→ 编辑标题/标签/封面（可裁剪）→ 逐个 importWork 导入。
 */
import { ref } from "vue";
import ImageCropperModal from "./ImageCropperModal.vue";

defineOptions({ name: "ScanModal" });
const emit = defineEmits(["close", "imported"]);

const selectedFolder = ref(""); // 用户选择的文件夹路径
const detectedWorks = ref([]); // 检测到的作品列表
const scanError = ref(""); // 扫描错误信息
const importing = ref(false); // 是否正在导入
const detecting = ref(false); // 是否正在检测
const cropperSrc = ref(null); // 裁剪器图片来源（null 表示不显示）
const cropperIdx = ref(-1); // 正在裁剪封面的作品索引

/** 选择文件夹并检测其中的音声作品（预览，不写入数据库） */
async function pickFolder() {
  scanError.value = "";
  detectedWorks.value = [];
  const folder = await window.electronAPI.selectFolder();
  if (!folder) return;
  selectedFolder.value = folder;
  detecting.value = true;
  try {
    const result = await window.electronAPI.detectFolder(folder);
    if (result.error) {
      scanError.value = result.error;
      return;
    }
    detectedWorks.value = result.works.map((w) => ({
      ...w,
      user_title: w.auto_title,
      user_tags: "",
      cover_path: w.auto_cover,
      cover_preview: null,
    }));
    // 加载自动发现的封面预览
    for (const w of detectedWorks.value) {
      if (w.cover_path) {
        w.cover_preview = await window.electronAPI.getCoverUrl(w.cover_path);
      }
    }
  } catch (e) {
    scanError.value = "检测失败: " + e.message;
  } finally {
    detecting.value = false;
  }
}

/** 选择封面：打开图片选择器，然后弹出裁剪器 */
async function pickCover(idx) {
  const filePath = await window.electronAPI.selectImage();
  if (!filePath) return;
  cropperIdx.value = idx;
  cropperSrc.value = await window.electronAPI.getFileUrl(filePath);
}

/** 裁剪完成：保存裁剪图片到作品文件夹并更新预览 */
async function onCropped(dataUrl) {
  const idx = cropperIdx.value;
  cropperSrc.value = null;
  cropperIdx.value = -1;
  const w = detectedWorks.value[idx];
  if (!w) return;
  const res = await window.electronAPI.saveCroppedImage({ dataUrl, folderPath: w.folder_path });
  if (res.success) {
    w.cover_path = res.path;
    w.cover_preview = await window.electronAPI.getCoverUrl(res.path);
  } else {
    alert("保存封面失败: " + (res.error || ""));
  }
}

/** 逐个导入全部检测到的作品，完成后通知父组件 */
async function confirmImport() {
  importing.value = true;
  let count = 0;
  for (const w of detectedWorks.value) {
    try {
      const result = await window.electronAPI.importWork({
        folder_path: w.folder_path,
        title: w.user_title || w.auto_title,
        cover_path: w.cover_path,
        tags: w.user_tags
          ? w.user_tags
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
        rj_code: w.rj_code,
      });
      if (result.success) count++;
    } catch (e) {
      console.error("Import failed:", e);
    }
  }
  importing.value = false;
  emit("imported", count);
}
</script>
