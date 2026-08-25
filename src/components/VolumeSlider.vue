<template>
  <div class="player-volume">
    <span class="vol-icon material-symbols-outlined" @click="toggleMute" title="静音">
      {{ isMuted ? "volume_off" : modelValue === 0 ? "volume_mute" : modelValue < 0.5 ? "volume_down" : "volume_up" }}
    </span>
    <input
      type="range"
      class="vol-slider"
      :min="0"
      :max="1"
      :step="0.01"
      :value="isMuted ? 0 : modelValue"
      @input="$emit('update:modelValue', parseFloat($event.target.value))"
    />
  </div>
</template>

<script>
import { ref, watch } from "vue";

export default {
  name: "VolumeSlider",
  props: {
    modelValue: { type: Number, required: true },
  },
  emits: ["update:modelValue"],
  setup(props, { emit }) {
    const isMuted = ref(false);
    const prevVolume = ref(props.modelValue);

    watch(
      () => props.modelValue,
      (val) => {
        if (val > 0) isMuted.value = false;
      }
    );

    function toggleMute() {
      if (isMuted.value) {
        emit("update:modelValue", prevVolume.value);
        isMuted.value = false;
      } else {
        prevVolume.value = props.modelValue;
        emit("update:modelValue", 0);
        isMuted.value = true;
      }
    }

    return { isMuted, toggleMute };
  },
};
</script>
