import type { Sharp } from 'sharp'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, extname, join } from 'node:path'
import { promisify } from 'node:util'
import c from 'ansis'
import fg from 'fast-glob'
import sharp from 'sharp'
import Vips from 'wasm-vips'

const maxSize = 1440

export async function compressSharp(image: Sharp, inBuffer: Buffer, inFile: string, outFile: string) {
  const { format, width, height } = await image.metadata()
  if (!format)
    throw new Error(`Could not determine format of ${inFile}`)
  if (!width || !height)
    throw new Error(`Could not determine size of ${inFile}`)
  if (format !== 'jpeg' && format !== 'png' && format !== 'webp')
    throw new Error(`Unsupported format ${format} of ${inFile}`)

  if (width > maxSize || height > maxSize)
    image = image.resize(maxSize)

  image = image[format]({
    quality: format === 'png' ? 100 : 80,
    compressionLevel: 9,
  })

  const outBuffer = await image.withMetadata().toBuffer()
  const size = inBuffer.byteLength
  const outSize = outBuffer.byteLength

  const percent = (outSize - size) / size
  return {
    image,
    outBuffer,
    size,
    outSize,
    percent,
    inFile,
    outFile,
  }
}

export async function compressImages(files: string[]) {
  await Promise.all(files.map(async (file) => {
    const buffer = await fs.readFile(file)
    const image = sharp(buffer)
    const { percent, size, outSize, inFile, outFile, outBuffer } = await compressSharp(image, buffer, file, file)
    if (percent > -0.10) {
      console.log(c.dim`[SKIP] ${bytesToHuman(size)} -> ${bytesToHuman(outSize)} ${(percent * 100).toFixed(1).padStart(5, ' ')}%  ${inFile}`)
    }
    else {
      await fs.writeFile(outFile, outBuffer)
      console.log(`[COMP] ${bytesToHuman(size)} -> ${bytesToHuman(outSize)} ${c.green`${(percent * 100).toFixed(1).padStart(5, ' ')}%`}  ${inFile}`)
    }
  }))
}

function bytesToHuman(size: number) {
  const i = Math.floor(Math.log(size) / Math.log(1024))
  return `${(size / 1024 ** i).toFixed(2)} ${['B', 'kB', 'MB', 'GB', 'TB'][i]}`.padStart(10, ' ')
}

const run = promisify(execFile)

const VARIANTS = 'public/img'
const MANIFEST = 'src/images.json'

/** By the address of the image in the site, or its path for the ones outside public/. `formats` has the best first. */
type Manifest = Record<string, { name: string, formats: string[] }>

/** An animation that comes out heavier is compressed harder, as far as its steps go */
const BUDGET = 400 * 1024

/** Part of every file name: raise it after changing how the images are encoded, and all of them are made again */
const RECIPE = '2'

/**
 * Makes the lighter versions of every image that AppImage offers. Each image is encoded in every format that suits
 * it, and the sizes decide which ones the site offers and in what order.
 * An animation can also come from a video in masters/, which is not published itself.
 * It runs when the site starts or builds, and only new or changed images cost anything.
 */
