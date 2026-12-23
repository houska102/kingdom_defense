<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { art } from '@/canvas/art'
import BattleMap from '@/components/board/BattleMap.vue'
import TileExtras from '@/components/board/TileExtras.vue'
import TileInfo from '@/components/board/TileInfo.vue'
import AttackInspector from '@/components/panels/AttackInspector.vue'
import AppModal from '@/components/shared/AppModal.vue'
import UnitCard from '@/components/units/UnitCard.vue'
import { RAIDERS_NAME } from '@/game/data'
import { describeEnemyPassive } from '@/game/enemies'
import { describeEffect } from '@/game/events'
import {
  assignUnit,
  attackOfUnit,
  currentEvent,
  currentNotice,
  enemyBonus,
  isLockedElsewhere,
  isUnitLocked,
  pause,
  remainingPreview,
  state,
  tileById,
  togglePause,
  unassignUnit,
  unitById,
  unitsAvailableFor,
  unitsOnAttack,
} from '@/game/store'
import type { Attack, Tile } from '@/game/types'

const props = defineProps<{ attack: Attack }>()
const emit = defineEmits<{ close: []; select: [attackId: string] }>()

// An escaping caravan leaves the grid on the same tick that its raid ends.
const tile = computed<Tile | undefined>(
  (previous) =>
    tileById(props.attack.tileId) ?? (previous?.id === props.attack.tileId ? previous : undefined),
)
const ended = computed(() => !state.attacks.some((a) => a.id === props.attack.id))
const forecast = computed(() => (ended.value ? undefined : remainingPreview(props.attack)))
const bonus = computed(() => enemyBonus(props.attack))
const fighting = computed(() => props.attack.status === 'fighting')
const assigned = computed(() => unitsOnAttack(props.attack.id))
const roster = computed(() => [...assigned.value, ...unitsAvailableFor(props.attack.id)])
const selectedId = ref<string>()
const placedArcher = ref<string>()
const selected = computed(() => (selectedId.value ? unitById(selectedId.value) : undefined))
const assignment = computed(() => (selected.value ? attackOfUnit(selected.value.id) : undefined))

watch([() => props.attack.id, () => state.paused], ([id, paused], [oldId]) => {
  if (id !== oldId || !paused) {
    selectedId.value = undefined
    placedArcher.value = undefined
  }
})

function selectUnit(id: string) {
  if (isUnitLocked(id)) return
  pause()
  placedArcher.value = undefined
  selectedId.value = selectedId.value === id ? undefined : id
}

function place(cell: number) {
  const unit = selected.value
  if (!unit || !state.paused) return
  assignUnit(unit.id, props.attack.id, cell)
  if (
    tile.value?.field?.entries &&
    unit.def.ammo &&
    props.attack.raid?.defenders[unit.id]?.cell === cell
  )
    placedArcher.value = unit.id
  selectedId.value = undefined
}

function recall() {
  if (!selected.value) return
  unassignUnit(selected.value.id)
  selectedId.value = undefined
}
</script>

