<script lang="ts">
interface OpenModal {
  id: symbol
  top: boolean
}

/** Open modals in mount order. Escape only reaches the one on top. */
const openModals: OpenModal[] = []

function topModal(): OpenModal | undefined {
  const top = openModals.filter((m) => m.top)
  return (top.length ? top : openModals).at(-1)
}
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'

const props = withDefaults(
  defineProps<{
    title?: string
    closable?: boolean
    wide?: boolean
    /** Centered instead of top-aligned on desktop. */
    centered?: boolean
    /** Shows above every other modal, e.g. events that interrupt the game. */
    top?: boolean
    tone?: 'good' | 'bad'
  }>(),
  { closable: true },
)
const emit = defineEmits<{ close: [] }>()

const titleId = useId()
const dialog = ref<HTMLElement>()
const self: OpenModal = { id: Symbol('modal'), top: props.top }
let returnFocus: HTMLElement | null = null

function onKeydown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || topModal() !== self) return
  e.stopPropagation()
  if (props.closable) emit('close')
}

onMounted(() => {
  openModals.push(self)
  window.addEventListener('keydown', onKeydown)
  returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  dialog.value?.focus()
})

onBeforeUnmount(() => {
  openModals.splice(openModals.indexOf(self), 1)
  window.removeEventListener('keydown', onKeydown)
  if (returnFocus?.isConnected) returnFocus.focus()
})
</script>

<template>
  <div class="backdrop" :class="{ wide, centered, top }" @click.self="closable && emit('close')">
    <div
      ref="dialog"
      class="modal"
      :class="[{ wide }, tone]"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="title ? titleId : undefined"
      tabindex="-1"
    >
      <header v-if="title || closable">
        <h2 :id="titleId">{{ title }}</h2>
        <button v-if="closable" class="close" aria-label="Close" @click="emit('close')">×</button>
      </header>
      <div class="body">
        <slot />
      </div>
      <footer v-if="$slots.footer">
        <slot name="footer" />
      </footer>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.backdrop {
  position: fixed;
  inset: 0;
  z-index: 9;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: $spacing;
  background: rgba(2, 7, 13, 0.68);

  &.top {
    z-index: 10;
  }

  @media (min-width: $mobile-max + 1) {
    &.wide {
      align-items: flex-start;
      padding-top: 6vh;
    }

    &.centered {
      align-items: center;
    }
  }
}

.modal {
  display: flex;
  flex-direction: column;
  width: min(100%, 520px);
  max-height: 85vh;
  border: 1px solid #957345;
  border-radius: $radius;
  background: $color-surface;
  outline: 1px solid rgba($color-border, 0.65);
  outline-offset: -5px;
  box-shadow: 0 18px 60px #000b;

  &.good {
    border-color: $color-health;
  }

  &.bad {
    border-color: $color-attack;
  }

  /* Desktop only: wider, centered, for two-column content. */
  @media (min-width: $mobile-max + 1) {
    &.wide {
      width: min(100%, 1000px);
    }
  }
}

header {
  display: flex;
  align-items: center;
  gap: $spacing;
  margin: 0 $spacing * 2;
  padding: $spacing * 2 0 $spacing * 1.5;
  border-bottom: 1px solid $color-border;

  h2 {
    margin: 0;
    font: 400 23px/1.2 $font-display;
    color: $color-text;
  }
}

.close {
  margin-left: auto;
  padding: 2px 10px;
  border: 1px solid $color-border;
  border-radius: $radius;
  background: $color-surface-raised;
  color: $color-text;
  font: 20px $font-display;
  cursor: pointer;
}

.body {
  overflow-y: auto;
  padding: $spacing * 1.5 $spacing * 2;
}

footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: $spacing;
  justify-content: flex-end;
  padding: 0 $spacing * 2 $spacing * 1.5;
}
</style>