export async function makeVariants() {
  const files = await fg(['public/**/*.{png,jpg,jpeg,webp,gif}', 'photos/**/*.{jpg,png,JPG,PNG}', 'lab/*.{png,jpg,jpeg,gif}', 'src/joguin/carts/**/*.{png,gif}', 'masters/**/*.mp4'], {
    // Social cards, which must be PNG
    ignore: ['public/og/**', 'public/{og,logo}.png', 'public/avatar.jpg', `${VARIANTS}/**`],
  })
  const known: Manifest = JSON.parse(await fs.readFile(MANIFEST, 'utf-8').catch(() => '{}'))
  const made = new Set(await fs.readdir(VARIANTS).catch(() => []))
  const manifest: Manifest = {}
  const queue = [...files, ...await remoteGifs()].sort()

  await fs.mkdir(VARIANTS, { recursive: true })
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const remote = /^https?:\/\//.test(file)
      const key = remote ? file : file.replace(/^(?:public)?\/?/, '/')
      // A remote is named and cached by its address, so it only costs a download when new or after RECIPE changes
      const source = remote ? Buffer.from(file) : await fs.readFile(file)
      const slug = basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9]+/g, '-')
      const name = `${slug}-${createHash('sha256').update(RECIPE).update(source).digest('hex').slice(0, 8)}`
      const entry = known[key]
      if (entry?.name === name && entry.formats.every(format => made.has(`${name}.${format}`))) {
        manifest[key] = entry
        continue
      }
      try {
        const data = remote ? await download(file) : source
        manifest[key] = { name, formats: await makeVariant(file, data, `${VARIANTS}/${name}`) }
      }
      catch (error) {
        console.warn(c.yellow`[SKIP] ${file}: the site will use the original. ${error instanceof Error ? error.message : error}`)
      }
    }
  }))

  const used = new Set(Object.values(manifest).flatMap(({ name, formats }) => formats.map(format => `${name}.${format}`)))
  await Promise.all([...made].filter(name => !used.has(name)).map(name => fs.rm(`${VARIANTS}/${name}`)))
  const text = `${JSON.stringify(Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a < b ? -1 : 1)), null, 2)}\n`
  if (text !== await fs.readFile(MANIFEST, 'utf-8').catch(() => ''))
    await fs.writeFile(MANIFEST, text)
}

