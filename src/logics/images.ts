// The lighter versions of each image, made by scripts/img-compress.ts when the site starts or builds
import variants from '../images.json'

export interface ImageSource {
  type: string
  srcset: string
}

// Images outside public/ get their address from Vite, while the list knows them by their path
const imported = import.meta.glob<string>(['/photos/**/*.{jpg,png,JPG,PNG}', '/lab/*.{png,jpg,jpeg,gif}', '/src/joguin/carts/**/*.{png,gif}'], { query: '?url&no-inline', import: 'default', eager: true })
const paths = Object.fromEntries(Object.entries(imported).map(([path, url]) => [url.split('?')[0], path]))

/**
 * What to offer in place of an image: `sources` with the best format first, and in `src` the one that opens anywhere.
 * An SVG or an image of another site, unless it is a GIF, has no versions and stays as it is.
 */
export function versionsOf(src = ''): { sources: ImageSource[], src: string } {
  const found = (variants as Record<string, { name: string, formats: string[] }>)[paths[src.split('?')[0]!] ?? src]
  if (!found)
    return { sources: [], src }
  const sources = found.formats.filter(format => format !== 'png').map(format => ({ type: `image/${format}`, srcset: `/img/${found.name}.${format}` }))
  if (!found.formats.includes('png'))
    return { sources, src }
  if (!found.formats.includes('webp')) // The original is the best WebP there is
    sources.push({ type: 'image/webp', srcset: src })
  return { sources, src: `/img/${found.name}.png` }
}
