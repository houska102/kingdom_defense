<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from 'vue'
import { art, loadTextures, unitArt, type Textures } from '@/canvas/art'
import { drawBattleMap } from '@/canvas/drawBattleMap'
import { aura } from '@/canvas/drawTiles'
import {
  canDeploy,
  canShoot,
  col,
  row,
  HEIGHT,
  PARAPET,
  protectedByWall,
  WIDTH,
} from '@/game/battlefield'
import { RAIDERS_NAME } from '@/game/data'
import { maxEndurance } from '@/game/entities'
import { state, unitById, unitsOnAttack } from '@/game/store'
import type { Attack, Raider, Tile } from '@/game/types'

const props = defineProps<{ tile: Tile; attack?: Attack; selected?: string; placed?: string }>()
const emit = defineEmits<{ place: [cell: number]; select: [unitId: string] }>()

const canvas = ref<HTMLCanvasElement>()
const visible = ref(false)
const hovered = ref<number>()
const focused = ref<number>()
const width = ref(0)
const textures = shallowRef<Textures>()
let intersection: IntersectionObserver
let resize: ResizeObserver
let inView = false

function syncVisibility() {
  visible.value = inView && !document.hidden
  if (!visible.value) {
    hovered.value = undefined
    focused.value = undefined
  }
}

onMounted(() => {
  const el = canvas.value!
  intersection = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    syncVisibility()
  })
  resize = new ResizeObserver(([entry]) => {
    width.value = Math.round(entry.contentRect.width * Math.min(devicePixelRatio, 2))
  })
  intersection.observe(el)
  resize.observe(el)
  document.addEventListener('visibilitychange', syncVisibility)
})

onBeforeUnmount(() => {
  intersection.disconnect()
  resize.disconnect()
  document.removeEventListener('visibilitychange', syncVisibility)
})

const faction = computed(() => props.attack?.enemy?.faction ?? state.enemyFaction)
watchEffect(() => {
  const el = canvas.value
  if (!visible.value || !el || !width.value) return
  if (!textures.value) {
    loadTextures().then((images) => (textures.value = images))
    return
  }
  el.width = width.value
  el.height = Math.round((width.value * HEIGHT) / WIDTH)
  drawBattleMap(el, textures.value, props.tile, props.attack ? faction.value : undefined)
})

const raid = computed(() => props.attack?.raid)
const defenders = computed(() => {
  if (!props.attack) return []
  return unitsOnAttack(props.attack.id).flatMap((unit) => {
    const post = raid.value?.defenders[unit.id]
    if (!post) return []
    const endurance = maxEndurance(unit, state.fallenUnits)
    return [{ unit, post, endurance }]
  })
})

// A replacement carrier can be on the way to a dropped ladder.
const ladders = computed(
  () =>
    raid.value?.ladders.map((ladder) => ({
      ...ladder,
      dropped:
        !ladder.raised &&
        !raid.value?.enemies.some((e) => e.id === ladder.carrier && e.cell === ladder.cell),
    })) ?? [],
)

// Street reserves wait off-map. Ladder stacks, in contrast, are already in play.
const queued = computed(() => {
  const counts = new Map<number, number>()
  for (const enemy of raid.value?.enemies ?? []) {
    if (enemy.queued) counts.set(enemy.cell, (counts.get(enemy.cell) ?? 0) + 1)
  }
  return counts
})

const alternate = { orcs: 'orcBrawler', demons: 'demonFury', undead: 'specter' }
const enemies = computed(() => {
  const groups = new Map<number, Raider[]>()
  for (const enemy of raid.value?.enemies ?? []) {
    if (enemy.queued) continue
    const group = groups.get(enemy.cell)
    if (group) group.push(enemy)
    else groups.set(enemy.cell, [enemy])
  }
  return Array.from(groups, ([cell, group]) => {
    const { id } = group[0]
    return {
      id,
      cell,
      group,
      soldiers: group.reduce((total, e) => total + e.soldiers, 0),
      hp: group.reduce((total, e) => total + e.hp, 0),
      image: art[id % 2 ? alternate[faction.value] : faction.value],
      climbing: ladders.value.some((l) => group.some((e) => l.climber === e.id)),
      carrying: ladders.value.some((l) => !l.dropped && group.some((e) => l.carrier === e.id)),
      contested: defenders.value.some((d) => d.post.cell === cell),
    }
  })
})