/** GIFs that pages hotlink from another site: fetched so they get versions of their own too */
async function remoteGifs(): Promise<string[]> {
  const urls = new Set<string>()
  for (const file of await fg(['pages/**/*.md', 'src/**/*.{vue,ts}'])) {
    const text = await fs.readFile(file, 'utf-8')
    for (const [url] of text.matchAll(/https?:\/\/[^\s"'<>)]+\.gif\b/gi))
      urls.add(url)
  }
  return [...urls]
}

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) }) // It must not hold the site back
  if (!response.ok)
    throw new Error(`HTTP ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

/** Writes the formats worth having and returns them, the lightest first and the ones that open anywhere last. */
async function makeVariant(file: string, source: Buffer, out: string): Promise<string[]> {
  const video = file.endsWith('.mp4')
  const { pages = 1, format } = video ? {} : await sharp(source, { animated: true }).metadata()
  const moves = video || pages > 1
  const encoded = moves ? await encodeAnimation(source, video) : await encodePicture(source, format === 'png')
  const anywhere: [string, Buffer][] = []
  if (video)
    anywhere.push(['gif', await ffmpeg('gif', source, ['-vf', 'fps=8,scale=480:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=64[p];[b][p]paletteuse=dither=none', '-loop', '0'])])
  else if (format === 'webp') // The other originals open anywhere themselves
    anywhere.push(['png', await sharp(source).png({ palette: true, quality: 90, effort: 10 }).toBuffer()])

  encoded.sort(([, a], [, b]) => a.length - b.length)
  // Safari shows a still frame of an animated JPEG XL, so there it must pay for that by being clearly the lightest
  const best = encoded.filter(([kind, data], i) => !moves || kind !== 'jxl' || (i === 0 && data.length < 0.8 * encoded[1][1].length))
  // WebP is what browsers without the newer formats get; anything heavier than it has no reader left
  const webp = best.findIndex(([kind]) => kind === 'webp')
  const kept = [...best.slice(0, webp + 1).filter(([, data]) => video || data.length < 0.9 * source.length), ...anywhere]

  await Promise.all(kept.map(([kind, data]) => fs.writeFile(`${out}.${kind}`, data)))
  console.log(`[MADE] ${bytesToHuman(source.length)}  ${file}  ${encoded.map(([kind, data]) => `${kind} ${bytesToHuman(data.length).trim()}`).join(', ')}  ${c.green(kept.map(([kind]) => kind).join(' > ') || 'original')}`)
  return kept.map(([kind]) => kind)
}

async function encodePicture(source: Buffer, lossless: boolean): Promise<[string, Buffer][]> {
  const image = sharp(source).rotate().resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true })
  return [
    ['jxl', await jxl(await image.clone().png().toBuffer(), lossless ? 0 : 1.5, 9)],
    ['webp', await image.clone().webp(lossless ? { lossless, effort: 6 } : { quality: 80, effort: 6 }).toBuffer()],
    // Lossless, it does not beat the other two
    ...lossless ? [] : [['avif', await image.clone().avif({ quality: 55, effort: 6 }).toBuffer()] as [string, Buffer]],
  ]
}

async function encodeAnimation(source: Buffer, video: boolean): Promise<[string, Buffer][]> {
  const encoded: [string, Buffer][] = []
  let opaque = true
  if (video) {
    encoded.push(['webp', await withinBudget([['-quality', '80'], ['-quality', '50'], ['-quality', '20', '-vf', 'fps=8,scale=640:-2:flags=lanczos']], step =>
      ffmpeg('webp', source, ['-c:v', 'libwebp_anim', '-compression_level', '6', '-loop', '0', ...step]))])
  }
  else {
    const image = sharp(source, { animated: true })
    const webps = await Promise.all([{ quality: 80 }, { lossless: true, minSize: true }].map(options => image.clone().webp({ ...options, effort: 6 }).toBuffer()))
    encoded.push(['webp', webps.sort((a, b) => a.length - b.length)[0]])
    opaque = (await image.clone().stats()).isOpaque
  }
  if (opaque) { // It would lose the transparency. sharp writes AVIF pictures only, hence ffmpeg
    encoded.push(['avif', await withinBudget(['30', '42', '52'], crf =>
      ffmpeg('avif', source, ['-c:v', 'libaom-av1', '-crf', crf, '-cpu-used', '6', '-row-mt', '1', '-pix_fmt', 'yuv444p', '-fps_mode', 'passthrough', '-loop', '0']))])
  }
  // libvips reads no video, so it gets one as a lossless animation
  try {
    encoded.push(['jxl', video
      ? await jxl(await ffmpeg('webp', source, ['-c:v', 'libwebp_anim', '-lossless', '1', '-compression_level', '0', '-loop', '0']), 4, 7)
      : await jxl(source, 0, 7)])
  }
  catch (error) { // Too many frames for its memory, for example; the other formats still stand
    console.warn(c.yellow`[SKIP] animated JPEG XL: ${error instanceof Error ? error.message : error}`)
  }
  return encoded
}

/** The first step light enough, else the last. */
async function withinBudget<T>(steps: T[], encode: (step: T) => Promise<Buffer>): Promise<Buffer> {
  let data: Buffer
  let i = 0
  do
    data = await encode(steps[i++])
  while (data.length > BUDGET && i < steps.length)
  return data
}

let vips: ReturnType<typeof Vips> | undefined

/** The sharp of npm cannot write JPEG XL, and this libvips can, animations too. Distance 0 is lossless. */
async function jxl(source: Buffer, distance: number, effort: number): Promise<Buffer> {
  const { Image } = await (vips ??= Vips({ dynamicLibraries: ['vips-jxl.wasm'] }))
  const pages = (await sharp(source).metadata()).pages ?? 1
  const image = Image.newFromBuffer(source, pages > 1 ? '[n=-1]' : '')
  try {
    return Buffer.from(image.jxlsaveBuffer({ ...distance ? { distance } : { lossless: true }, effort }))
  }
  finally {
    image.delete()
  }
}

function ffmpeg(kind: string, input: Buffer, options: string[]): Promise<Buffer> {
  return inFolder(async (folder) => {
    await fs.writeFile(`${folder}/in`, input)
    await run('ffmpeg', ['-v', 'error', '-i', `${folder}/in`, ...options, `${folder}/out.${kind}`])
    return fs.readFile(`${folder}/out.${kind}`)
  })
}

async function inFolder<T>(work: (folder: string) => Promise<T>): Promise<T> {
  const folder = await fs.mkdtemp(join(tmpdir(), 'img-'))
  try {
    return await work(folder)
  }
  finally {
    await fs.rm(folder, { recursive: true })
  }
}

if (process.argv[1]?.endsWith('img-compress.ts'))
  await makeVariants()
