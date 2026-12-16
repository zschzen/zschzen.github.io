---
lang: pt
title: slidev-addon-cpp-runner - C e C++ rodando nos slides
subtitle: Rode código C e C++ dentro de apresentações do Slidev
description: Um addon do Slidev que compila e roda blocos de código C e C++ ao vivo dentro das apresentações, com a API de compilação do Coliru.
role: SOHNE, código aberto
linkLabel: Código no GitHub
---

Um addon que executa C e C++ no Monaco Runner do [Slidev](https://sli.dev), com a API de compilação do [Coliru](https://coliru.stacked-crooked.com/). Marque um bloco de código com `{monaco-run}`, e o slide o compila e roda ao vivo, na frente da plateia.

## Recursos

- **Execução no slide**: escreva, compile e rode C/C++ sem sair da apresentação.
- **Ferramentas configuráveis**: compilador, padrão (C2x, C++20 e companhia), nível de otimização, flags e bibliotecas, tudo no frontmatter.
- **Ajustes por slide** por cima da configuração global.
- **Filtro da saída do compilador**: mostre o ruído só quando ele importa.

## Tecnologias

- **TypeScript** sobre o sistema de addons do Slidev
- **API do Coliru** para compilar remotamente
- Publicado no **npm** como `slidev-addon-cpp-runner`

## O que aprendi

- Como funciona por dentro a arquitetura de addons do Monaco Runner do Slidev.
- Envolver uma API remota de compilação com padrões sensatos e configuração tipada.
- Publicar e manter um addon reutilizável no npm.

## Links

- [Código no GitHub](https://github.com/SOHNE/slidev-addon-cpp-runner)
- [Pacote no npm](https://www.npmjs.com/package/slidev-addon-cpp-runner)
