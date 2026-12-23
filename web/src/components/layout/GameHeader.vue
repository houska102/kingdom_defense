<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppModal from '@/components/shared/AppModal.vue'
import { CAMPAIGN_LENGTH, FACTION_NAMES } from '@/game/data'
import { currentCity, garrisonPicks, restart, state } from '@/game/store'
import TimeControls from './TimeControls.vue'

defineProps<{ desktop?: boolean }>()

const detailsOpen = ref(false)
const cityNumber = computed(() => String(state.cityIndex + 1).padStart(2, '0'))
const canRestart = computed(() => state.phase !== 'cityFallen' && state.phase !== 'campaignOver')

watch(
  () => state.phase,
  () => (detailsOpen.value = false),
)

function confirmRestart() {
  if (!window.confirm('Abandon this campaign and start over?')) return
  detailsOpen.value = false
  restart()
}
</script>

<template>
  <header :class="{ desktop }">
    <h1 v-if="desktop">
      <button
        class="campaign"
        aria-haspopup="dialog"
        :aria-label="`${currentCity().name}, city ${cityNumber} of ${CAMPAIGN_LENGTH}: campaign details, treasury, battle log and restart`"
        title="Campaign details, treasury, battle log and restart"
        @click="detailsOpen = true"
      >
        {{ currentCity().name }}
        <span class="number">City {{ cityNumber }} / {{ CAMPAIGN_LENGTH }}</span>
      </button>
    </h1>
    <h1 v-else>
      {{ currentCity().name }}
      <span class="number">City {{ cityNumber }} / {{ CAMPAIGN_LENGTH }}</span>
    </h1>

    <span class="front" :class="state.enemyFaction">
      {{ FACTION_NAMES[state.enemyFaction] }} &nbsp;/&nbsp; {{ state.attackDirection }}
    </span>

    <div v-if="desktop" class="status">
      <span>{{ state.gold }} gold</span>
      <span v-if="state.phase === 'setup'" class="phase">City setup</span>
      <TimeControls v-else-if="canRestart" compact />
      <span v-else class="phase">Day {{ state.day }} &nbsp; / &nbsp; Fallen</span>
    </div>
    <template v-else>
      <span>{{ state.gold }} gold</span>
      <button v-if="canRestart" class="restart" @click="confirmRestart">Restart</button>
    </template>
  </header>

  <AppModal
    v-if="detailsOpen"
    centered
    :title="`${currentCity().name} · Campaign`"
    @close="detailsOpen = false"
  >
    <div class="details">
      <p v-if="state.phase === 'setup'">
        Place the Keep and pick {{ garrisonPicks() }} garrison units to begin. Click a building you
        placed to take it back. Protect the Keep from the {{ state.attackDirection }}.
        <template v-if="currentCity().prebuilt.length"
          >Prebuilt structures cannot be moved.</template
        >
      </p>
      <p v-if="currentCity().attackBonus">Enemy attack +{{ currentCity().attackBonus }}.</p>
      <slot />
    </div>
    <template v-if="canRestart" #footer>
      <button class="btn secondary" @click="confirmRestart">Restart campaign</button>
    </template>
  </AppModal>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

header {
  position: relative;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  height: ui(41);
  padding: ui(4) ui(4) 0;
  border-bottom: 1px solid $color-border;
  color: $color-accent;
  font-size: ui(12);
  text-transform: uppercase;

  &.desktop::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -1px;
    width: ui(5);
    height: ui(5);
    background: #e6b662;
    transform: translate(-50%, 50%) rotate(45deg);
  }

  > :last-child {
    justify-self: end;
  }
}

h1 {
  margin: 0;
  color: $color-text;
  font: 400 ui(22) / 1 $font-display;
}

header button {
  padding: 0;
  background: none;
  border: none;
  color: inherit;
  font: inherit;
  text-transform: inherit;
  cursor: pointer;

  &:hover {
    color: white;
  }
}

.campaign {
  display: flex;
  align-items: center;
  gap: ui(26);
  min-height: ui(32);

  .number::after {
    content: ' ▾';
  }
}

.number {
  color: $color-accent;
  font:
    500 ui(9) / 1 system-ui,
    sans-serif;
  word-spacing: 0.15em;
}

.status {
  display: flex;
  align-items: center;
  gap: ui(22);
  font-variant-numeric: tabular-nums;
}

.front {
  color: $color-undead;
  font-size: ui(11);
  letter-spacing: 0.28em;

  &.demons {
    color: $color-demons;
  }

  &.orcs {
    color: $color-orcs;
  }
}

.details {
  display: grid;
  gap: $spacing;

  p {
    margin: 0;
    font-size: 14px;
    line-height: 1.5;
  }
}

@media (max-width: $mobile-max) {
  header {
    height: auto;
    gap: $spacing;
    padding: 4px 0 $spacing;
  }

  h1 {
    grid-column: 1 / 3;
    font-size: 20px;
  }

  .front {
    grid-row: 2;
    grid-column: 1 / 3;
    letter-spacing: 0.12em;
  }

  .restart {
    grid-row: 1;
    grid-column: 3;
    font-size: 11px;
  }
}
</style>
