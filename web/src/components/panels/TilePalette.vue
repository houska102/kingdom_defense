<script setup lang="ts">
import { computed } from 'vue'
import { tileArt } from '@/canvas/art'
import { tileDefense } from '@/game/entities'
import { garrisonPicks, pickedCount, selectTileDef, state, tileDef } from '@/game/store'
import type { Tile } from '@/game/types'

defineProps<{ inspected?: Tile }>()

const buildingOrder = ['keep', 'wall', 'watchtower', 'barracks', 'house', 'refugeeCaravan']
const entries = computed(() => {
  const ids = new Set([...buildingOrder, ...Object.keys(state.palette)])
  return [...ids].flatMap((defId) => {
    const def = tileDef(defId)
    const count = state.palette[defId]
    return def && count !== undefined ? [{ def, count }] : []
  })
})
const remaining = computed(() => entries.value.reduce((sum, entry) => sum + entry.count, 0))
const selected = computed(() => state.selectedTileDefId && tileDef(state.selectedTileDefId))
const hint = computed(() => {
  if (selected.value) return 'Select an empty tile.'
  if (!state.tiles.some((tile) => tile.def.essential))
    return 'Select the Keep and place it on an empty tile.'
  if (pickedCount() < garrisonPicks())
    return `Pick ${garrisonPicks()} garrison units before defending.`
  return 'Click a building you placed to take it back.'
})
</script>

<template>
  <section class="buildings">
    <h2>Buildings</h2>
    <p class="remaining">{{ remaining }} &nbsp;left to place</p>
    <div class="choices">
      <button
        v-for="{ def, count } in entries"
        :key="def.id"
        :title="`${def.name} · DEF ${def.defense} / HP ${def.health}\n${def.description}`"
        :aria-description="def.description"
        :aria-pressed="state.selectedTileDefId === def.id"
        :disabled="count === 0"
        @click="selectTileDef(def.id)"
      >
        <img :src="tileArt(def.id)" alt="" draggable="false" />
        {{ def.name }}
        <span class="count">{{ count }}</span>
      </button>
    </div>
    <div v-if="inspected" class="selection">
      <h3>{{ inspected.def.name }}</h3>
      <p class="stats">
        DEF {{ tileDefense(inspected) }} &nbsp; / &nbsp; HP {{ inspected.health }}/{{
          inspected.def.health
        }}
      </p>
      <p class="hint">{{ inspected.def.description }}</p>
    </div>
    <div v-else class="selection" aria-live="polite">
      <template v-if="selected">
        <h3>{{ selected.name }}</h3>
        <p class="stats">DEF {{ selected.defense }} &nbsp; / &nbsp; HP {{ selected.health }}</p>
      </template>
      <p class="hint">{{ hint }}</p>
    </div>
  </section>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.buildings {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  padding-top: ui(4);
  font-size: ui(10.5);
}

h2 {
  margin: 0 ui(5) ui(7);
  font: 400 ui(21) / 1.2 $font-display;
}

.remaining {
  margin: 0 ui(5);
  padding-bottom: ui(8);
  border-bottom: 1px solid $color-border;
  color: $color-accent;
  font-size: ui(9.5);
  line-height: 1.2;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.choices {
  display: grid;
  grid-auto-rows: ui(45);
  gap: ui(5);
  margin-top: ui(10);
  overflow-y: auto;
}

button {
  display: grid;
  grid-template-columns: ui(33) 1fr auto;
  align-items: center;
  gap: ui(7);
  padding: 0 ui(7) 0 ui(5);
  border: 1px solid rgba($color-border, 0.6);
  background: $color-surface-raised;
  color: $color-text;
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:disabled {
    cursor: default;
  }

  &:enabled:hover,
  &[aria-pressed='true'] {
    border-color: #ac8442;
    background: #30281b;
    box-shadow: inset 0 0 0 2px #251e14;
  }

  &:focus-visible {
    outline-offset: -2px;
  }
}

img {
  width: 100%;
  height: ui(33);
  object-fit: contain;
  filter: drop-shadow(0 ui(3) ui(3) black);
}

.count,
.stats {
  color: $color-accent;
}

.selection {
  margin: ui(25) ui(5) ui(12);

  h3 {
    margin: 0;
    font: 400 ui(17) / 1.2 $font-display;
  }

  .stats {
    margin: ui(8) 0 ui(14);
    font-size: ui(10);
    letter-spacing: 0.08em;
  }

  .hint {
    margin: 0;
    color: $color-muted;
    line-height: 1.45;
  }
}
</style>
