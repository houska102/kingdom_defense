<script setup lang="ts">
import type { Attack } from '@/game/types'
import AssignedChips from './AssignedChips.vue'
import AttackSummary from './AttackSummary.vue'

withDefaults(defineProps<{ attack: Attack; selectable?: boolean; showAssigned?: boolean }>(), {
  showAssigned: true,
})
const emit = defineEmits<{ select: [] }>()
</script>

<template>
  <div
    class="item attack"
    :class="{ ready: selectable, incoming: attack.status !== 'fighting' }"
    @click="selectable && emit('select')"
  >
    <AttackSummary :attack="attack" />
    <AssignedChips v-if="showAssigned" :attack="attack" />
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.attack {
  cursor: default;
  border-color: $color-attack;

  &.incoming {
    border-style: dashed;
  }

  &.ready {
    cursor: pointer;

    &:hover {
      border-color: $color-accent;
    }
  }
}
</style>
