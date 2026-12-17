import { basename, dirname, resolve } from 'node:path'
import { footnote } from '@mdit/plugin-footnote'
import { imgLazyload } from '@mdit/plugin-img-lazyload'
import { createMathjaxInstance, mathjax } from '@mdit/plugin-mathjax'
import { snippet } from '@mdit/plugin-snippet'
import { transformerColorizedBrackets } from '@shikijs/colorized-brackets'

import MarkdownItShiki from '@shikijs/markdown-it'
import { transformerNotationDiff, transformerNotationHighlight, transformerNotationWordHighlight } from '@shikijs/transformers'
import { rendererRich, transformerTwoslash } from '@shikijs/twoslash'
import Vue from '@vitejs/plugin-vue'
import fs from 'fs-extra'
import matter from 'gray-matter'
import anchor from 'markdown-it-anchor'
import GitHubAlerts from 'markdown-it-github-alerts'
import LinkAttributes from 'markdown-it-link-attributes'
import MarkdownItMagicLink from 'markdown-it-magic-link'
// @ts-expect-error missing types
import TOC from 'markdown-it-table-of-contents'
import { addCopyButton } from 'shiki-transformer-copy-button'

import UnoCSS from 'unocss/vite'
import AutoImport from 'unplugin-auto-import/vite'
import IconsResolver from 'unplugin-icons/resolver'

import Icons from 'unplugin-icons/vite'

import Components from 'unplugin-vue-components/vite'

import Markdown from 'unplugin-vue-markdown/vite'
import { defineConfig } from 'vite'

import Inspect from 'vite-plugin-inspect'
import Exclude from 'vite-plugin-optimize-exclude'
import SVG from 'vite-svg-loader'
import { VueRouterAutoImports } from 'vue-router/unplugin'
import VueRouter from 'vue-router/vite'
import { makeVariants } from './scripts/img-compress.ts'
import { joguinPlayer } from './scripts/joguin-player.ts'
import { markdownTags } from './scripts/markdown-tags.ts'
import { slugify } from './scripts/slugify.ts'
import { site } from './src/site.ts'

const promises: Promise<any>[] = []
const isProduction = process.env.NODE_ENV === 'production'