// Only animate a volley when its tick actually occurred in this viewport.
const firing = ref(false)
watch(
  () => (visible.value ? [props.attack?.id, raid.value?.step] : undefined),
  (next, prev) => {
    firing.value = !!next && !!prev && next[0] === prev[0] && next[1] !== prev[1]
  },
)

function position(cell: number) {
  return { transform: `translate(${col(cell) * 100}%, ${row(cell) * 100}%)` }
}

function formation(count: number) {
  const columns = Math.ceil(Math.sqrt(count))
  return { '--columns': columns, '--rows': Math.ceil(count / columns) }
}

function arrow(from: number, to: number) {
  const dx = col(to) - col(from)
  const dy = row(to) - row(from)
  return {
    ...position(from),
    '--dx': `${dx * 100}%`,
    '--dy': `${dy * 100}%`,
    '--angle': `${Math.atan2(dy, dx)}rad`,
  }
}

// Keep the last deployment visible for touch users without leaving move mode active.
const lanes = computed(() => {
  const field = props.tile.field
  const id = props.selected ?? props.placed
  if (!visible.value || !field?.entries || !id || !props.attack) return
  const def = unitById(id)?.def
  if (!def?.ammo) return
  const candidate = props.selected ? (hovered.value ?? focused.value) : undefined
  const from =
    candidate !== undefined && canDeploy(props.tile, props.attack, candidate)
      ? candidate
      : raid.value?.defenders[id]?.cell
  if (from === undefined) return

  const clear = new Set<number>()
  for (let cell = 0; cell < WIDTH * HEIGHT; cell++) {
    if (cell !== from && !field.blocked.includes(cell) && canShoot(field, from, cell, def))
      clear.add(cell)
  }
  return { from, clear }
})

function cellLabel(cell: number, label: string) {
  if (lanes.value?.from === cell) return `${label} · Firing position`
  return lanes.value?.clear.has(cell) ? `${label} · Clear shot` : label
}

const rows = computed(() => {
  const { tile, attack, selected } = props
  const field = tile.field!
  return Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      const cell = y * WIDTH + x
      const label = [`${String.fromCharCode(65 + x)}${y + 1}`]
      const entry = field.entries?.includes(cell) ?? field.entry === cell
      const waiting = entry && field.entries ? queued.value.get(cell) : undefined
      if (entry) {
        if (!field.entries) label.push('Enemy approach')
        else label.push(field.entries[0] === cell ? 'Main enemy entrance' : 'Flank entrance')
        if (waiting) label.push(`${waiting} enemy ${waiting === 1 ? 'squad' : 'squads'} queued`)
      }
      if (protectedByWall(field, cell))
        label.push(y === PARAPET ? 'Parapet · 50% cover' : 'Behind ramparts · 50% cover')
      if (field.entries) {
        if (field.objective === cell) label.push(`Objective: ${tile.def.name}`)
        else if (field.blocked.includes(cell)) label.push('Building · Blocks movement and shots')
        else label.push(field.road.includes(cell) ? 'Street' : 'Courtyard')
      } else {
        if (!field.wall && field.objective === cell) label.push(tile.def.name)
        if (field.blocked.includes(cell)) label.push('Rubble')
        if (field.road.includes(cell)) label.push('Road')
      }
      for (const ladder of ladders.value) {
        if (ladder.top === cell) label.push(ladder.raised ? 'Raised ladder' : 'Planned ladder')
        if (ladder.cell === cell && ladder.dropped) label.push('Dropped ladder')
      }
      for (const enemy of enemies.value) {
        if (enemy.cell !== cell) continue
        label.push(
          `${attack?.enemy?.name ?? RAIDERS_NAME}: ${enemy.soldiers} soldiers · ${enemy.group.map((e) => e.hp).join(', ')} HP`,
        )
        if (enemy.carrying) label.push('Carrying ladder')
        if (enemy.climbing) label.push('Climbing')
      }
      const defender = defenders.value.find((d) => d.post.cell === cell)
      const selectable = defender && attack?.status === 'incoming' ? defender.unit.id : undefined
      if (defender) {
        const { unit, post, endurance } = defender
        label.push(
          `${unit.def.name}: ${post.soldiers} soldiers · ${unit.health}/${unit.def.health} HP, ${unit.endurance}/${endurance} END`,
        )
        if (post.ammo !== undefined) label.push(`${post.ammo} ammo`)
        if (post.retreating) label.push('Falling back')
        if (selectable) label.push('Select defender')
      }
      const valid = !!selected && !!attack && canDeploy(tile, attack, cell)
      if (valid) label.push('Deploy here')
      return { cell, entry, waiting, valid, selectable, label: label.join(' · ') }
    }),
  )
})

