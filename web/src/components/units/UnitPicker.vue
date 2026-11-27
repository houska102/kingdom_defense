<script setup lang="ts">
import { computed } from 'vue'
import { isFreePick, upkeepOf } from '@/game/campaign'
import type { UnitDef } from '@/game/types'
import {
  canPickUnit,
  garrisonPicks,
  garrisonPool,
  pickedCopies,
  pickedCount,
  pickUnit,
  unpickUnit,
} from '@/game/store'

/** One entry per unit type, with how many copies the pool holds. */
const entries = computed(() => {
  const byId = new Map<string, { def: UnitDef; copies: number }>()
  for (const def of garrisonPool()) {
    const entry = byId.get(def.id)
    if (entry) entry.copies++
    else byId.set(def.id, { def, copies: 1 })
  }
  return [...byId.values()]
})
</script>

<template>
  <section class="panel">
    <h2>Garrison ({{ pickedCount() }}/{{ garrisonPicks() }})</h2>
    <div class="list">
      <div
        v-for="{ def, copies } in entries"
        :key="def.id"
        class="item"
        :class="{
          selected: pickedCopies(def.id) > 0,
          pickable: canPickUnit(def),
          unavailable: pickedCopies(def.id) === 0 && !canPickUnit(def),
        }"
        role="button"
        :tabindex="canPickUnit(def) ? 0 : -1"
        :aria-disabled="!canPickUnit(def)"
        @click="pickUnit(def.id)"
        @keydown.enter.prevent="pickUnit(def.id)"
        @keydown.space.prevent="pickUnit(def.id)"
      >
        <span class="title">
          {{ def.name }}
          <span v-if="isFreePick(def)" class="tag">free, {{ upkeepOf(def) }} gold/day</span>
        </span>
        <span class="stats"
          >STR {{ def.strength }} / HP {{ def.health }} / END {{ def.endurance }}</span
        >
        <span class="desc">{{ def.description }}</span>
        <div class="footer">
          <span class="picked">{{ pickedCopies(def.id) }}/{{ copies }}</span>
          <button
            v-if="pickedCopies(def.id) > 0"
            class="btn remove"
            :aria-label="`Remove one ${def.name}`"
            @click.stop="unpickUnit(def.id)"
            @keydown.stop
          >
            −
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.item {
  cursor: default;

  &.pickable {
    cursor: pointer;
  }

  &.selected {
    border-color: $color-accent;
  }

  &.unavailable {
    opacity: 0.4;
  }
}

.tag {
  margin-left: 4px;
  font-size: 12px;
  color: $color-accent;
}

.footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 40px;
  margin-top: auto;
  padding-top: $spacing;
}

.picked {
  font-weight: 600;
}

.remove {
  min-width: 48px;
  min-height: 40px;
  padding: 0 $spacing * 2;
  background: $color-border;
  color: $color-text;
  font-size: 22px;
  line-height: 1;
}
</style>
