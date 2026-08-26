<template>
  <div class="modal-overlay" @mousedown.self="$emit('close')">
    <div class="modal-card" style="width:620px;display:flex;flex-direction:column;overflow:hidden;">
      <h3 style="display:flex;align-items:center;gap:8px;">
        <span class="material-symbols-outlined">crop</span>
        裁剪封面
      </h3>
      <div style="flex:1;min-height:320px;max-height:420px;background:#000;border-radius:8px;overflow:hidden;position:relative;">
        <img ref="imgEl" :src="imageSrc" style="display:block;max-width:100%;" alt="裁剪预览" />
      </div>
      <div class="modal-actions" style="margin-top:12px;">
        <button class="btn btn-outline" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" @click="confirmCrop">确认裁剪</button>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, onMounted, onBeforeUnmount } from "vue";
import Cropper from "cropperjs";
import "cropperjs/dist/cropper.css";

export default {
  name: "ImageCropperModal",
  props: {
    imageSrc: { type: String, required: true },
    aspectRatio: { type: Number, default: 4 / 3 },
  },
  emits: ["close", "cropped"],
  setup(props, { emit }) {
    const imgEl = ref(null);
    let cropper = null;

    onMounted(() => {
      cropper = new Cropper(imgEl.value, {
        aspectRatio: props.aspectRatio,
        viewMode: 1,
        autoCropArea: 1,
        background: false,
      });
    });

    onBeforeUnmount(() => {
      if (cropper) cropper.destroy();
    });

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

    return { imgEl, confirmCrop };
  },
};
</script>