const cursor = ref<number>()
const tabStop = computed(
  () => cursor.value ?? rows.value.flat().find((c) => c.valid || c.selectable)?.cell ?? 0,
)

function focusCell(cell: number) {
  cursor.value = cell
  focused.value = cell
  hovered.value = undefined
}

function navigate(event: KeyboardEvent, cell: number) {
  const x = col(cell)
  const targets: Record<string, number> = {
    ArrowLeft: x ? cell - 1 : cell,
    ArrowRight: x < WIDTH - 1 ? cell + 1 : cell,
    ArrowUp: cell - WIDTH,
    ArrowDown: cell + WIDTH,
    Home: event.ctrlKey ? 0 : cell - x,
    End: event.ctrlKey ? WIDTH * HEIGHT - 1 : cell - x + WIDTH - 1,
  }
  const next = targets[event.key]
  if (next === undefined) return
  event.preventDefault()
  const grid = (event.currentTarget as HTMLElement).closest('[role=grid]')
  grid?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)?.focus()
}
</script>

<template>
  <div class="viewport">
    <div class="map">
      <canvas ref="canvas" aria-hidden="true" />
      <template v-if="visible && tile.field">
        <div
          aria-hidden="true"
          :key="attack?.id"
          class="pieces"
          :style="{ '--aura': aura[faction] }"
        >
          <template v-for="ladder in ladders" :key="ladder.top">
            <div class="piece" :style="position(ladder.top)">
              <i class="ladder" :class="ladder.raised ? 'raised' : 'planned'" />
            </div>
            <div v-if="ladder.dropped" class="piece" :style="position(ladder.cell)">
              <i class="ladder dropped" />
            </div>
          </template>
          <div
            v-for="enemy in enemies"
            :key="enemy.id"
            class="piece enemy"
            :class="{ contested: enemy.contested }"
            :style="position(enemy.cell)"
          >
            <!-- At a shared ladder cell show the leading squad and a queue count. -->
            <span
              class="formation"
              :class="{ climbing: enemy.climbing }"
              :style="formation(enemy.group[0].soldiers)"
            >
              <img v-for="n in enemy.group[0].soldiers" :key="n" :src="enemy.image" alt="" />
            </span>
            <i v-if="enemy.carrying" class="ladder carried" />
            <b v-if="enemy.group.length > 1" class="count">×{{ enemy.group.length }}</b>
            <b>{{ enemy.hp }}</b>
          </div>
          <div
            v-for="{ unit, post, endurance } in defenders"
            :key="unit.id"
            class="piece defender"
            :class="{ selected: unit.id === selected }"
            :style="position(post.cell)"
          >
            <span class="formation" :style="formation(post.soldiers)">
              <img v-for="n in post.soldiers" :key="n" :src="unitArt(unit.def.id)" alt="" />
            </span>
            <b v-if="post.ammo !== undefined" class="ammo">{{ post.ammo }}</b>
            <b v-if="post.retreating" class="retreat">↓</b>
            <span class="bars">
              <i :style="{ width: `${(100 * unit.health) / unit.def.health}%` }" />
              <i :style="{ width: `${(100 * unit.endurance) / Math.max(1, endurance)}%` }" />
            </span>
          </div>
          <template v-if="firing">
            <svg
              v-for="({ from, to, soldiers }, i) in raid?.shots"
              :key="`${raid?.step}-${i}`"
              class="piece shot"
              :style="arrow(from, to)"
              viewBox="0 0 100 100"
            >
              <g>
                <path
                  v-for="n in soldiers"
                  :key="n"
                  :transform="`translate(${(n % 3) * 16} ${50 + (n - (soldiers + 1) / 2) * 10}) scale(.55)`"
                  d="M5 -10 22 -4H68L60 -15 99 0 60 15 68 4H22L5 10 11 0Z"
                />
              </g>
            </svg>
          </template>
        </div>
        <div
          class="grid"
          role="grid"
          :aria-label="`${tile.def.name} battlefield. Enemies approach from the top. Use arrow keys to move.`"
        >
          <div v-for="(line, y) in rows" :key="y" role="row">
            <button
              v-for="{ cell, valid, selectable, entry, waiting, label } in line"
              :key="cell"
              role="gridcell"
              type="button"
              :data-cell="cell"
              :class="{ valid, entry, lane: lanes?.clear.has(cell), origin: lanes?.from === cell }"
              :tabindex="cell === tabStop ? 0 : -1"
              :title="cellLabel(cell, label)"
              :aria-label="cellLabel(cell, label)"
              :aria-disabled="!valid && !selectable"
              :aria-selected="!!selectable && selectable === selected"
              @pointerenter="hovered = $event.pointerType !== 'touch' && valid ? cell : undefined"
              @pointerleave="hovered = undefined"
              @focus="focusCell(cell)"
              @blur="focused = undefined"
              @keydown="navigate($event, cell)"
              @click="selectable ? emit('select', selectable) : valid && emit('place', cell)"
            >
              <span v-if="waiting" class="queue" aria-hidden="true">+{{ waiting }}</span>
            </button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.viewport {
  min-width: 0;
  overflow-x: auto;
  border: 1px solid #957345;
  background: $color-bg;
}
.map {
  position: relative;
  min-width: 288px;
  aspect-ratio: 12 / 9;
  container-type: inline-size;
  overflow: hidden;
  isolation: isolate;
  user-select: none;
}
canvas,
.pieces,
.grid {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.grid,
[role='row'] {
  display: grid;
  grid-template-rows: repeat(9, 1fr);
  pointer-events: auto;
}
[role='row'] {
  grid-template: 1fr / repeat(12, 1fr);
}
button {
  position: relative;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: inset 1px 1px #ffe1a116;
  touch-action: manipulation;
  &[aria-disabled='false'] {
    cursor: pointer;
    &:hover,
    &:active {
      background: #ffd47b55;
      box-shadow: inset 0 0 0 2px #ffdc8a;
    }
  }
  &:focus-visible {
    outline: 2px solid #fff6ce;
    outline-offset: -2px;
  }
  &.valid {
    background: #efb74e24;
    box-shadow:
      inset 0 0 0 1px #efb74e91,
      inset 0 0 1.5cqw #c3872344;
    &::after {
      content: '';
      position: absolute;
      inset: 45%;
      rotate: 45deg;
      background: #ffdf93;
      box-shadow: 0 0 3px black;
    }
  }
  &.entry::before {
    content: '';
    position: absolute;
    inset: 0 18% 76%;
    background: $color-attack;
    clip-path: polygon(0 0, 50% 40%, 100% 0, 50% 100%);
  }
  &.lane {
    background: #39cdec55;
    box-shadow: inset 0 0 0 1px #8deaff99;
    &.valid {
      box-shadow: inset 0 0 0 1px #ffda89;
    }
  }
  &.origin {
    box-shadow:
      inset 0 0 0 2px #95ecff,
      inset 0 0 1.5cqw #148aa7;
  }
}
.queue {
  position: absolute;
  top: 0;
  right: 0;
  padding: 0 0.16em;
  background: #331d11;
  color: #ffbb8c;
  font: 700 clamp(9px, 2cqw, 14px)/1.1 system-ui;
}
.piece {
  position: absolute;
  top: 0;
  left: 0;
  width: calc(100% / 12);
  height: calc(100% / 9);
  transition: transform 215ms ease-out;
  font: 700 clamp(9px, 2cqw, 14px)/1.1 system-ui;
  b {
    position: absolute;
    right: 0;
    bottom: 0;
    min-width: 1.1em;
    padding: 0 0.14em;
    color: #fff1da;
    background: #852912;
    text-align: center;
    box-shadow: 0 1px 2px #000a;
  }
}
.formation {
  position: absolute;
  inset: 2%;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  img {
    width: calc(100% / var(--columns));
    height: calc(100% / var(--rows));
    object-fit: contain;
  }
}
.enemy {
  background: radial-gradient(closest-side, var(--aura), transparent);
  .count {
    inset: 0 0 auto auto;
    background: #331d11;
  }
  &.contested {
    z-index: 1;
    .formation {
      inset: 0 auto auto 0;
      width: 56%;
      height: 56%;
    }
    b {
      inset: 38% auto auto 0;
    }
    .count {
      top: 0;
    }
  }
  .formation {
    filter: drop-shadow(0 2px 1px #000);
    transition: translate 200ms;
    &.climbing {
      translate: 0 36%;
    }
  }
}
.defender {
  .formation {
    inset: 1% 3% 12%;
  }
  img {
    max-height: calc(100% / var(--columns));
    border-radius: 50%;
    border: 1px solid #f4d594;
    box-shadow: 0 1px 2px black;
    object-fit: cover;
    object-position: center top;
    background: $color-bg;
  }
  &.selected .formation {
    box-shadow:
      0 0 0 2px $color-accent,
      0 0 2cqw #ffcb58;
  }
  .ammo {
    inset: 0 0 auto auto;
    background: #142637;
    color: #ffdc8a;
  }
  .retreat {
    inset: 0 auto auto 0;
    background: $color-accent;
    color: $color-bg;
  }
}
.bars {
  position: absolute;
  inset: auto 8% 3%;
  display: grid;
  gap: 1px;
  background: $color-bg;
  box-shadow: 0 0 0 1px $color-bg;
  i {
    height: clamp(2px, 0.6cqw, 4px);
    background: $color-danger;
    &:last-child {
      background: $color-endurance;
    }
  }
}
.ladder {
  position: absolute;
  inset: 8% 30%;
  border-inline: max(2px, 0.5cqw) solid currentColor;
  background: repeating-linear-gradient(currentColor 0 0.4cqw, transparent 0.4cqw 1.5cqw);
  color: #efb74e;
  filter: drop-shadow(1px 1px 1px black);
  &.raised {
    inset: -72% 26% 38%;
  }
  &.planned {
    inset: -65% 28% 83%;
    color: #ffa378;
    outline: 1px dashed currentColor;
    outline-offset: 0.6cqw;
  }
  &.dropped {
    rotate: 52deg;
  }
  &.carried {
    inset: 2% 58% 9% 8%;
    rotate: 25deg;
  }
}
.shot {
  fill: #fff8c9;
  filter: drop-shadow(0 0 2px #ff9b12);
  animation: flight 235ms ease-out both;
  g {
    transform-origin: center;
    rotate: var(--angle);
  }
}
@keyframes flight {
  0% {
    translate: 0 0;
  }
  85%,
  100% {
    translate: var(--dx) var(--dy);
  }
  85% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .piece,
  .enemy .formation {
    transition: none;
  }
  .shot {
    display: none;
  }
}
</style>
