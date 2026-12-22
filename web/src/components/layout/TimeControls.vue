<script setup lang="ts">
import { computed, ref } from 'vue'
import { incomingAttacks, setSpeed, state, tileById, togglePause } from '@/game/store'
import { DAY_TICKS, SPEEDS } from '@/game/data'

defineProps<{ compact?: boolean }>()

const expanded = ref(false)
const trigger = ref<HTMLButtonElement>()

function closeOnBlur(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) {
    expanded.value = false
  }
}

function closeMenu() {
  if (!expanded.value) return
  expanded.value = false
  trigger.value?.focus()
}

const incomingNames = computed(() =>
  incomingAttacks()
    .map((a) => tileById(a.tileId)?.def.name ?? '?')
    .join(', '),
)
const running = computed(() => state.phase === 'battle' && !state.paused)

const hint = computed(() => {
  if (incomingNames.value) {
    return `New attack on ${incomingNames.value}! Send defenders, then Resume.`
  }
  if (state.phase === 'draft') return 'The day is over, pick a card.'
  if (state.paused) return 'Paused.'
  return `${state.attacks.length} fight${state.attacks.length === 1 ? '' : 's'} in progress.`
})
</script>

<template>
  <div class="clock" :class="{ compact }" @focusout="closeOnBlur" @keydown.esc="closeMenu">
    <div v-if="compact" class="status">
      <button
        ref="trigger"
        :aria-expanded="expanded"
        :aria-label="`Day ${state.day}: day progress and speed controls`"
        title="Day progress and speed controls"
        @click="expanded = !expanded"
      >
        Day {{ state.day }} ▾
      </button>
      /
      <button
        :disabled="state.phase !== 'battle'"
        :title="running ? 'Pause (Space)' : 'Resume (Space)'"
        :aria-label="running ? `Pause, live at ${state.speed}×` : 'Resume, paused'"
        @click="togglePause"
      >
        <template v-if="running">Live &nbsp;{{ state.speed }}×</template>
        <template v-else>Paused</template>
      </button>
    </div>
    <div v-if="!compact || expanded" class="time-controls">
      <div class="day">
        <span class="label">Day {{ state.day }}</span>
        <div class="progress" :title="`Tick ${state.tick} of ${DAY_TICKS}`">
          <div class="fill" :style="{ width: `${(state.tick / DAY_TICKS) * 100}%` }" />
        </div>
        <span class="ticks">{{ state.tick }} / {{ DAY_TICKS }}</span>
      </div>
      <p class="hint" :class="{ alert: !!incomingNames }">{{ hint }}</p>
      <div class="buttons">
        <button class="btn" :disabled="state.phase !== 'battle'" @click="togglePause">
          {{ running ? 'Pause' : 'Resume' }}
        </button>
        <div class="speeds">
          <button
            v-for="speed in SPEEDS"
            :key="speed"
            class="speed"
            :class="{ active: state.speed === speed }"
            :aria-pressed="state.speed === speed"
            @click="setSpeed(speed)"
          >
            {{ speed }}x
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.clock:not(.compact) {
  width: 100%;
}

.compact {
  position: relative;

  .time-controls {
    position: absolute;
    z-index: 5;
    top: 100%;
    right: 0;
    width: 280px;
    padding: 14px;
    border: 1px solid $color-border;
    background: $color-surface;
    box-shadow: 0 8px 24px #0009;
    text-transform: none;
  }
}

.status {
  display: flex;
  gap: ui(12);
  align-items: center;

  button {
    min-height: ui(32);
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    color: inherit;
    text-transform: uppercase;
    cursor: pointer;

    &:enabled:hover {
      color: $color-text;
    }
  }
}

.ticks {
  font-size: 12px;
  color: $color-muted;
}

.time-controls {
  display: flex;
  flex-direction: column;
  gap: $spacing;
  width: 100%;
}

.day {
  display: flex;
  align-items: center;
  gap: $spacing;

  .label {
    font-weight: 700;
    color: $color-accent;
    white-space: nowrap;
  }
}

.progress {
  flex: 1;
  height: 8px;
  background: $color-track;
  overflow: hidden;

  .fill {
    height: 100%;
    background: $color-accent;
    transition: width 0.25s linear;
  }
}

.hint {
  margin: 0;
  font-size: 13px;
  color: $color-muted;

  &.alert {
    color: $color-attack;
    font-weight: 600;
  }
}

.buttons {
  display: flex;
  align-items: center;
  gap: $spacing;

  .btn {
    flex: 1;
  }
}

.speeds {
  display: flex;
  gap: 4px;
}

.speed {
  padding: 4px 10px;
  border: 1px solid $color-border;
  border-radius: $radius;
  background: $color-surface-raised;
  color: $color-muted;
  font: inherit;
  font-size: 13px;
  cursor: pointer;

  &.active {
    border-color: $color-accent;
    color: $color-accent;
  }
}
</style>
