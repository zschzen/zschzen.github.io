---
lang: pt
title: Dura2D - Engine de física 2D para jogos
subtitle: Uma engine de física 2D educativa para jogos, escrita em C++
description: Dura2D é uma engine de física 2D educativa para jogos, com solver baseado em restrições, warm starting e broad-phase com árvore AABB dinâmica.
year: 2023–hoje
role: SOHNE, código aberto
linkLabel: Código no GitHub
tags: [C++, Física, WebAssembly]
facts:
  Início: Novembro de 2023
  Linguagem: C++
  Compilação: CMake, Emscripten
  Plataformas: Linux, macOS, Windows, Web
media:
  - alt: Demo interativa da Dura2D
    caption: Demo interativa
  - caption: Rodando em um Nintendo Switch
  - caption: Primeiros testes do solver
---

Dura2D é uma engine de física 2D educativa desenvolvida na [SOHNE](https://github.com/SOHNE). Em vez de esconder o maquinário atrás de uma API, ela foi feita para expor como a física dos jogos realmente funciona: como os corpos são integrados, como os contatos são resolvidos e como a detecção de colisão escala.

Ela roda nativamente em Linux, macOS e Windows, e no navegador com WebAssembly.

## Recursos

- **Solver baseado em restrições**: juntas e contatos são resolvidos como restrições, o que mantém estáveis as pilhas e os corpos articulados.
- **Warm starting**: os impulsos do solver passam de um frame para o outro, e a solução converge em menos iterações.
- **Árvore AABB dinâmica**: a broad-phase da detecção de colisão continua rápida conforme o número de corpos cresce.

## Tecnologias

- **C++** no núcleo da engine
- **CMake** (3.26+) para compilar
- **Emscripten** para a versão WebAssembly / HTML5
- CI com **GitHub Actions** em Ubuntu, macOS e Windows

## O que aprendi

- Por que a dinâmica baseada em restrições ganha da resolução ingênua por impulsos assim que os corpos começam a se empilhar.
- Como o warm starting aproveita a coerência temporal para tornar prático, em tempo real, um solver iterativo.
- Como uma árvore AABB dinâmica transforma a detecção de colisão de uma varredura quadrática em uma consulta logarítmica.
- Levar o mesmo código C++ para plataformas nativas e para a web com CMake e Emscripten.

Os estudos que deram forma à engine: o [curso de física de jogos da Pikuma](https://pikuma.com/courses/game-physics-engine-programming), a [série de física de jogos de Ming-Lun "Allen" Chou](https://allenchou.net/game-physics-series/), a [Box2D](https://box2d.org/) e _Game Engine Architecture_, de Jason Gregory.

## Links

- [Código no GitHub](https://github.com/SOHNE/Dura2D)