<template>
  <AppModal
    v-if="tile"
    class="raid-dialog"
    :class="{ ended }"
    :title="`Defend ${tile.def.name}`"
    wide
    centered
    @close="emit('close')"
  >
    <AttackInspector v-if="!ended" :attack="attack" in-modal @select="emit('select', $event)" />
    <p v-else class="summary">
      {{ tile.def.name }} · {{ tile.health }} / {{ tile.def.health }} HP ·
      {{ attack.tileDamageDealt }} damage taken
    </p>
    <p v-if="attack.event" class="event" :class="attack.event.good ? 'good' : 'bad'">
      {{ attack.event.title }} · {{ describeEffect(attack.event) }}
    </p>

    <div class="deployment">
      <section class="field">
        <div class="frame">
          <BattleMap
            v-if="tile.field && (ended || (!currentEvent() && !currentNotice()))"
            :key="attack.id"
            :tile="tile"
            :attack="attack"
            :selected="selectedId"
            :placed="placedArcher"
            @place="place"
            @select="selectUnit"
          />
          <div v-if="ended" class="result" :class="tile.health ? 'good' : 'bad'" role="status">
            {{ tile.health ? 'Victory' : 'Defeat' }} · {{ tile.def.name }}
            {{ !tile.health ? 'destroyed' : tileById(tile.id) ? 'held' : 'escaped' }}
          </div>
        </div>
        <p v-if="tile.field?.wall">
          Guard the marked ladder tops. Squads take <strong>50% less damage</strong> on the parapet
          and in both rows behind it.
        </p>
        <p v-else-if="tile.field?.entries" aria-live="polite">
          <template v-if="selected?.def.ammo">
            <strong class="lane-key">Blue cells</strong> show clear shots.
            <span class="pointer-hint">Hover or focus a gold cell to preview firing lanes.</span>
            <span class="touch-hint">Tap a gold cell to deploy and see firing lanes.</span>
          </template>
          <template v-else-if="placedArcher">
            <strong class="lane-key">Blue cells</strong> show clear shots from this squad’s post.
            Buildings block arrows.
          </template>
          <template v-else>
            Guard the streets marked by red arrows. +N shows squads waiting to enter. Buildings
            block arrows.
          </template>
        </p>
        <p v-else>
          Block the approach with melee squads. Keep archers behind them. Each raider that reaches
          the building strikes once.
        </p>
      </section>

      <section class="garrison" :inert="ended">
        <div class="orders" aria-live="polite">
          <template v-if="ended">
            <h3>Battle over</h3>
          </template>
          <template v-else-if="selected">
            <p>
              <strong>{{ selected.def.name }}</strong> · Choose a highlighted cell
              <template v-if="assignment && assignment.id !== attack.id">
                to transfer from {{ tileById(assignment.tileId)?.def.name }}
              </template>
            </p>
            <button v-if="assignment?.id === attack.id" class="btn secondary" @click="recall">
              Recall
            </button>
            <button class="btn secondary" @click="selectedId = undefined">Cancel</button>
          </template>
          <template v-else>
            <h3>Garrison</h3>
            <span
              >{{ assigned.length }} {{ assigned.length === 1 ? 'squad' : 'squads' }} defending
              here</span
            >
          </template>
        </div>
        <p v-if="!roster.length">Your whole garrison has fallen.</p>
        <p v-else-if="ended">Surviving squads have returned to the garrison.</p>
        <p v-else-if="fighting">
          Engaged squads are locked. Select a reinforcement to pause and deploy at half strength.
        </p>
        <p v-else>
          Select a squad, then a highlighted cell. Move or recall it before resuming all fronts.
        </p>
        <div v-if="roster.length" :key="attack.id" class="roster">
          <UnitCard
            v-for="unit in roster"
            :key="unit.id"
            :unit="unit"
            targeting
            :disabled="isUnitLocked(unit.id)"
            :class="{ elsewhere: isLockedElsewhere(unit.id, attack.id) }"
            :aria-pressed="selectedId === unit.id"
            @click="selectUnit(unit.id)"
          />
        </div>
      </section>
    </div>

    <div class="details">
      <div class="enemy">
        <img :src="art[attack.enemy?.faction ?? state.enemyFaction]" alt="" />
        <p>
          <strong>{{ attack.enemy?.name ?? RAIDERS_NAME }}</strong>
          <template v-if="attack.enemy">
            · {{ attack.enemy.description }} {{ describeEnemyPassive(attack.enemy.passive) }}
          </template>
          <span v-if="bonus"> · +{{ bonus }} ATK from enemy passives</span>
          <span v-if="attack.merged"> · {{ attack.merged + 1 }} attacks merged</span>
          <span v-if="attack.deep"> · Half strength behind the front line</span>
        </p>
      </div>
      <div>
        <p v-if="forecast" class="forecast">
          <strong>Forecast</strong>
          <template v-if="forecast.reduction"> · Passives −{{ forecast.reduction }}</template>
          · Defense blocks {{ forecast.blockedByTile }} · Garrison blocks
          {{ forecast.absorbedByGarrison }} · {{ forecast.tileDamage }} building damage
        </p>
        <TileInfo :tile="tile">
          <TileExtras v-if="!ended" :tile="tile" />
        </TileInfo>
      </div>
    </div>

    <template #footer>
      <span class="clock">
        {{ state.gold }} gold
        <span v-if="!ended" :class="{ good: !state.paused }">
          · {{ state.paused ? 'Paused' : `Live · ${state.speed}×` }}
        </span>
      </span>
      <button class="btn secondary" @click="emit('close')">City</button>
      <button v-if="!ended" class="btn" @click="togglePause">
        {{ state.paused ? 'Resume' : 'Pause' }}
      </button>
    </template>
  </AppModal>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.raid-dialog.backdrop {
  padding: $spacing;
  font-size: 13px;
  line-height: 1.4;

  &.ended {
    z-index: 11;
  }

  :deep(.modal) {
    max-height: calc(100dvh - 2 * #{$spacing});

    @media (min-width: 761px) {
      width: min(100%, 1000px);
    }
  }

  :deep(footer) {
    padding-top: $spacing;
    border-top: 1px solid $color-border;
  }
}

p {
  margin: 0;
  color: $color-muted;
}

strong {
  color: $color-text;
}

.lane-key {
  color: #95ecff;
}

@media (hover: hover) {
  .touch-hint {
    display: none;
  }
}

@media (hover: none) {
  .pointer-hint {
    display: none;
  }
}

.good {
  color: $color-health;
}

.bad {
  color: $color-attack;
}

.clock {
  margin-right: auto;
  color: $color-accent;
  font-variant-numeric: tabular-nums;
}

.event {
  margin-top: 4px;
}

.deployment,
.details {
  display: grid;
  gap: $spacing * 2;
  margin-top: $spacing;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);

  @media (max-width: 760px) {
    grid-template-columns: minmax(0, 1fr);
    gap: $spacing;
  }
}

