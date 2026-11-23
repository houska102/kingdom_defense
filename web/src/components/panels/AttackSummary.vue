<script setup lang="ts">
import { computed } from 'vue'
import { RAIDERS_NAME } from '@/game/data'
import { describeEnemyPassive } from '@/game/enemies'
import { describeEffect } from '@/game/events'
import {
  enemyBonus,
  escapeFails,
  escapeStatus,
  previewAttack,
  remainingPreview,
  tileById,
} from '@/game/store'
import type { Attack } from '@/game/types'

const props = defineProps<{ attack: Attack }>()

const tile = computed(() => tileById(props.attack.tileId))
const preview = computed(() => previewAttack(props.attack))
const remaining = computed(() => remainingPreview(props.attack))
const bonus = computed(() => enemyBonus(props.attack))
const fighting = computed(() => props.attack.status === 'fighting')
const ticksLeft = computed(() => props.attack.duration - props.attack.elapsed)
const destroys = computed(
  () => !!tile.value && !!remaining.value && remaining.value.tileDamage >= tile.value.health,
)
const escape = computed(() => (tile.value?.escaping ? escapeStatus(tile.value) : undefined))
</script>

<template>
  <span class="title">
    {{ tile?.def.name }}
    <span class="strength">ATK {{ attack.strength }}</span>
    <span v-if="bonus > 0" class="strength">+{{ bonus }} from enemy passives</span>
    <span v-if="attack.merged > 0" class="merged">{{ attack.merged + 1 }} attacks merged</span>
    <span v-if="attack.deep" class="deep">half strength (behind front line)</span>
  </span>
  <span class="enemy" :class="attack.enemy?.faction">
    {{ attack.enemy?.name ?? RAIDERS_NAME }}
    <template v-if="attack.enemy">: {{ describeEnemyPassive(attack.enemy.passive) }}</template>
  </span>
  <span v-if="fighting" class="status">
    <span class="progress">
      <span :style="{ width: `${(attack.elapsed / attack.duration) * 100}%` }" />
    </span>
    Fighting, {{ ticksLeft }} {{ ticksLeft === 1 ? 'tick' : 'ticks' }} left
  </span>
  <span v-else class="status incoming">Incoming: send defenders, the fight starts on Resume.</span>
  <span v-if="attack.event" class="event" :class="attack.event.good ? 'good' : 'bad'">
    [{{ attack.event.title }}] {{ describeEffect(attack.event) }}
  </span>
  <span v-if="preview && remaining" class="stats">
    <template v-if="preview.reduction > 0">-{{ preview.reduction }} passives, </template>
    defense blocks {{ preview.blockedByTile }}, garrison absorbs {{ preview.absorbedByGarrison }},
    tile takes {{ preview.tileDamage }}
    <template v-if="fighting">({{ remaining.tileDamage }} still to come)</template>
    <strong v-if="destroys"> - tile will be destroyed!</strong>
  </span>
  <span v-if="escape" class="escape" :class="{ blocked: escapeFails(escape) }">
    <template v-if="escape.kind === 'alreadyHit'">Escape fails: it already took damage.</template>
    <template v-else-if="escape.kind === 'damageGetsThrough'">
      Escape fails: block {{ escape.damage }} more damage to get away.
    </template>
    <template v-else>Escaping: gets away when the fight ends.</template>
  </span>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.strength {
  margin-left: 4px;
  color: $color-attack;
}

.status {
  display: flex;
  align-items: center;
  gap: $spacing;
  font-size: 12px;
  color: $color-muted;

  &.incoming {
    color: $color-attack;
    font-weight: 600;
  }
}

.progress {
  flex: 0 0 80px;
  height: 6px;
  border-radius: 3px;
  background: $color-track;
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: $color-attack;
    transition: width 0.25s linear;
  }
}

.enemy {
  font-size: 12px;
  font-weight: 600;
  color: $color-muted;

  &.undead {
    color: $color-undead;
  }

  &.demons {
    color: $color-demons;
  }

  &.orcs {
    color: $color-orcs;
  }
}

.event {
  font-size: 12px;
  font-weight: 600;

  &.good {
    color: $color-health;
  }

  &.bad {
    color: $color-attack;
  }
}

.stats strong {
  color: $color-attack;
}

.escape {
  font-size: 13px;
  color: $color-accent;

  &.blocked {
    color: $color-attack;
  }
}

.deep {
  margin-left: 4px;
  font-size: 12px;
  color: $color-muted;
}

.merged {
  margin-left: 4px;
  font-size: 12px;
  color: $color-danger;
}
</style>
