import type { EnemyDef, EnemyFaction } from '../types'

export const ENEMY_FACTIONS: EnemyFaction[] = ['undead', 'demons', 'orcs']

export const FACTION_NAMES: Record<EnemyFaction, string> = {
  undead: 'Undead',
  demons: 'Demons',
  orcs: 'Orcs',
}

/** Shown for attacks without an enemy, only found in older saves. */
export const RAIDERS_NAME = 'Raiders'

export const ENEMY_DEFS: EnemyDef[] = [
  {
    id: 'zombies',
    name: 'Zombies',
    faction: 'undead',
    basic: true,
    passive: { kind: 'shambling', ticks: 1 },
    description: 'Shambling: they never stop coming, the fight lasts 1 tick longer.',
  },
  {
    id: 'cultists',
    name: 'Cultists',
    faction: 'demons',
    basic: true,
    passive: { kind: 'darkPrayers', amount: 0.05 },
    description: 'Dark Prayers: events on their attack are 5% more likely to be bad.',
  },
  {
    id: 'orcGrunts',
    name: 'Orc Grunts',
    faction: 'orcs',
    basic: true,
    passive: { kind: 'savage', amount: 1 },
    description: 'Savage: +1 attack while no defender stands against them.',
  },
  {
    id: 'skeletons',
    name: 'Skeletons',
    faction: 'undead',
    passive: { kind: 'ignoreUnitReduction' },
    description: 'Hollow Bones: arrows pass right through, unit attack reduction does nothing.',
  },
  {
    id: 'ghouls',
    name: 'Ghouls',
    faction: 'undead',
    passive: { kind: 'ravenous', factor: 2 },
    description:
      'Ravenous: defenders lose 2 endurance or health for each point of attack they absorb.',
  },
  {
    id: 'wraiths',
    name: 'Wraiths',
    faction: 'undead',
    passive: { kind: 'incorporeal' },
    description: 'Incorporeal: they drift through stone, tile defense is ignored.',
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    faction: 'undead',
    passive: { kind: 'raiseDead', amount: 1 },
    description: 'Raise Dead: +1 attack for each unit that died in this city.',
  },
  {
    id: 'imps',
    name: 'Imps',
    faction: 'demons',
    passive: { kind: 'torment' },
    description: 'Torment: defenders regain no endurance when the fight ends.',
  },
  {
    id: 'hellhounds',
    name: 'Hellhounds',
    faction: 'demons',
    passive: { kind: 'packHunter', amount: 3 },
    description: 'Pack Hunters: +3 attack when the tile is exposed from more than one side.',
  },
  {
    id: 'hellfireFiends',
    name: 'Hellfire Fiends',
    faction: 'demons',
    passive: { kind: 'hellfire', amount: 1 },
    description:
      'Hellfire: if the tile takes damage, adjacent tiles take 1 damage when the fight ends.',
  },
  {
    id: 'pitFiend',
    name: 'Pit Fiend',
    faction: 'demons',
    passive: { kind: 'dread', amount: 1 },
    description: 'Dread: each defender has -1 strength.',
  },
  {
    id: 'goblinLooters',
    name: 'Goblin Looters',
    faction: 'orcs',
    passive: { kind: 'plunder', amount: 1 },
    description: 'Plunder: if the tile takes damage, they steal 1 gold when the fight ends.',
  },
  {
    id: 'goblinSappers',
    name: 'Goblin Sappers',
    faction: 'orcs',
    passive: { kind: 'undermine', amount: 1 },
    description: 'Undermine: if the tile takes damage, it loses 1 defense for good.',
  },
  {
    id: 'trolls',
    name: 'Trolls',
    faction: 'orcs',
    passive: { kind: 'overpower', amount: 1 },
    description: 'Overpower: +1 attack for each defender on the attack.',
  },
  {
    id: 'orcWarchief',
    name: 'Orc Warchief',
    faction: 'orcs',
    passive: { kind: 'warDrums', amount: 1 },
    description: 'War Drums: +1 attack to every other attack in the city while it lasts.',
  },
]
