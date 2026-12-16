---
lang: pt
title: Chip0u - Emulador de CHIP-8
subtitle: Interpretador de CHIP-8 escrito em C++20
description: Chip0u é um interpretador de CHIP-8 voltado ao aprendizado, escrito em C++20, com interface gráfica para carregar e rodar ROMs.
role: SOHNE, código aberto
linkLabel: Código no GitHub
---

Chip0u é um mergulho na emulação de CHIP-8 voltado ao aprendizado, o primeiro passo clássico de quem faz emuladores. Ele carrega ROMs de CHIP-8 por uma interface gráfica e busca só a simplicidade, inspirado no design e na lógica de interpretadores existentes.

Foi desenvolvido com o melhor material de estudo da comunidade: o [CHIP-8 Research Facility](https://chip-8.github.io/), o [guia para fazer um emulador de CHIP-8](https://tobiasvl.github.io/blog/write-a-chip-8-emulator/) de Tobias Langhoff e o [Awesome CHIP-8](https://github.com/tobiasvl/awesome-chip-8).

## Recursos

- Roda ROMs de CHIP-8 já montadas, carregadas pela interface
- Núcleo do interpretador pequeno e legível

## Tecnologias

- **C++20** no interpretador
- **CMake** para compilar

## O que aprendi

- O laço de buscar, decodificar e executar em sua forma mais pura e didática.
- Despacho de opcodes, timers e os quirks de tela que todo guia de CHIP-8 avisa.
- Ler o código de outros emuladores como literatura.

## Links

- [Código no GitHub](https://github.com/SOHNE/Chip0u)
