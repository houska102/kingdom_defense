const files = import.meta.glob<string>('../assets/*.webp', {
  eager: true,
  import: 'default',
  query: '?url',
})

export const art = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    path
      .split('/')
      .pop()!
      .replace(/\.webp$/, ''),
    url,
  ]),
)

export const tileArt = (id: string) => art[id] ?? art.house

export function unitArt(id: string): string {
  switch (id) {
    case 'archers':
    case 'crossbowmen':
    case 'longbowmen':
    case 'skirmishers':
      return art.archers
    case 'knights':
    case 'veterans':
    case 'paladins':
    case 'wardens':
    case 'captain':
    case 'warlord':
      return art.knights
    default:
      return art.militia
  }
}

export type Textures = Record<string, CanvasImageSource>

let loading: Promise<Textures> | undefined

export function loadTextures() {
  return (loading ??= Promise.all(
    Object.entries(art).map(async ([key, url]) => {
      const image = new Image()
      image.src = url
      try {
        await image.decode()
        return [key, image] as const
      } catch {
        // A failed individual sprite request must not blank both canvases.
        console.warn(`Unable to load city texture: ${key}`)
        const fallback = document.createElement('canvas')
        fallback.width = fallback.height = 1
        return [key, fallback] as const
      }
    }),
  ).then(Object.fromEntries))
}
