<script setup lang="ts">
import { computed } from 'vue'
import AppModal from '@/components/shared/AppModal.vue'
import { acknowledgeNotice, currentEvent, currentNotice, state } from '@/game/store'

const notice = computed(() => (currentEvent() ? undefined : currentNotice()))
</script>

<template>
  <AppModal v-if="notice" :title="notice.title" :closable="false" tone="bad" centered top>
    <p class="text">{{ notice.text }}</p>

    <template #footer>
      <span v-if="state.notices.length > 1" class="counter">
        Notice 1 of {{ state.notices.length }}
      </span>
      <button class="btn" @click="acknowledgeNotice">Continue</button>
    </template>
  </AppModal>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.text {
  margin: 0;
  line-height: 1.5;
}

.counter {
  margin-right: auto;
  font-size: 13px;
  color: $color-muted;
}
</style>
