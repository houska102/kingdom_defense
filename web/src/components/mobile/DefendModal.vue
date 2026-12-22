<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import TileExtras from '@/components/board/TileExtras.vue'
import TileInfo from '@/components/board/TileInfo.vue'
import AttackInspector from '@/components/panels/AttackInspector.vue'
import AppModal from '@/components/shared/AppModal.vue'
import StatBar from '@/components/shared/StatBar.vue'
import UnitCard from '@/components/units/UnitCard.vue'
import { useMobile } from '@/composables/useMobile'
import { RAIDERS_NAME } from '@/game/data'
import { describeEnemyPassive } from '@/game/enemies'
import { describeEffect } from '@/game/events'
import {
  awaitingOrders,
  enemyBonus,
  holdTicks,
  isLockedElsewhere,
  previewAttack,
  remainingPreview,
  resume,
  state,
  tileById,
  toggleDefend,
  unitsAvailableFor,
  unitsOnAttack,
} from '@/game/store'
import type { Attack } from '@/game/types'

const props = defineProps<{ attack: Attack }>()
const emit = defineEmits<{ close: [] }>()

const mobile = useMobile()
onBeforeUnmount(holdTicks())

const selectedId = ref<string>()
const front = computed(() => state.attacks.find((a) => a.id === selectedId.value) ?? props.attack)
const tile = computed(() => tileById(front.value.tileId))
const tileDamage = computed(() => remainingPreview(front.value)?.tileDamage ?? 0)
const preview = computed(() => previewAttack(front.value))
const bonus = computed(() => enemyBonus(front.value))
const fighting = computed(() => front.value.status === 'fighting')
const assigned = computed(() => unitsOnAttack(front.value.id))
const available = computed(() => unitsAvailableFor(front.value.id))

const lockedElsewhere = (unitId: string) => isLockedElsewhere(unitId, front.value.id)
const toggle = (unitId: string) => toggleDefend(unitId, front.value.id)

function startFight() {
  resume()
  emit('close')
}
</script>

<template>
  <AppModal :title="`Defend ${tile?.def.name ?? ''}`" :wide="!mobile" @close="emit('close')">
    <div v-if="tile" class="columns summary">
      <AttackInspector :attack="front" in-modal @select="selectedId = $event" />
      <div>
        <StatBar
          class="tile-health"
          :value="tile.health"
          :max="tile.def.health"
          kind="health"
          :threat="tileDamage"
        />
        <TileInfo :tile="tile">
          <TileExtras :tile="tile" />
        </TileInfo>
        <p class="hint">
          <strong>{{ front.enemy?.name ?? RAIDERS_NAME }}</strong>
          <template v-if="front.enemy"> · {{ describeEnemyPassive(front.enemy.passive) }}</template>
          <span v-if="bonus"> · +{{ bonus }} ATK from enemy passives</span>
          <span v-if="front.merged"> · {{ front.merged + 1 }} attacks merged</span>
          <span v-if="front.deep"> · Half strength behind the front line</span>
        </p>
        <p v-if="front.event" class="hint" :class="front.event.good ? 'good' : 'bad'">
          {{ front.event.title }} · {{ describeEffect(front.event) }}
        </p>
        <p v-if="!fighting" class="hint">Incoming attacks start on Resume.</p>
        <p v-else-if="preview" class="hint">
          Full fight at current strength:
          <template v-if="preview.reduction">−{{ preview.reduction }} from passives,</template>
          defense blocks {{ preview.blockedByTile }}, garrison absorbs
          {{ preview.absorbedByGarrison }}, tile takes {{ preview.tileDamage }}.
        </p>
      </div>
    </div>

    <p v-if="state.units.length === 0" class="hint">Your whole garrison has fallen.</p>

    <!-- Mobile: one list, tap toggles. -->
    <template v-else-if="mobile">
      <h3>Garrison</h3>
      <p class="hint">
        Tap a unit to send it here, tap again to recall it.
        <template v-if="fighting">
          Units already fighting stay until their fight ends. Units sent now are rushed in at half
          strength.
        </template>
      </p>
      <div class="list">
        <UnitCard
          v-for="unit in state.units"
          :key="unit.id"
          :unit="unit"
          targeting
          :disabled="lockedElsewhere(unit.id)"
          @click="toggle(unit.id)"
        />
      </div>
    </template>

    <!-- Desktop: available garrison on the left, defenders of this attack on the right. -->
    <div v-else class="columns">
      <section>
        <h3>Available garrison</h3>
        <p class="hint">
          Click a unit to send it here. Units on incoming attacks are moved, units in a running
          fight can't leave it.
          <template v-if="fighting"
            >This fight is on, units sent now fight at half strength.</template
          >
        </p>
        <div class="list">
          <UnitCard
            v-for="unit in available"
            :key="unit.id"
            :unit="unit"
            targeting
            :disabled="lockedElsewhere(unit.id)"
            @click="toggle(unit.id)"
          />
          <p v-if="available.length === 0" class="hint">Everyone is defending here.</p>
        </div>
      </section>
      <section>
        <h3>Defending this attack</h3>
        <p class="hint">
          {{
            fighting
              ? 'The fight is on, defenders stay until it ends. Reinforcements are rushed in at half strength.'
              : 'Click a unit to recall it.'
          }}
        </p>
        <div class="list">
          <UnitCard
            v-for="unit in assigned"
            :key="unit.id"
            :unit="unit"
            targeting
            @click="toggle(unit.id)"
          />
          <p v-if="assigned.length === 0" class="hint">No defenders yet.</p>
        </div>
      </section>
    </div>

    <template #footer>
      <button v-if="awaitingOrders()" class="btn" @click="startFight">Resume</button>
      <button class="btn" :class="{ secondary: awaitingOrders() }" @click="emit('close')">
        Done
      </button>
    </template>
  </AppModal>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

h3 {
  margin: $spacing * 2 0 4px;
  font: 400 17px $font-display;
  color: $color-accent;
}

.hint {
  margin: 0 0 $spacing;
  font-size: 13px;
  color: $color-muted;
}

.tile-health {
  margin-bottom: $spacing;
}

.columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: $spacing * 3;
  align-items: start;

  @media (max-width: $mobile-max) {
    grid-template-columns: minmax(0, 1fr);
    gap: $spacing;
  }
}

.summary {
  border-bottom: 1px solid $color-border;
  padding-bottom: $spacing;
  margin-bottom: $spacing;

  strong {
    color: $color-text;
  }

  .good {
    color: $color-health;
  }

  .bad {
    color: $color-attack;
  }
}
</style>
