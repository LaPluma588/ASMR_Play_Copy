<template>
  <!--
    图标说明：本文件所有 material-symbols-outlined 图标来自 Google Material Symbols
    (https://fonts.google.com/icons)，样式全局引入自 material-symbols/outlined.css。
  -->
  <div class="modal-overlay" @mousedown.self="$emit('close')">
    <div class="modal-card" style="width: 620px; display: flex; flex-direction: column; overflow: hidden">
      <h3 style="display: flex; align-items: center; gap: 8px">
        <span class="material-symbols-outlined">crop</span>
        裁剪封面
      </h3>
      <div
        style="
          flex: 1;
          min-height: 320px;
          max-height: 420px;
          background: #000;
          border-radius: 8px;
          overflow: hidden;
          position: relative;
        "
      >
        <img ref="imgEl" :src="imageSrc" style="display: block; max-width: 100%" alt="裁剪预览" />
      </div>
      <div class="modal-actions" style="margin-top: 12px">
        <button class="btn btn-outline" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" @click="confirmCrop">确认裁剪</button>
      </div>
    </div>
  </div>
</template>

<script setup>
/**
 * ImageCropperModal — 封面图片裁剪器
 * 基于 cropperjs（https://github.com/fengyuanchen/cropperjs，npm i cropperjs）。
 * 默认 4:3 裁剪比例，确认后输出 800 宽 JPEG dataURL 交给父组件保存。
 */
import { ref, onMounted, onBeforeUnmount } from "vue";
import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";

defineOptions({ name: "ImageCropperModal" });
const props = defineProps({
  imageSrc: { type: String, required: true },
  aspectRatio: { type: Number, default: 4 / 3 }, // 裁剪比例，封面默认 4:3
});
const emit = defineEmits(["close", "cropped"]);

const imgEl = ref(null);
let cropper = null;

/** 挂载后初始化裁剪器 */
onMounted(() => {
  cropper = new Cropper(imgEl.value, {
    aspectRatio: props.aspectRatio,
    viewMode: 1, // 限制裁剪框不超出图片
    autoCropArea: 1, // 初始裁剪区域占满图片
    background: false, // 不显示蒙版背景
  });
});

/** 卸载时销毁裁剪器，避免内存泄漏 */
onBeforeUnmount(() => {
  if (cropper) cropper.destroy();
});

/** 确认裁剪：输出 800×(800/比例) 的 JPEG 图片数据 */
function confirmCrop() {
  if (!cropper) return;
  const outW = 800;
  const outH = Math.round(outW / props.aspectRatio);
  const canvas = cropper.getCroppedCanvas({
    width: outW,
    height: outH,
    imageSmoothingQuality: "high",
  });
  emit("cropped", canvas.toDataURL("image/jpeg", 0.92));
}
</script>
