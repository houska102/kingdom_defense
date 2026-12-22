<script setup lang="ts">
defineProps<{ summary: string }>()
</script>

<template>
  <section class="garrison">
    <h2>Garrison</h2>
    <p aria-live="polite">{{ summary }}</p>
    <div class="list">
      <slot />
    </div>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.garrison {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;

  // Reserve the bottom of the desktop frame for battle events.
  @media (min-width: $mobile-max + 1) {
    max-height: 74%;
  }

  h2 {
    margin: 0 0 0.35em 0.22em;
    color: $color-text;
    font: 400 ui(22) / 1.2 $font-display;
  }

  p {
    margin: 0 0 1.2em 0.5em;
    color: $color-accent;
    font:
      ui(10) / 1.2 system-ui,
      sans-serif;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
}

.list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-auto-rows: max-content;
  gap: ui(12);

  // On mobile the entire modal body already scrolls.
  @media (min-width: $mobile-max + 1) {
    overflow-y: auto;
  }
}
</style>
