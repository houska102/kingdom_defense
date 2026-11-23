<script setup lang="ts">
import { computed } from 'vue'
import CityGrid from '@/components/board/CityGrid.vue'
import SetupHint from '@/components/board/SetupHint.vue'
import GameHeader from '@/components/layout/GameHeader.vue'
import TimeControls from '@/components/layout/TimeControls.vue'
import TileInfoModal from '@/components/modals/TileInfoModal.vue'
import DefendModal from '@/components/mobile/DefendModal.vue'
import AttackPanel from '@/components/panels/AttackPanel.vue'
import BattleEventsPanel from '@/components/panels/BattleEventsPanel.vue'
import GameOver from '@/components/panels/GameOver.vue'
import TilePalette from '@/components/panels/TilePalette.vue'
import TreasuryPanel from '@/components/panels/TreasuryPanel.vue'
import TurnLog from '@/components/panels/TurnLog.vue'
import UnlocksPanel from '@/components/panels/UnlocksPanel.vue'
import UnitPicker from '@/components/units/UnitPicker.vue'
import UnitRoster from '@/components/units/UnitRoster.vue'
import { useBoardInteraction } from '@/composables/useBoardInteraction'
import {
  canStartCity,
  cancelPendingCard,
  placeTile,
  removeTile,
  startCity,
  state,
  tileAt,
} from '@/game/store'

const {
  cityOver,
  inBattle,
  tileTargeting,
  gridHighlight,
  onCellClick,
  infoTileId,
  defendAttackId,
  defendAttack,
} = useBoardInteraction({
  /** Builds the selected tile on an empty cell, takes back a placed one. Prebuilt tiles show info. */
  onSetupClick: (cell) => {
    const tile = tileAt(cell)
    if (tile?.prebuilt) return false
    if (tile) removeTile(cell)
    else placeTile(cell)
    return true
  },
  setupHighlight: () => (state.selectedTileDefId ? 'empty' : 'filled'),
})

const BOARD_WIDTHS: Record<number, number> = { 4: 600, 5: 690, 6: 760 }
const boardWidth = computed(() => `${BOARD_WIDTHS[state.gridSize] ?? 600}px`)
</script>

<template>
  <main class="app" :class="{ wide: !cityOver }">
    <GameHeader />

    <div
      class="layout"
      :class="{ 'with-units': !cityOver }"
      :style="{ '--board-width': boardWidth }"
    >
      <div class="board">
        <CityGrid :highlight="gridHighlight" @cell-click="onCellClick" />
        <SetupHint v-if="state.phase === 'setup'" />
        <div v-else-if="tileTargeting" class="panel targeting">
          <p class="hint">{{ state.pendingCard?.name }}: click a standing tile.</p>
          <button class="btn secondary" @click="cancelPendingCard">Cancel</button>
        </div>
      </div>

      <div v-if="!cityOver" class="units">
        <UnitPicker v-if="state.phase === 'setup'" />
        <UnitRoster v-else />
      </div>

      <aside class="side">
        <section v-if="inBattle" class="panel">
          <TimeControls />
        </section>

        <BattleEventsPanel v-if="!cityOver" />

        <template v-if="state.phase === 'setup'">
          <TilePalette />
          <button class="btn" :disabled="!canStartCity()" @click="startCity">
            Defend the city
          </button>
        </template>

        <template v-else-if="inBattle">
          <TreasuryPanel />
          <AttackPanel @select="defendAttackId = $event" />
        </template>

        <GameOver v-else />

        <UnlocksPanel v-if="!cityOver" />

        <TurnLog />
      </aside>
    </div>
  </main>

  <DefendModal v-if="defendAttack" :attack="defendAttack" @close="defendAttackId = null" />
  <TileInfoModal v-if="infoTileId" :tile-id="infoTileId" @close="infoTileId = null" />
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.app {
  max-width: 1200px;
  margin: 0 auto;
  padding: $spacing * 4;

  &.wide {
    max-width: 1700px;
  }
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  gap: $spacing * 3;

  @media (max-width: $mobile-max) {
    grid-template-columns: 1fr;
  }
}

.layout.with-units {
  grid-template-columns: minmax(0, 1fr) minmax(0, calc(var(--board-width) + 48px)) 380px;
  align-items: start;

  .units {
    grid-row: 1;
    grid-column: 1;
  }

  .board {
    position: sticky;
    top: $spacing * 2;
    grid-row: 1;
    grid-column: 2;
  }

  .side {
    grid-row: 1;
    grid-column: 3;
  }

  @media (max-width: 1350px) {
    grid-template-columns: minmax(0, 1fr) 380px;

    .board {
      position: static;
      grid-row: 1;
      grid-column: 1;
    }

    .units {
      grid-row: 2;
      grid-column: 1;
    }

    .side {
      grid-row: 1 / span 2;
      grid-column: 2;
    }
  }

  @media (max-width: $mobile-max) {
    grid-template-columns: 1fr;

    .units,
    .board,
    .side {
      grid-column: auto;
      grid-row: auto;
    }
  }
}

.side {
  display: flex;
  flex-direction: column;
  gap: $spacing * 2;
}

.targeting {
  display: flex;
  align-items: center;
  gap: $spacing;
  margin-top: $spacing * 2;

  .hint {
    flex: 1;
    margin: 0;
  }
}
</style>
