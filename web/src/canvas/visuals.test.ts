import { describe, expect, it } from 'vitest'
import { renderToString } from 'vue/server-renderer'
import { effectScope, h, nextTick } from 'vue'
import DesktopGame from '@/components/desktop/DesktopGame.vue'
import MobileGame from '@/components/mobile/MobileGame.vue'
import AttackPanel from '@/components/panels/AttackPanel.vue'
import { useBoardInteraction } from '@/composables/useBoardInteraction'
import { generateField } from '@/game/battlefield'
import { ALL_TILE_DEFS, ENEMY_FACTIONS, GRID_SIZES, UNIT_DEFS } from '@/game/data'
import { createUnit } from '@/game/entities'
import { placeTile, restart, state, tileAt } from '@/game/store'
import { art } from './art'
import { battlefield, syncScene } from './cityScene'
import { camera } from './drawSiege'
import { cellCentre, clusterProgress, clusterSize, siegeSpots, cellBox, chargeStart } from './horde'

describe('concept art and battlefield views', () => {
  it('has a texture for every building and faction', () => {
    const buildings = Object.values(ALL_TILE_DEFS).map(({ id }) => art[id])
    expect(buildings.every(Boolean)).toBe(true)
    expect(new Set(buildings).size).toBe(buildings.length)
    for (const id of ENEMY_FACTIONS) {
      expect(art[id]).toBeTruthy()
      expect(art[`${id}Fog`]).toBeTruthy()
    }
    expect(art.orcBrawler).toBeTruthy()
    expect(art.demonFury).toBeTruthy()
  })

  it.each(['orcs', 'demons'] as const)('leaves room for %s in a crowded siege', (faction) => {
    const box = cellBox(1, 4)
    const spots = siegeSpots([box], box, chargeStart(1, 4, 'north'), 0.4, faction).slice(
      0,
      clusterSize(50, faction),
    )
    expect(spots.length).toBeGreaterThan(clusterSize(1, faction))
    for (const [i, a] of spots.entries()) {
      for (const b of spots.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(0.13)
    }
  })

  it('shows passive effects directly on garrison cards during setup and battle', async () => {
    restart()
    const effect = '>+1 damage per shot</span>'
    expect(await renderToString(h(DesktopGame))).toContain(effect)
    state.units = [createUnit(state, UNIT_DEFS.archers)]
    state.phase = 'battle'
    expect(await renderToString(h(DesktopGame))).toContain(effect)
  })

  it.each(GRID_SIZES)('renders the full %i-cell grid in both layouts', async (size) => {
    restart()
    state.gridSize = size
    placeTile(0, 'keep')
    for (const layout of [DesktopGame, MobileGame]) {
      const html = await renderToString(h(layout))
      expect(html.match(/class="cell\b/g)).toHaveLength(size ** 2)
      expect(html).toContain('A1 · Keep')
      expect(html).toContain(`${String.fromCharCode(64 + size)}${size} · Empty`)
      expect(html).toContain('<canvas')
    }
  })

  it('opens new attacks over tile info without reopening a dismissed front', async () => {
    restart()
    placeTile(0, 'wall')
    placeTile(1, 'keep')
    state.phase = 'battle'
    const scope = effectScope()
    try {
      const board = scope.run(() => useBoardInteraction({ onSetupClick: () => false }))!
      board.onCellClick(1)
      expect(board.infoTileId.value).toBe(tileAt(1)!.id)
      state.attacks.push({
        id: 'first',
        tileId: tileAt(0)!.id,
        strength: 5,
        merged: 0,
        status: 'incoming',
        duration: 4,
        elapsed: 0,
        tileDamageDealt: 0,
      })
      await nextTick()
      expect(board.defendAttack.value?.id).toBe('first')
      expect(board.infoTileId.value).toBeNull()
      board.defendAttackId.value = null
      state.attacks = [...state.attacks]
      await nextTick()
      expect(board.defendAttack.value).toBeUndefined()
      state.attacks.push({ ...state.attacks[0], id: 'second', tileId: tileAt(1)!.id })
      await nextTick()
      expect(board.defendAttack.value?.id).toBe('second')
    } finally {
      scope.stop()
    }
  })

  it('tracks a wall siege and a breach on different faces after a save is restored', async () => {
    restart()
    state.attackDirection = 'north'
    for (const cell of [0, 1, 2]) placeTile(cell, 'wall')
    placeTile(3, 'watchtower')
    placeTile(5, 'barracks')
    placeTile(9, 'keep')
    syncScene(state)
    state.phase = 'battle'
    state.tiles[2].health = 0
    for (const tile of state.tiles) tile.field = generateField(tile, 42)
    state.attacks = [1, 5].map((cell) => ({
      id: `attack-${cell}`,
      tileId: tileAt(cell)!.id,
      strength: 9,
      status: 'fighting',
      duration: 4,
      elapsed: 2,
      merged: 0,
      tileDamageDealt: 0,
    }))
    syncScene(state)
    expect(camera(battlefield, 'attack-1').y).toBeLessThan(cellCentre(1, 4).y)
    expect(camera(battlefield, 'attack-5').x).toBeGreaterThan(cellCentre(5, 4).x)
    for (const group of battlefield.clusters)
      expect(clusterProgress(group, battlefield.time.battle)).toBe(1)
    const html = await renderToString(h(DesktopGame))
    expect(html.match(/<canvas/g)).toHaveLength(2)
    expect(html).toContain('Also under attack')
    expect(html).toContain('Reinforce')
    expect(html).toContain('Destroyed')

    const inspect = (cell: number) => renderToString(h(AttackPanel, { inspected: tileAt(cell) }))
    const keep = await inspect(9)
    expect(keep).toContain('Heart of the city')
    expect(keep).not.toContain('Reinforce')
    expect(await inspect(2)).toContain('destroyed')
    const wall = await inspect(1)
    expect(wall).toContain('Sturdy and hard to break through')
    expect(wall).toContain('Reinforce')
  })
})
