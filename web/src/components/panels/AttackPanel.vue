<script setup lang="ts">
import { computed, ref } from 'vue'
import TileExtras from '@/components/board/TileExtras.vue'
import TileInfo from '@/components/board/TileInfo.vue'
import { isCaravan } from '@/game/caravan'
import { attackOnTile, caravanGold, incomingAttacks, state } from '@/game/store'
import type { Tile } from '@/game/types'
import AttackInspector from './AttackInspector.vue'
import TilePreview from './TilePreview.vue'

const props = defineProps<{ inspected?: Tile }>()
const emit = defineEmits<{ select: [attackId: string] }>()

const selectedId = ref<string>()
const focus = computed(() => {
  if (props.inspected) return attackOnTile(props.inspected.id)
  const selected = state.attacks.find((attack) => attack.id === selectedId.value)
  if (selected?.status === 'incoming') return selected
  return incomingAttacks()[0] ?? selected ?? state.attacks[0]
})
const caravan = computed(() => state.tiles.find((tile) => tile.health > 0 && isCaravan(tile)))

function select(id: string) {
  if (state.phase !== 'battle') return
  selectedId.value = id
  emit('select', id)
}
</script>

<template>
  <section class="attacks" aria-label="Tile and attack details">
    <div :key="focus?.id ?? inspected?.id" class="scroll">
      <AttackInspector v-if="focus" :attack="focus" @select="select">
        <TileInfo v-if="inspected" :tile="inspected">
          <TileExtras :tile="inspected" preview />
        </TileInfo>
      </AttackInspector>
      <TilePreview v-else-if="inspected" :tile="inspected" />
      <template v-else>
        <h2>Tile details</h2>
        <p>Hover over a building to inspect it.</p>
      </template>
      <div
        v-if="!inspected && caravan && focus?.status !== 'fighting' && state.attacks.length <= 1"
        class="caravan"
      >
        <h3>{{ caravan.def.name }}</h3>
        {{ caravanGold() }} gold on board
      </div>
    </div>
    <button v-if="focus" class="btn" :disabled="state.phase !== 'battle'" @click="select(focus.id)">
      {{ focus.status === 'fighting' ? 'Reinforce' : 'Assign defenders' }}
    </button>
  </section>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.attacks {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  gap: 1em;
  font-size: calc(11px * var(--ui-scale, 1));
  color: $color-muted;
}

.scroll {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: thin;
}

h2,
h3 {
  margin: 0 0 0.5em;
  font: 400 1.9em/1.2 $font-display;
  color: $color-text;
}

.caravan {
  margin-top: 2.25em;
  color: $color-accent;

  h3 {
    font-size: 1.3em;
  }
}

.btn {
  min-height: calc(40px * var(--ui-scale, 1));
  margin-inline: 0.2em;
  padding-inline: 0.25em;
  font: 400 1.4em $font-display;
}
</style>
