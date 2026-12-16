---
lang: pt
title: Actis - Biblioteca WebGL de shaders com vários passes
subtitle: Biblioteca WebGL para fragment shaders, vários passes de renderização e texturas
description: Actis é uma biblioteca WebGL leve para fragment shaders, passes de renderização encadeados e texturas, com integração com React.
year: 2024–hoje
role: SOHNE, código aberto
linkLabel: Código no GitHub
facts:
  Início: Maio de 2024
  Linguagem: TypeScript
  Pacote: '@actis/core'
media:
  - caption: Editor web de shaders com vários passes
---

Actis, lançada primeiro como Shader.Vista, é uma biblioteca WebGL leve que facilita o trabalho com fragment shaders, passes de renderização e texturas. Enquanto o [Shader.One](/projects/shader-one/pt) é um editor, esta é uma biblioteca: o maquinário para rodar pipelines de shaders dentro dos seus próprios apps web. As demos de shader deste site rodam nela.

## Recursos

- **API simples**: crie um contexto WebGL, adicione passes e ligue texturas com poucas chamadas
- **Vários passes**: passes nomeados (`bufferA`, `bufferB` e assim por diante) se encadeiam sozinhos e leem uns aos outros como texturas
- **Integração com React**: hooks e componentes para usar shaders em qualquer tela
- Publicada no **npm** como `@actis/core`

## Tecnologias

- **TypeScript** na biblioteca, sobre **twgl.js**
- Fragment shaders em **WebGL** com os uniforms de sempre (`u_time`, `u_resolution`, `u_mouse`)
- Bindings para **React**
- **CodeMirror 6** e **UnoCSS** no playground

## O que aprendi

- Gerenciar o estado do WebGL e o ping-pong de framebuffers entre vários passes.
- Projetar uma API de biblioteca que não atrapalha o React.
- Empacotar e publicar uma biblioteca npm tipada.

## Links

- [Código no GitHub](https://github.com/SOHNE/Actis)
- [Playground](https://actisgl.netlify.app)
- [@actis/core no npm](https://www.npmjs.com/package/@actis/core)
