<script setup lang="ts">
import { computed } from 'vue'
import { canEscape, escapeFails, escapeStatus, escapeTile, type EscapeStatus } from '@/game/store'
import type { Tile } from '@/game/types'

const props = defineProps<{ tile: Tile }>()

const status = computed(() => escapeStatus(props.tile))
const attacked = computed(() => status.value.kind !== 'leavesNow')
const blocked = computed(() => canEscape(props.tile) && escapeFails(status.value))
const warning = computed(() => canEscape(props.tile) && attacked.value && !!props.tile.escaping)
const eventCaveat = computed(() =>
  status.value.kind === 'getsAway' && status.value.incoming
    ? ', unless an event changes the attack'
    : '',
)

const hint = computed(() =>
  canEscape(props.tile) ? statusHint(status.value) : 'Can only be sent away during the battle.',
)

function statusHint(s: EscapeStatus): string {
  switch (s.kind) {
    case 'leavesNow':
      return 'Leaves the city now.'
    case 'alreadyHit':
      return 'Under attack: it already took damage in this fight, the escape would fail.'
    case 'damageGetsThrough':
      return `Under attack: ${s.damage} damage gets through, the escape would fail. Send defenders to block all of it.`
    case 'getsAway':
      return `Under attack: all damage is blocked, it gets away when the fight ends${eventCaveat.value}.`
  }
}
</script>

<template>
  <div class="escape-action">
    <button
      class="btn"
      :class="{ secondary: tile.escaping }"
      :disabled="!canEscape(tile)"
      @click="escapeTile(tile.id)"
    >
      {{ tile.escaping ? 'Cancel escape' : 'Escape' }}
    </button>

    <div v-if="warning" class="warning" role="alert">
      <strong>Under attack!</strong>
      <span> The {{ tile.def.name }} only gets away if it takes no damage during this fight. </span>
      <span v-if="status.kind === 'alreadyHit'">It already took damage, the escape will fail.</span>
      <span v-else-if="status.kind === 'damageGetsThrough'">
        {{ status.damage }} damage gets through right now, the escape will fail and it takes the
        hit. Send defenders to block all of it.
      </span>
      <span v-else>All damage is blocked, it leaves when the fight ends{{ eventCaveat }}.</span>
    </div>
    <span v-else class="hint" :class="{ blocked }">{{ hint }}</span>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.escape-action {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: $spacing;

  .btn {
    align-self: flex-start;
  }

  .hint {
    font-size: 13px;
    color: $color-muted;

    &.blocked {
      color: $color-attack;
    }
  }

  .warning {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: 4px;
    padding: $spacing $spacing * 1.5;
    border: 2px solid $color-attack;
    border-radius: $radius;
    background: rgba($color-attack, 0.15);
    color: $color-attack;
    font-size: 14px;

    strong {
      font-size: 15px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
  }
}
</style>