export default defineConfig({
  resolve: {
    alias: [
      { find: '~/', replacement: `${resolve(import.meta.dirname, 'src')}/` },
    ],
  },

  optimizeDeps: {
    include: [
      'vue',
      'vue-router',
      '@vueuse/core',
      'mermaid',
    ],
    // clang fetches its own wasm at run time; pre-bundling it breaks those lookups
    exclude: ['@yowasp/clang'],
  },
  worker: { format: 'es' },
  plugins: [
    // A new image gets its lighter formats here, before anything reads src/images.json
    { name: 'image-variants', buildStart: makeVariants },

    joguinPlayer(),

    UnoCSS(),

    VueRouter({
      extensions: ['.vue', '.md'],
      routesFolder: 'pages',
      caseSensitive: false, // keep current matching; vue-router plans to flip this default
      // logs: true,
      extendRoute(route) {
        // index.pt.md is the translation of its folder: /projects/pt, and /pt for the home page
        if (/\/index\/[a-z]{2}$/.test(route.fullPath))
          route.path = route.fullPath.replace(/\/index(?=\/[a-z]{2}$)/, '')

        const path = route.components.get('default')
        if (!path)
          return

        if (path.endsWith('.md')) {
          const { data } = matter(fs.readFileSync(path, 'utf-8'))
          // A translation remembers the page it translates, and `slug` gives it an address in its own language
          if (/\.[a-z]{2}\.md$/.test(path)) {
            const page = route.fullPath.replace(/\/[a-z]{2}$/, '') || '/'
            route.addToMeta({ original: page })
            if (data.slug)
              route.path = `${dirname(page)}/${data.slug}`
          }
          // A translated project says only what changes with the language: the rest, media included, comes from the original
          const original = path.replace(/\.[a-z]{2}\.md$/, '.md')
          if (original !== path && path.includes('/pages/projects/')) {
            const { data: base } = matter(fs.readFileSync(original, 'utf-8'))
            const media = base.media?.map((item: object, i: number) => ({ ...item, ...data.media?.[i] }))
            route.addToMeta({ frontmatter: { ...base, ...data, ...media && { media } } })
            return
          }
          route.addToMeta({
            frontmatter: data,
          })
        }
      },
    }),

    Vue({
      include: [/\.vue$/, /\.md$/],
      template: {
        compilerOptions: {
          isCustomElement: tag => tag.startsWith('mjx-'),
        },
      },
    }),

    Markdown({
      wrapperComponent: (id) => {
        if (id.includes('/lab/'))
          return 'WrapperLab'
        if (id.includes('/pages/projects/') && !/index(?:\.\w+)?\.md$/.test(id))
          return 'WrapperProject'
        return 'WrapperPost'
      },
      // Lab notes sit inside the lab dialog, which does its own layout.
      wrapperClasses: (id, code) => id.includes('/lab/')
        ? 'prose'
        : code.includes('@layout-full-width')
          ? ''
          : 'prose col slide-enter-content',
      headEnabled: true,
      transforms: {
        // Images offer their lighter formats; a <picture> written by hand already does
        after: html => html.replace(/<picture[\s\S]*?<\/picture>|<img(\s(?:"[^"]*"|[^">])*)>/g, (tag, attributes) => attributes ? `<AppImage${attributes.replace(/\/$/, '')} />` : tag),
      },
      // lab/data.ts reads title/category/link from these named exports
      exportFrontmatter: true,
      exposeFrontmatter: false,
      exposeExcerpt: false,
      markdownItOptions: {
        quotes: '""\'\'',
      },
      async markdownItSetup(md) {
        const use = md.use.bind(md) as unknown as (...plugins: unknown[]) => unknown

        use(await MarkdownItShiki({
          themes: {
            dark: 'vitesse-dark',
            light: 'vitesse-light',
          },
          defaultColor: false,
          cssVariablePrefix: '--s-',
          transformers: [
            transformerTwoslash({
              explicitTrigger: true,
              renderer: rendererRich(),
            }),
            transformerNotationDiff(),
            transformerNotationHighlight(),
            transformerNotationWordHighlight(),
            transformerColorizedBrackets(),
            addCopyButton({ toggle: 2000 }),
          ],
        }))

        use(anchor, {
          slugify,
          permalink: anchor.permalink.linkInsideHeader({
            symbol: '#',
            renderAttrs: () => ({ 'aria-hidden': 'true' }),
          }),
        })

        use(LinkAttributes, {
          matcher: (link: string): boolean => /^(?:https?:\/\/|\/\/|mailto:)/i.test(link),
          attrs: {
            target: '_blank',
            rel: 'noopener',
          },
        })

        use(TOC, {
          includeLevel: [1, 2, 3, 4],
          slugify,
          containerHeaderHtml: '<div class="table-of-contents-anchor"><div class="i-ri-menu-2-fill" /></div>',
        })

        use(MarkdownItMagicLink, {
          linksMap: {
            SOHNE: { link: 'https://sohne.github.io', imageUrl: '/sohne-logo.svg' },
            Dura2D: { link: 'https://github.com/SOHNE/Dura2D', imageUrl: 'https://github.com/SOHNE/Dura2D/raw/main/docs/assets/logo.svg' },
            LeveGL: { link: 'https://github.com/SOHNE/LeveGL', imageUrl: 'https://github.com/SOHNE/LeveGL/raw/main/.github/assets/logo.svg' },
            CameBoy: { link: 'https://github.com/SOHNE/CameBoy', imageUrl: 'https://github.com/SOHNE/CameBoy/raw/main/.github/assets/logo.svg' },
            Actis: { link: 'https://github.com/SOHNE/Actis', imageUrl: 'https://github.com/SOHNE/Actis/raw/main/playground/public/favicon.svg' },
          },
          imageOverrides: [
          ],
        })

        use(GitHubAlerts)

        use(markdownTags)

        const mathjaxInstance = await createMathjaxInstance({
          output: 'svg',
          delimiters: 'dollars', // supports both $...$ and \(...\) syntax
          a11y: false, // accessibility support
        })
        // 0.26.2 passes enableAssistiveMml even with a11y off, which @mathjax/src 4 rejects as unknown
        if (mathjaxInstance)
          delete (mathjaxInstance.documentOptions as Partial<typeof mathjaxInstance.documentOptions>).enableAssistiveMml
        await mathjaxInstance?.outputStyle()
        if (mathjaxInstance)
          use(mathjax, mathjaxInstance)

        use(snippet, {
          currentPath: (env: { filePath: string }) => env.filePath,
          resolvePath: (path: string, cwd: string) => {
            if (path.startsWith('@src')) {
              return path.replace('@src', './')
            }

            return resolve(cwd, path)
          },
        })

        use(imgLazyload)

        use(footnote)

        {
          const prevFence = md.renderer.rules.fence
          md.renderer.rules.fence = (tokens, idx, options, env, self) => {
            const info = tokens[idx].info.trim().split(/\s+/)[0]
            if (info === 'mermaid') {
              return `<pre class="mermaid">${md.utils.escapeHtml(tokens[idx].content)}</pre>\n`
            }
            return prevFence
              ? prevFence(tokens, idx, options, env, self)
              : self.renderToken(tokens, idx, options)
          }
        }
      },

      frontmatterPreprocess(frontmatter, options, id, defaults) {
        (() => {
          if (!id.endsWith('.md') || id.includes('/lab/'))
            return
          const route = basename(id, '.md')
          if (/^index(?:\.\w+)?$/.test(route) || frontmatter.image || !frontmatter.title)
            return
          const path = `og/${route}.png`
          const pageImage = `${id.slice(0, -3)}.png`
          if (fs.existsSync(pageImage)) {
            promises.push(fs.copy(pageImage, `public/${path}`))
          }
          else if (isProduction) {
            promises.push(generateOg(frontmatter.title!.replace(/\s-\s.*$/, '').trim(), `public/${path}`))
          }
          frontmatter.image = `${site.url}/${path}`
        })()
        if (id.includes('/lab/'))
          return { head: {}, frontmatter }
        const { title = 'Leandro Peres', meta } = defaults(frontmatter, options) ?? {}
        return { head: { title, meta }, frontmatter }
      },
    }),

    AutoImport({
      imports: [
        'vue',
        VueRouterAutoImports,
        '@vueuse/core',
      ],
    }),

    Components({
      extensions: ['vue', 'md'],
      dts: true,
      include: [/\.vue$/, /\.vue\?vue/, /\.md$/],
      resolvers: [
        IconsResolver({
          componentPrefix: '',
        }),
      ],
    }),

    Inspect(),

    Icons({
      defaultClass: 'inline',
      defaultStyle: 'vertical-align: sub;',
    }),

    SVG({
      svgo: false,
      defaultImport: 'url',
    }),

    Exclude(),

    {
      name: 'await',
      async closeBundle() {
        await Promise.all(promises)
      },
    },
  ],

  build: {
    rollupOptions: {
      onwarn(warning, next) {
        if (warning.code !== 'UNUSED_EXTERNAL_IMPORT')
          next(warning)
      },
    },
  },

  ssgOptions: {
    formatting: 'minify',
  },
})

const ogSVg = fs.readFileSync('./scripts/og-template.svg', 'utf-8')

async function generateOg(title: string, output: string) {
  if (fs.existsSync(output))
    return

  await fs.mkdir(dirname(output), { recursive: true })
  // breakline every 30 chars
  const lines = title.trim().split(/(.{0,30})(?:\s|$)/g).filter(Boolean)

  const data: Record<string, string> = {
    line1: lines[0],
    line2: lines[1],
    line3: lines[2],
  }
  const svg = ogSVg.replace(/\{\{([^}]+)\}\}/g, (_, name) => data[name] || '')

  console.log(`Generating ${output}`)
  try {
    const { default: sharp } = await import('sharp')

    await sharp(Buffer.from(svg))
      .resize(1200 * 1.1, 630 * 1.1)
      .png()
      .toFile(output)
  }
  catch (e) {
    console.error('Failed to generate og image', e)
  }
}
