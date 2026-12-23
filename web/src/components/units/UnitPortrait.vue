<script setup lang="ts">
import { computed } from 'vue'
import { unitArt } from '@/canvas/art'
import type { UnitDamage } from '@/game/combat'
import { describeUnitPassive, maxEndurance } from '@/game/entities'
import { state } from '@/game/store'
import type { Unit, UnitDef } from '@/game/types'

const props = defineProps<{
  def: UnitDef
  interactive: boolean
  unit?: Unit
  ammo?: number
  damage?: UnitDamage
  rushed?: boolean
}>()

const stats = computed(() => {
  const { unit, def, damage } = props
  return [
    {
      label: 'HP',
      value: unit?.health ?? def.health,
      max: def.health,
      loss: damage?.healthLoss ?? 0,
    },
    {
      label: 'END',
      value: unit?.endurance ?? def.endurance,
      max: unit ? maxEndurance(unit, state.fallenUnits) : def.endurance,
      loss: damage?.enduranceLoss ?? 0,
    },
  ]
})
</script>

<template>
  <component
    :is="interactive ? 'button' : 'div'"
    :type="interactive ? 'button' : undefined"
    class="portrait-card"
    :class="{ detailed: interactive && unit }"
  >
    <img :src="unitArt(def.id)" alt="" draggable="false" />
    <span class="identity">
      <span class="name">{{ def.name }}</span>
      <span class="strength">
        Strength {{ def.strength }}
        <strong v-if="rushed" title="Rushed in, half strength">½</strong>
        <template v-if="def.ammo !== undefined">
          · Ammo {{ ammo ?? def.ammo }}/{{ def.ammo }}
          <strong v-if="ammo === 0"> · Melee</strong>
        </template>
      </span>
      <slot />
    </span>
    <span v-if="def.passive" class="passive">{{ describeUnitPassive(def.passive) }}</span>
    <span class="meters">
      <span
        v-for="{ label, value, max, loss } in stats"
        :key="label"
        class="meter"
        :class="label"
        :title="`${label}: ${value}/${max}${loss ? `, taking ${loss}` : ''}`"
      >
        {{ label }}
        <span v-if="max <= 6" class="pips" aria-hidden="true">
          <span
            v-for="n in max"
            :key="n"
            :class="{ empty: n > value, threatened: n <= value && n > value - loss }"
          />
        </span>
        <span :class="{ number: max <= 6 }">{{ value }}/{{ max }}</span>
        <span v-if="loss && !interactive" class="loss">−{{ loss }}</span>
      </span>
    </span>
    <slot name="notes" />
  </component>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.portrait-card {
  display: grid;
  grid-template-columns: min(35%, 5.8em) minmax(0, 1fr);
  align-items: center;
  gap: 0.8em 1em;
  width: 100%;
  padding: 0.6em 0.6em 0.8em;
  border: 1px solid $color-border;
  border-radius: 0;
  background: $color-surface-raised;
  color: $color-muted;
  font:
    ui(10) / 1.25 system-ui,
    sans-serif;
  text-align: left;

  &:enabled {
    cursor: pointer;

    &:hover,
    &:focus-visible {
      border-color: $color-accent;
      background: rgba($color-accent, 0.12);
    }
  }

  &:focus-visible {
    outline: 1px solid $color-accent;
    outline-offset: -2px;
  }

  img {
    width: 100%;
    height: 6.3em;
    object-fit: cover;
    object-position: center top;
    border: 1px solid $color-border;
    background: $color-bg;
  }
}

.identity {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5em;
  overflow-wrap: anywhere;
}

.name {
  color: $color-text;
  font: 1.55em / 1.1 $font-display;
}

.strength {
  color: $color-accent;
  font-size: 1.05em;

  strong {
    color: $color-attack;
  }
}

.passive {
  grid-column: 1 / -1;
  color: $color-text;
  line-height: 1.35;
}

.meters {
  grid-column: 1 / -1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  padding-right: var(--meter-inset, 0);
  font-size: 0.9em;
}

.meter {
  // Keep the screen-reader count inside its card when the roster scrolls.
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.75em;
}

.loss {
  padding-right: 0.5em;
  color: $color-accent;
}

.pips {
  display: flex;
  flex: 1;
  gap: 1px;

  span {
    flex: 0 1 1em;
    height: 0.8em;
    background: $color-danger;

    .END & {
      background: $color-endurance;
    }

    &.empty {
      background: $color-track;
    }

    &.threatened {
      background: $color-accent;
    }
  }
}

.portrait-card:not(.detailed) .number {
  position: absolute;
  inset: 0 auto auto 0;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.portrait-card.detailed {
  grid-template-columns: 4.5em minmax(0, 1fr);
  font-size: 12px;
  gap: 0.4em 0.75em;

  img {
    grid-row: 1 / 3;
    height: 5.5em;
  }

  .identity {
    gap: 0.2em;
  }

  .meters {
    grid-column: 2;
    grid-row: 2;
    gap: 0.5em;
  }

  .meter {
    gap: 0.3em;
  }

  .pips {
    min-width: 0;
  }
}

@media (max-width: $mobile-max) {
  .portrait-card {
    font-size: 12px;
  }
}
</style>
