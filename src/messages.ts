// The words of the site around the content. Those of the JOGUIN embed are in joguin/messages.ts
import type { Lang } from './logics/i18n'
import { computed } from 'vue'
import { useSiteLang } from './logics/i18n'

const en = {
  role: 'Graphics & engine programmer',
  nav: { label: 'Main', work: 'Work', writing: 'Writing', lab: 'Lab' },
  home: 'Home page',
  emailMe: 'Email me',
  resume: 'Resume',
  menu: 'Menu',
  close: 'Close',
  closeMenu: 'Close menu',
  currentPage: 'Current page',
  language: 'Language',
  theme: 'Toggle color scheme',
  portrait: 'Portrait of Leandro Peres',
  selectedWork: 'Selected work',
  sideProjects: 'Side projects',
  about: 'About',
  allExperiments: 'All experiments',

  contact: 'Get in touch',
  contactNote: 'Email is the fastest way to reach me.',
  top: 'Back to top',

  all: 'All',
  kinds: { post: 'Post', note: 'Note', poem: 'Poem' },
  kindsMany: { post: 'Posts', note: 'Notes', poem: 'Poems' },
  minutes: (n: number) => `${n} min read`,
  availableIn: 'Available in',
  writingNote: 'Tutorials, study notes and the occasional poem about games, rendering and physics.',
  rss: 'RSS feed',
  searchPosts: 'Search posts or #tags',
  filterTags: 'Filter writing by tag',
  filterPosts: 'Filter writing by type',
  readPost: 'Read post',
  allWriting: 'All writing',
  nothing: 'Nothing here yet.',
  external: '(external)',
  draft: 'This is a draft post, the content may be incomplete. Please check back later.',

  projects: 'Projects',
  projectsNote: 'Engines, games, tools and emulators I\'ve built since 2011.',
  filterProjects: 'Filter projects by type',
  sortProjects: 'Sort projects',
  newest: 'Newest first',
  oldest: 'Oldest first',
  openSource: 'All open-source projects',
  allProjects: 'All projects',
  projectsAt: (org: string) => `Projects at ${org}`,
  nda: 'Under NDA',
  ask: 'Ask me for details',
  askAbout: (title: string) => ` about ${title}`,
  caseStudy: 'Read case study',
  caseStudyOf: (title: string) => `${title} case study`,
  nextCaseStudy: 'Next case study',
  watchClip: 'Watch clip',
  visit: 'Visit project',
  media: (title: string) => `${title} media`,
  playVideo: 'Play video',
  previous: 'Previous slide',
  next: 'Next slide',

  labNote: 'Small experiments in rendering, simulation and emulation. Most of them took an evening.',
  linkedin: 'More on LinkedIn',
  filterLab: 'Filter experiments by category',
  seePost: 'See the post',
  source: 'Source on GitHub',
  openLink: 'Open link',

  imagePreview: 'Image preview',
  imageKeys: 'Press Escape to close, Arrow keys to navigate between images',

  /** Categories are written in English in the pages, and so are the filters in the address */
  categories: {} as Record<string, string>,
}

const pt: typeof en = {
  role: 'Programador gráfico e de engines',
  nav: { label: 'Principal', work: 'Projetos', writing: 'Textos', lab: 'Lab' },
  home: 'Página inicial',
  emailMe: 'Fale comigo',
  resume: 'Currículo',
  menu: 'Menu',
  close: 'Fechar',
  closeMenu: 'Fechar o menu',
  currentPage: 'Página atual',
  language: 'Idioma',
  theme: 'Trocar entre claro e escuro',
  portrait: 'Retrato de Leandro Peres',
  selectedWork: 'Projetos selecionados',
  sideProjects: 'Projetos paralelos',
  about: 'Sobre',
  allExperiments: 'Todos os experimentos',

  contact: 'Entre em contato',
  contactNote: 'O e-mail é o jeito mais rápido de falar comigo.',
  top: 'Voltar ao topo',

  all: 'Todos',
  kinds: { post: 'Post', note: 'Nota', poem: 'Poema' },
  kindsMany: { post: 'Posts', note: 'Notas', poem: 'Poemas' },
  minutes: (n: number) => `${n} min de leitura`,
  availableIn: 'Disponível em',
  writingNote: 'Tutoriais, notas de estudo e um ou outro poema, sobre jogos, renderização e física.',
  rss: 'Feed RSS',
  searchPosts: 'Buscar textos ou #tags',
  filterTags: 'Filtrar textos por tag',
  filterPosts: 'Filtrar textos por tipo',
  readPost: 'Ler o post',
  allWriting: 'Todos os textos',
  nothing: 'Nada por aqui ainda.',
  external: '(externo)',
  draft: 'Este post é um rascunho e pode estar incompleto. Volte mais tarde.',

  projects: 'Projetos',
  projectsNote: 'Engines, jogos, ferramentas e emuladores que fiz desde 2011.',
  filterProjects: 'Filtrar projetos por tipo',
  sortProjects: 'Ordenar projetos',
  newest: 'Mais recentes',
  oldest: 'Mais antigos',
  openSource: 'Todos os projetos de código aberto',
  allProjects: 'Todos os projetos',
  projectsAt: (org: string) => `Projetos em ${org}`,
  nda: 'Sob NDA',
  ask: 'Peça mais detalhes',
  askAbout: (title: string) => ` sobre ${title}`,
  caseStudy: 'Ver o projeto',
  caseStudyOf: (title: string) => `Projeto ${title}`,
  nextCaseStudy: 'Próximo projeto',
  watchClip: 'Ver o vídeo',
  visit: 'Abrir o projeto',
  media: (title: string) => `Imagens e vídeos de ${title}`,
  playVideo: 'Tocar o vídeo',
  previous: 'Slide anterior',
  next: 'Próximo slide',

  labNote: 'Pequenos experimentos de renderização, simulação e emulação. A maioria levou uma noite.',
  linkedin: 'Mais no LinkedIn',
  filterLab: 'Filtrar experimentos por categoria',
  seePost: 'Ver a publicação',
  source: 'Código no GitHub',
  openLink: 'Abrir o link',

  imagePreview: 'Imagem ampliada',
  imageKeys: 'Esc fecha, e as setas passam de uma imagem para outra',

  categories: { Games: 'Jogos', Tools: 'Ferramentas', Emulators: 'Emuladores', Studies: 'Estudos', Rendering: 'Renderização', Simulation: 'Simulação', Emulation: 'Emulação', Other: 'Outros' },
}

const words: Record<Lang, typeof en> = { en, pt }

/** Follows the language of the site */
export function useMessages() {
  const lang = useSiteLang()
  return computed(() => words[lang.value])
}
