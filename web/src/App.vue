<script setup lang="ts">
import DesktopGame from '@/components/desktop/DesktopGame.vue'
import MobileGame from '@/components/mobile/MobileGame.vue'
import DraftModal from '@/components/modals/DraftModal.vue'
import EventModal from '@/components/modals/EventModal.vue'
import NoticeModal from '@/components/modals/NoticeModal.vue'
import { useGameClock } from '@/composables/useGameClock'
import { useMobile } from '@/composables/useMobile'
import { ticksHeld } from '@/game/store'

useGameClock()
const mobile = useMobile()
</script>

<template>
  <MobileGame v-if="mobile" />
  <DesktopGame v-else />
  <template v-if="!ticksHeld()">
    <DraftModal />
    <EventModal />
    <NoticeModal />
  </template>
</template>
