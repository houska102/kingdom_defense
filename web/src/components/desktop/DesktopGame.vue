<script setup lang="ts">
import { computed, ref } from 'vue'
import CityGrid from '@/components/board/CityGrid.vue'
import GameHeader from '@/components/layout/GameHeader.vue'
import TileInfoModal from '@/components/modals/TileInfoModal.vue'
import DefendModal from '@/components/mobile/DefendModal.vue'
import AttackPanel from '@/components/panels/AttackPanel.vue'
import BattleEventsPanel from '@/components/panels/BattleEventsPanel.vue'
import GameOver from '@/components/panels/GameOver.vue'
import TilePalette from '@/components/panels/TilePalette.vue'
import TilePreview from '@/components/panels/TilePreview.vue'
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

const inspectedCell = ref<number | null>(null)
const inspectedTile = computed(() =>
  inspectedCell.value === null ? undefined : tileAt(inspectedCell.value),
)
</script>

<template>
  <main class="app">
    <GameHeader desktop>
      <TreasuryPanel v-if="inBattle" />
      <p v-else>{{ state.gold }} gold</p>
      <UnlocksPanel v-if="!cityOver" />
      <TurnLog />
    </GameHeader>

    <div class="layout" :class="{ finished: cityOver }">
      <aside v-if="!cityOver" class="frame units" aria-label="Garrison and battle events">
        <UnitPicker v-if="state.phase === 'setup'" />
        <UnitRoster v-else />
        <BattleEventsPanel />
      </aside>

      <div class="board">
        <CityGrid
          :highlight="gridHighlight"
          @cell-click="onCellClick"
          @inspect="inspectedCell = $event"
        />
      </div>

      <GameOver v-if="cityOver" />
      <aside v-else class="frame side" aria-label="City orders">
        <div v-if="tileTargeting" class="targeting">
          <p class="hint">{{ state.pendingCard?.name }}: click a standing tile.</p>
          <button class="btn secondary" @click="cancelPendingCard">Cancel</button>
          <TilePreview v-if="inspectedTile" :tile="inspectedTile" />
        </div>
        <template v-else-if="state.phase === 'setup'">
          <TilePalette :inspected="inspectedTile" />
          <button class="btn defend" :disabled="!canStartCity()" @click="startCity">
            Defend the city
          </button>
        </template>
        <AttackPanel v-else :inspected="inspectedTile" @select="defendAttackId = $event" />
      </aside>
    </div>
  </main>

  <DefendModal
    v-if="defendAttack"
    :attack="defendAttack"
    @select="defendAttackId = $event"
    @close="defendAttackId = null"
  />
  <TileInfoModal v-if="infoTileId" :tile-id="infoTileId" @close="infoTileId = null" />
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.app {
  /* The square board limits the width of all three columns on wide screens. */
  --board-size: clamp(500px, 100dvh - #{ui(60)}, 1024px);
  max-width: calc(var(--board-size) * 972 / 566 + ui(52));
  margin: 0 auto;
  padding: 0 ui(14) ui(12);
}

.layout {
  display: grid;
  grid-template-columns: 203fr minmax(0, 566fr) 203fr;
  gap: ui(12);
  margin-top: ui(7);

  &.finished {
    grid-template-columns: minmax(0, 566fr) minmax(400px, 418fr);
    align-items: start;
  }
}

.board {
  aspect-ratio: 1;
  width: 100%;
}

.frame {
  /* Later cities can have many more cards. Only the board sets the row height. */
  contain: size layout;
  min-height: 0;
  overflow: auto;
  padding: ui(10);
  border: 1px solid $color-border;
  $corner: url("data:image/svg+xml,%3Csvg viewBox='0 0 5 5' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath fill='%23e8b55b' d='M2.5 0 5 2.5 2.5 5 0 2.5Z'/%3E%3C/svg%3E");
  background:
    $corner left top no-repeat,
    $corner right top no-repeat,
    $corner left bottom no-repeat,
    $corner right bottom no-repeat,
    $color-surface;
  background-size: ui(5) ui(5);
  outline: 1px solid rgba($color-border, 0.3);
  outline-offset: -4px;
}

.units {
  padding-top: ui(14);
}

.side {
  display: flex;
  flex-direction: column;
  padding-bottom: ui(19);
}

.defend {
  flex: none;
  height: ui(40);
  margin: auto ui(3) 0;
  padding: 0;
  background: #342719;
  font-size: ui(15);
}

.targeting {
  padding: ui(4);
  font-size: ui(14);
}
</style>
