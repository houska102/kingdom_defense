import type { CityConfig } from '../types'

/** One entry per city in campaign order. Prebuilt tiles are leftovers from earlier fighting. */
export const CITY_CONFIGS: CityConfig[] = [
  // 4x4
  { name: 'Ashford', attackBonus: 0, prebuilt: [] },
  { name: 'Brightwater', attackBonus: 0.5, prebuilt: [] },
  { name: 'Coldharbour', attackBonus: 1, prebuilt: [{ defId: 'house', x: 1, y: 1, health: 2 }] },
  {
    name: 'Dunmere',
    attackBonus: 1.5,
    prebuilt: [
      { defId: 'wall', x: 0, y: 0 },
      { defId: 'house', x: 3, y: 3, health: 2 },
    ],
  },
  // 5x5
  {
    name: 'Eastmarch',
    attackBonus: 2,
    prebuilt: [
      { defId: 'wall', x: 0, y: 0 },
      { defId: 'wall', x: 4, y: 0 },
      { defId: 'house', x: 2, y: 2, health: 3 },
    ],
  },
  {
    name: 'Fallowmoor',
    attackBonus: 2.5,
    prebuilt: [
      { defId: 'wall', x: 0, y: 0, health: 4 },
      { defId: 'house', x: 2, y: 1 },
      { defId: 'house', x: 1, y: 3, health: 2 },
    ],
  },
  {
    name: 'Greyhaven',
    attackBonus: 3,
    prebuilt: [
      { defId: 'house', x: 1, y: 1, health: 1 },
      { defId: 'house', x: 3, y: 1, health: 2 },
      { defId: 'house', x: 1, y: 3 },
      { defId: 'wall', x: 4, y: 4, health: 3 },
    ],
  },
  // 6x6
  {
    name: 'Highcrag',
    attackBonus: 3.5,
    prebuilt: [
      { defId: 'wall', x: 2, y: 0, health: 4 },
      { defId: 'wall', x: 3, y: 0, health: 4 },
      { defId: 'house', x: 1, y: 5, health: 2 },
      { defId: 'house', x: 4, y: 5, health: 2 },
    ],
  },
  {
    name: 'Ironvale',
    attackBonus: 4,
    prebuilt: [
      { defId: 'house', x: 0, y: 0, health: 2 },
      { defId: 'house', x: 5, y: 0, health: 2 },
      { defId: 'house', x: 0, y: 5, health: 2 },
      { defId: 'house', x: 5, y: 5, health: 2 },
      { defId: 'watchtower', x: 2, y: 2, health: 2 },
    ],
  },
  {
    name: 'Kingsreach',
    attackBonus: 4.5,
    prebuilt: [
      { defId: 'wall', x: 2, y: 2, health: 3 },
      { defId: 'wall', x: 3, y: 3, health: 3 },
      { defId: 'house', x: 0, y: 0, health: 1 },
      { defId: 'house', x: 5, y: 0, health: 2 },
      { defId: 'house', x: 5, y: 5, health: 1 },
    ],
  },
]
