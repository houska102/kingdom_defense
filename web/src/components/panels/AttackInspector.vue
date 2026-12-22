<script setup lang="ts">
import { computed } from 'vue'
import { art, tileArt } from '@/canvas/art'
import { attackSide } from '@/canvas/attackSide'
import { CHARGE_TICKS } from '@/canvas/horde'
import SiegeView from '@/components/board/SiegeView.vue'
import { RAIDERS_NAME } from '@/game/data'
import { hasPassive, isAdjacent } from '@/game/entities'
import {
  escapeFails,
  escapeStatus,
  remainingPreview,
  state,
  tileById,
  unitsOnAttack,
} from '@/game/store'
import type { Attack, Tile } from '@/game/types'
import AssignedChips from './AssignedChips.vue'

const props = defineProps<{ attack: Attack; inModal?: boolean }>()
const emit = defineEmits<{ select: [attackId: string] }>()

const tile = computed(() => tileById(props.attack.tileId))
const side = computed(() => attackSide(props.attack))
const fighting = computed(() => props.attack.status === 'fighting')
const remaining = computed(() => remainingPreview(props.attack))
const defenders = computed(() => unitsOnAttack(props.attack.id))
const falls = computed(
  () => tile.value && remaining.value && remaining.value.tileDamage >= tile.value.health,
)
const otherFronts = computed(() => state.attacks.filter((a) => a.id !== props.attack.id))

function position(target?: Tile) {
  if (!target) return ''
  const column = String.fromCharCode(65 + (target.cell % state.gridSize))
  return `${column}${Math.floor(target.cell / state.gridSize) + 1}`
}

function defenderNames(attack: Attack) {
  return (
    unitsOnAttack(attack.id)
      .map((u) => u.def.name + (attack.rushed?.includes(u.id) ? ' ½' : ''))
      .join(', ') || 'None'
  )
}

// The preview combines city and unit passives. Name a single source only when unambiguous.
const reductionLabel = computed(() => {
  const target = tile.value
  if (!target || defenders.value.length) return 'Passives'
  const sources = state.tiles.filter(
    (t) =>
      t.health > 0 &&
      isAdjacent(t.cell, target.cell, state.gridSize) &&
      (hasPassive(t, 'adjacentAttackReduction') || hasPassive(t, 'adjacentFactionReduction')),
  )
  return sources.length === 1 ? sources[0].def.name : 'City defenses'
})
</script>

<template>
  <div v-if="tile && remaining" class="inspector" :class="{ expanded: inModal }">
    <nav v-if="inModal && otherFronts.length" aria-label="Attack fronts">
      <button
        v-for="front in state.attacks"
        :key="front.id"
        :aria-pressed="front.id === attack.id"
        @click="emit('select', front.id)"
      >
        {{ position(tileById(front.tileId)) }} · {{ tileById(front.tileId)?.def.name }}
        <span class="danger">ATK {{ remainingPreview(front)?.incoming }}</span>
      </button>
    </nav>

    <div
      class="overview"
      :class="{ selectable: !inModal && state.phase === 'battle' }"
      @click="!inModal && state.phase === 'battle' && emit('select', attack.id)"
    >
      <div class="target">
        <h2 v-if="!inModal">{{ tile.def.name }}</h2>
        <div class="location">
          {{ position(tile) }} &nbsp; / &nbsp; {{ side }}
          {{ side === state.attackDirection ? 'face' : 'flank' }}
        </div>
        <div v-if="fighting" class="siege">
          <SiegeView :key="attack.id" :attack="attack" />
        </div>
        <div v-else class="matchup">
          <img :src="tileArt(tile.def.id)" alt="" />
          <img
            :src="art[attack.enemy?.faction ?? state.enemyFaction]"
            :alt="attack.enemy?.name ?? RAIDERS_NAME"
          />
        </div>
      </div>

      <div class="report">
        <slot />
        <template v-if="fighting">
          <div class="pair">
            <h3 :title="attack.enemy?.description">{{ attack.enemy?.name ?? RAIDERS_NAME }}</h3>
            <strong class="danger">ATK {{ remaining.incoming }}</strong>
          </div>
          <div class="pair timing">
            <span>{{ attack.elapsed < CHARGE_TICKS ? 'Charging' : 'In combat' }}</span>
            {{ attack.elapsed }} / {{ attack.duration }} ticks
          </div>
          <div class="ticks" aria-hidden="true">
            <i
              v-for="tick in attack.duration"
              :key="tick"
              :class="{ done: tick <= attack.elapsed }"
            />
          </div>
        </template>
        <div v-else class="incoming danger" :title="attack.enemy?.description">
          Incoming &nbsp; / &nbsp; {{ remaining.incoming }}
        </div>

        <dl>
          <template v-if="fighting">
            <dt>Defenders</dt>
            <dd>{{ defenderNames(attack) }}</dd>
            <dt>Building HP</dt>
            <dd>{{ tile.health }} / {{ tile.def.health }}</dd>
          </template>
          <template v-else>
            <template v-if="remaining.reduction">
              <dt>{{ reductionLabel }}</dt>
              <dd>−{{ remaining.reduction }}</dd>
            </template>
            <dt>Tile defense</dt>
            <dd>−{{ remaining.blockedByTile }}</dd>
            <dt>Garrison</dt>
            <dd>{{ defenders.length ? `−${remaining.absorbedByGarrison}` : 'None' }}</dd>
          </template>
          <dt>{{ fighting ? 'Damage left' : 'Tile damage' }}</dt>
          <dd :class="remaining.tileDamage ? 'danger' : 'safe'">{{ remaining.tileDamage }}</dd>
        </dl>

        <div v-if="inModal || !otherFronts.length || !fighting || falls" class="outcome">
          <h3 :class="falls ? 'danger' : 'safe'">
            {{ tile.def.name }} {{ falls ? 'will fall' : 'will hold' }}
          </h3>
          <span v-if="!inModal">
            {{ fighting || defenders.length ? 'At current strength' : 'Without defenders' }}
          </span>
        </div>
        <p v-if="!inModal && tile.escaping" class="warning">
          {{ escapeFails(escapeStatus(tile)) ? 'Escape will fail' : 'Escaping after combat' }}
        </p>
        <AssignedChips v-if="!inModal && !fighting && defenders.length" :attack="attack" />
      </div>
    </div>

    <section v-if="!inModal && otherFronts.length" class="fronts">
      Also under attack
      <template v-for="front in otherFronts" :key="front.id">
        <button :disabled="state.phase !== 'battle'" @click="emit('select', front.id)">
          <span class="pair">
            <span class="name">
              {{ position(tileById(front.tileId)) }} &nbsp; {{ tileById(front.tileId)?.def.name }}
            </span>
            <strong class="danger">ATK {{ remainingPreview(front)?.incoming }}</strong>
          </span>
          {{ front.enemy?.name ?? RAIDERS_NAME }} &nbsp; / &nbsp; {{ defenderNames(front) }}
        </button>
        <AssignedChips v-if="front.status === 'incoming'" :attack="front" />
      </template>
    </section>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.inspector {
  font-size: calc(11px * var(--ui-scale, 1));
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  color: $color-muted;
  overflow-wrap: anywhere;
}