.frame {
  position: relative;
  aspect-ratio: 4 / 3;
  max-width: max(400px, 75dvh);
  margin: 0 auto $spacing;
  background: $color-bg;
  outline: 1px solid #957345;
  box-shadow: 0 4px 12px #0007;
}

.result {
  position: absolute;
  inset: 40% 0 auto;
  padding: $spacing * 1.5 $spacing;
  border-block: 1px solid currentColor;
  background: rgba($color-bg, 0.92);
  font: 400 clamp(18px, 3vw, 26px) / 1.25 $font-display;
  text-align: center;
  animation: reveal 160ms ease-out 250ms both;
}

@keyframes reveal {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

.garrison,
.roster {
  display: flex;
  flex-direction: column;
  gap: $spacing;
}

.garrison {
  // Let the field set the row height, even in cities with large garrisons.
  contain: size;
}

.orders {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-height: 36px;
  color: $color-muted;

  h3 {
    margin: 0;
    font: 400 19px $font-display;
    color: $color-accent;
  }

  .btn {
    padding-inline: $spacing;
    font-size: 14px;
  }
}

.roster {
  overflow-y: auto;
  overscroll-behavior: contain;

  > * {
    flex: none;
  }

  [aria-pressed='true'] {
    border-color: $color-accent;
    background: rgba($color-accent, 0.14);
    box-shadow: inset 3px 0 $color-accent;
  }

  .elsewhere {
    opacity: 0.65;
  }
}

.details {
  border-top: 1px solid $color-border;
  padding-top: $spacing;
}

.enemy {
  display: flex;
  align-items: flex-start;
  gap: $spacing;

  img {
    width: 56px;
    filter: drop-shadow(0 3px 4px #000b);
  }
}

.forecast {
  margin-bottom: $spacing;
}

@media (max-width: 760px) {
  .garrison {
    contain: none;
    gap: 4px;
  }

  .roster {
    flex-direction: row;
    overflow-x: auto;
    scroll-snap-type: x proximity;
    padding-bottom: 4px;

    > * {
      flex-basis: min(88%, 280px);
      scroll-snap-align: start;
    }
  }
}
</style>
