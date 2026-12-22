<script setup lang="ts">
import { computed } from 'vue'
import { isFreePick } from '@/game/campaign'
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
import GarrisonList from './GarrisonList.vue'
import UnitPortrait from './UnitPortrait.vue'

/** One entry per unit type, with how many copies the pool holds. */
const entries = computed(() => {
  const byId = new Map<string, { def: UnitDef; copies: number }>()
  for (const def of garrisonPool()) {
    const entry = byId.get(def.id)
    if (entry) entry.copies++
    else byId.set(def.id, { def, copies: 1 })
  }
  return [...byId.values()].map(({ def, copies }) => ({
    def,
    copies,
    picked: pickedCopies(def.id),
    pickable: canPickUnit(def),
  }))
})
</script>

<template>
  <GarrisonList :summary="`${pickedCount()} / ${garrisonPicks()} selected`">
    <div
      v-for="{ def, copies, picked, pickable } in entries"
      :key="def.id"
      class="entry"
      :title="def.description"
    >
      <UnitPortrait
        :def="def"
        interactive
        :class="{ selected: picked > 0, unavailable: !picked && !pickable }"
        :disabled="!pickable"
        :aria-description="def.description"
        @click="pickUnit(def.id)"
      >
        <span v-if="isFreePick(def)" class="upkeep">Free pick</span>
        <span>
          <template v-if="picked">Selected</template>
          <template v-else-if="pickable">Select</template>
          <template v-else>{{ isFreePick(def) ? 'Needs gold' : 'No picks left' }}</template>
          <template v-if="copies > 1"> · {{ picked }}/{{ copies }}</template>
        </span>
        <template #notes>
          <span v-if="!def.passive" class="description">{{ def.description }}</span>
        </template>
      </UnitPortrait>
      <button
        v-if="picked"
        type="button"
        class="remove"
        :aria-label="`Remove one ${def.name}`"
        @click="unpickUnit(def.id)"
      >
        −
      </button>
    </div>
  </GarrisonList>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.entry {
  position: relative;
}

.selected {
  border-color: rgba($color-accent, 0.65);
  --meter-inset: 2.6em;
}

.unavailable {
  opacity: 0.58;
}

.upkeep {
  color: $color-accent;
}

.description {
  display: none;
}

.remove {
  position: absolute;
  right: 3px;
  bottom: 3px;
  width: 1.4em;
  height: 1.4em;
  padding: 0;
  border: 1px solid $color-border;
  background: $color-surface;
  color: $color-accent;
  font: ui(18) / 1 $font-display;
  cursor: pointer;

  &:hover,
  &:focus-visible {
    border-color: $color-accent;
  }
}

@media (max-width: $mobile-max) {
  .description {
    display: block;
    grid-column: 1 / -1;
  }

  .selected {
    --meter-inset: 0;
    padding-right: 4.2em;
  }

  .remove {
    top: 6px;
    right: 6px;
    width: 40px;
    height: 40px;
  }
}
</style>