h2,
h3,
.name {
  margin: 0;
  font: 400 1.45em/1.2 $font-display;
  color: $color-text;
}

h2 {
  font-size: 1.9em;
  margin: 0.25em 0 0.35em;
}

.location {
  padding-bottom: 0.8em;
  border-bottom: 1px solid $color-border;
  color: $color-accent;
  font-size: 0.9em;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.siege {
  margin: 1em 0 1.3em;
  border: 1px solid $color-border;
}

.matchup {
  display: flex;
  align-items: center;
  justify-content: space-evenly;
  min-height: 8.5em;
  margin: 0.7em auto;

  img {
    width: 46%;
    aspect-ratio: 1;
    object-fit: contain;
    filter: drop-shadow(0 4px 4px #000b);
  }
}

.danger {
  color: $color-attack;
}

.safe {
  color: $color-health;
}

.incoming {
  padding-bottom: 0.8em;
  border-bottom: 1px solid $color-border;
  font-size: 1.15em;
  text-transform: uppercase;
  text-align: center;
  letter-spacing: 0.05em;
}

.pair {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5em;
}

strong {
  white-space: nowrap;
}

.timing {
  margin: 1em 0 0.7em;

  span {
    color: $color-undead;
  }
}

.ticks {
  display: flex;
  gap: 0.25em;

  i {
    flex: 1;
    height: 0.4em;
    background: $color-track;
  }

  .done {
    background: $color-accent;
  }
}

dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 1em 0.5em;
  margin: 0;
  padding: 1.3em 0;
  border-bottom: 1px solid $color-border;
}

dd {
  margin: 0;
  color: $color-text;
  text-align: right;
}

.outcome {
  margin-top: 1.65em;

  span {
    display: block;
    margin-top: 0.9em;
  }
}

.fronts,
.warning {
  margin-top: 1.1em;
  color: $color-accent;
}

.selectable {
  cursor: pointer;
}

button {
  font: inherit;
  text-align: left;
  background: none;
  color: $color-muted;
  border: 0;
  cursor: pointer;

  &:hover,
  &[aria-pressed='true'] {
    background: $color-surface-raised;
    color: $color-text;
    border-color: $color-accent;
  }

  &:focus-visible {
    outline: 1px solid $color-accent;
    outline-offset: -1px;
  }
}

.fronts button {
  display: block;
  width: 100%;
  padding: 0.8em 0 0.3em;

  .pair {
    margin-bottom: 0.45em;
  }

  .name {
    font-size: 1.3em;
  }
}

nav {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  margin-bottom: 1em;

  button {
    padding: 0.65em;
    border: 1px solid $color-border;
  }
}

.expanded {
  font-size: max(12px, calc(11px * var(--ui-scale, 1)));

  .overview {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    gap: 1em;
  }

  .location {
    text-align: center;
  }

  dl {
    padding: 0.75em 0;
    row-gap: 0.4em;
  }

  .outcome {
    margin-top: 0.6em;
  }

  .siege {
    margin: 0.6em 0;
  }
}
</style>
