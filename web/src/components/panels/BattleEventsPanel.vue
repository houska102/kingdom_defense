<script setup lang="ts">
import { describeBattleEffect } from '@/game/battleEvents'
import { state } from '@/game/store'
</script>

<template>
  <section v-if="state.battleEvents.length" class="events">
    <h2>Battle events</h2>
    <details v-for="event in state.battleEvents" :key="event.id">
      <summary
        :class="{ good: event.good }"
        :title="describeBattleEffect(event.effect)"
        @keydown.space.stop
      >
        {{ event.title }}
      </summary>
      <p>{{ describeBattleEffect(event.effect) }}</p>
    </details>
  </section>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.events {
  margin: ui(20) ui(5) 0;
  padding-top: ui(13);
  border-top: 1px solid $color-border;
  font-size: ui(11.5);
  line-height: 1.25;

  @media (min-width: $mobile-max + 1) {
    &:has(details:nth-of-type(3)) summary {
      padding-block: ui(5);
    }
  }
}

h2 {
  margin: 0 0 ui(7);
  font: 400 ui(17) / 1.2 $font-display;
}

summary {
  padding-block: ui(7);
  color: $color-attack;
  list-style: none;
  cursor: pointer;

  &::-webkit-details-marker {
    display: none;
  }

  &.good {
    color: $color-health;
  }

  &:hover,
  details[open] & {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
}

p {
  margin: 0 0 ui(6);
  color: $color-muted;
}

@media (max-width: $mobile-max) {
  .events {
    margin: 0;
    padding: 0;
    border: none;
    font-size: 14px;
  }

  summary {
    list-style: revert;
    padding-block: 12px;
  }
}
</style>
