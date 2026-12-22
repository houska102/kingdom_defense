<script setup lang="ts">
import { computed } from 'vue'
import { isCaravan } from '@/game/caravan'
import { tileDefense } from '@/game/entities'
import {
  attackOnTile,
  escapeFails,
  escapeStatus,
  exposedSidesOf,
  remainingPreview,
  state,
  tileAt,
  tileDef,
} from '@/game/store'
import CellAttackOverlay from './CellAttackOverlay.vue'

const props = defineProps<{ cell: number; active: boolean }>()
const position = computed(
  () =>
    String.fromCharCode(65 + (props.cell % state.gridSize)) +
    (1 + Math.floor(props.cell / state.gridSize)),
)
const tile = computed(() => tileAt(props.cell))
const attack = computed(() => tile.value && attackOnTile(tile.value.id))
const threat = computed(() => (attack.value && remainingPreview(attack.value)?.tileDamage) || 0)
const exposed = computed(() => (tile.value ? exposedSidesOf(tile.value) : []))
const place = computed(
  () => !tile.value && state.selectedTileDefId && tileDef(state.selectedTileDefId)?.name,
)
const title = computed(() =>
  [
    position.value,
    tile.value?.def.name || (place.value ? `Place ${place.value}` : 'Empty'),
    exposed.value.length && `Exposed from ${exposed.value.join(', ')}: attacked first`,
    tile.value?.prebuilt && 'Prebuilt: cannot be moved',
    tile.value?.bonusDefense && `Defense modifier: ${tile.value.bonusDefense}`,
  ]
    .filter(Boolean)
    .join(' · '),
)
</script>

<template>
  <button
    class="cell"
    :class="{
      attacked: attack,
      placing: place,
      ruined: tile?.health === 0,
      target: active && state.phase === 'draft',
    }"
    :title="title"
  >
    <template v-if="tile">
      <div class="caption">
        <div class="name">{{ tile.def.name }}<template v-if="!tile.health"> · Ruins</template></div>
        <div class="stats">
          <span v-if="!tile.health" class="danger">Destroyed</span>
          <span v-else :class="{ danger: tile.bonusDefense < 0 }">DEF {{ tileDefense(tile) }}</span>
          <span class="hp"
            >{{ tile.health }}/{{ tile.def.health }}<span class="suffix"> HP</span></span
          >
        </div>
        <div
          class="health"
          :style="{ '--max': tile.def.health }"
          :title="`HP ${tile.health}/${tile.def.health}, taking ${threat}`"
        >
          <span
            :style="{ width: `${(100 * Math.max(0, tile.health - threat)) / tile.def.health}%` }"
          />
          <span
            class="loss"
            :style="{ width: `${(100 * Math.min(tile.health, threat)) / tile.def.health}%` }"
          />
        </div>
      </div>
      <CellAttackOverlay v-if="attack" :attack="attack" :tile="tile" />
      <span v-if="tile.escaping" class="badge" :class="{ danger: escapeFails(escapeStatus(tile)) }">
        {{ escapeFails(escapeStatus(tile)) ? 'Escape fails' : 'Escaping' }}
      </span>
      <span v-else-if="isCaravan(tile) && tile.hoard" class="badge">{{ tile.hoard }} gold</span>
      <span v-else-if="tile.prebuilt && state.phase === 'setup'" class="badge">Prebuilt</span>
    </template>
    <span v-else-if="place" class="placement"><span>+</span>Place {{ place }}</span>
  </button>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.cell {
  position: relative;
  container-type: inline-size;
  overflow: hidden;
  padding: 0;
  border: 0;
  outline-offset: -2px;
  background: transparent;
  box-shadow: inset 0 0 0 0.6px #c9ba854a;
  color: $color-text;
  text-align: left;
  font: inherit;
  text-shadow:
    0 1px 2px black,
    0 0 5px black;
  cursor: pointer;

  &::before {
    content: '';
    position: absolute;
    inset: 2px;
    pointer-events: none;
    background:
      linear-gradient(#d2a44988 0 0) top left,
      linear-gradient(#d2a44988 0 0) top right,
      linear-gradient(#d2a44988 0 0) bottom left,
      linear-gradient(#d2a44988 0 0) bottom right;
    background-size: 7% 7%;
    background-repeat: no-repeat;
    mask:
      linear-gradient(#000 0 0) content-box,
      linear-gradient(#000 0 0);
    mask-composite: exclude;
    padding: 1px;
  }
  &:hover {
    background-color: #ffffff0c;
  }
  &.target,
  &.placing:is(:hover, :focus-visible) {
    outline: 2px solid $color-accent;
    background-color: #dfab4726;
  }
  &.attacked {
    outline: 2px solid $color-attack;
    &::before {
      display: none;
    }
  }
}

.placement {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  gap: 6cqw;
  color: $color-text;
  font-size: clamp(9px, 11cqw, 17px);
  text-align: center;
  visibility: hidden;
  .cell:is(:hover, :focus-visible) & {
    visibility: visible;
  }
  span {
    font-size: 1.7em;
    color: $color-accent;
  }
}

.caption {
  position: absolute;
  inset: auto 0 0;
  padding: 12% 7% 6%;
  background: linear-gradient(transparent, #03070aa8 38%, #03070aec 86%, transparent);
  line-height: 1.22;
  font-variant-numeric: tabular-nums;
  font-size: clamp(8px, 8.6cqw, 15px);
}
.name {
  font-size: clamp(9px, 10.4cqw, 18px);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  .ruined & {
    color: $color-muted;
  }
}
.stats {
  display: flex;
  justify-content: space-between;
  gap: 2px;
  color: $color-accent;
}
.hp {
  color: $color-text;
}
.danger {
  color: $color-attack;
}
.health {
  display: flex;
  position: relative;
  margin-top: 2%;
  height: clamp(3px, 3.4cqw, 6px);
  background: #161c20;
  outline: 1px solid #806439a6;
  span {
    background: #8db77d;
    transition: width 0.25s;
    &.loss {
      background: $color-attack;
    }
  }
  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, #10101ab3 1px, transparent 1px) 0 0 /
      calc(100% / var(--max)) 100%;
  }
}
.badge {
  position: absolute;
  inset: 6% auto auto 6%;
  border: 1px solid $color-border;
  padding: 1px 4px;
  background: #21180dde;
  color: $color-accent;
  font-size: clamp(8px, 8.4cqw, 14px);
  .attacked & {
    top: 21%;
  }
  &.danger {
    color: $color-attack;
  }
}
@container (max-width: 98px) {
  .suffix {
    display: none;
  }
  .caption {
    padding: 8% 5% 5%;
  }
}
@container (max-width: 61px) {
  .stats > :first-child {
    display: none;
  }
  .caption {
    padding: 5%;
  }
  .name {
    font-size: 8px;
  }
  .badge {
    padding: 0 1px;
  }
}
</style>
