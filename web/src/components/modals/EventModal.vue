<script setup lang="ts">
import { computed } from 'vue'
import AppModal from '@/components/shared/AppModal.vue'
import { describeBattleEffect } from '@/game/battleEvents'
import { PREVENT_BATTLE_EVENT_COST } from '@/game/data'
import { describeEffect } from '@/game/events'
import {
  acknowledgeBattleEvent,
  acknowledgeEvent,
  canPreventBattleEvent,
  currentBattleEvent,
  currentCity,
  currentEvent,
  eventImpact,
  preventBattleEvent,
  state,
} from '@/game/store'

const battleEvent = computed(() => currentBattleEvent())
const triggered = computed(() => currentEvent())
const impact = computed(() => (triggered.value ? eventImpact(triggered.value) : undefined))
const event = computed(() => battleEvent.value ?? triggered.value?.event)
</script>

<template>
  <AppModal
    v-if="event"
    :title="event.title"
    :closable="false"
    :tone="event.good ? 'good' : 'bad'"
    centered
    top
  >
    <span class="tag" :class="event.good ? 'good' : 'bad'">
      <template v-if="battleEvent">{{ event.good ? 'A good omen' : 'A bad omen' }}</template>
      <template v-else>{{ event.good ? 'Fortune favors you' : 'Misfortune strikes' }}</template>
    </span>
    <p class="text">{{ event.text }}</p>

    <div v-if="battleEvent" class="impact">
      <div class="effect">{{ describeBattleEffect(battleEvent.effect) }}</div>
      <div>Lasts for the whole defense of {{ currentCity().name }}.</div>
    </div>

    <div v-else-if="triggered && impact" class="impact">
      <div class="effect">{{ describeEffect(triggered.event) }} on {{ impact.tile.def.name }}</div>
      <div v-if="impact.attackBefore !== impact.attackAfter">
        Attack on {{ impact.tile.def.name }}: {{ impact.attackBefore }} -> {{ impact.attackAfter }}
      </div>
      <div>
        Damage to {{ impact.tile.def.name }}: {{ impact.before.tileDamage }} ->
        {{ impact.after.tileDamage }}
      </div>
      <div v-if="impact.before.absorbedByGarrison !== impact.after.absorbedByGarrison">
        Absorbed by garrison: {{ impact.before.absorbedByGarrison }} ->
        {{ impact.after.absorbedByGarrison }}
      </div>
      <div>Affects the whole fight.</div>
    </div>

    <template #footer>
      <span v-if="battleEvent" class="counter">
        Omen {{ state.battleEventIndex + 1 }} of {{ state.battleEvents.length }}
      </span>
      <span v-else class="counter">
        Event {{ state.eventIndex + 1 }} of {{ state.pendingEvents.length }}
      </span>
      <button
        v-if="battleEvent && !battleEvent.good"
        class="btn"
        :disabled="!canPreventBattleEvent()"
        :title="
          state.gold < PREVENT_BATTLE_EVENT_COST
            ? `Need ${PREVENT_BATTLE_EVENT_COST - state.gold} more gold.`
            : undefined
        "
        @click="preventBattleEvent"
      >
        Prevent ({{ PREVENT_BATTLE_EVENT_COST }} gold)
      </button>
      <button class="btn" @click="battleEvent ? acknowledgeBattleEvent() : acknowledgeEvent()">
        Continue
      </button>
    </template>
  </AppModal>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.tag {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 1px;

  &.good {
    color: $color-health;
  }

  &.bad {
    color: $color-attack;
  }
}

.text {
  margin: 4px 0 $spacing * 2;
  font-style: italic;
  line-height: 1.5;
}

.impact {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: $spacing * 1.5;
  border-radius: $radius;
  background: $color-surface-raised;
  font-size: 14px;

  .effect {
    font-weight: 700;
  }
}

.counter {
  margin-right: auto;
  font-size: 13px;
  color: $color-muted;
}
</style>
