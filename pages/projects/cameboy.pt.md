---
lang: pt
title: CameBoy - Emulador de Game Boy
subtitle: Um emulador minimalista de Game Boy escrito em C99
description: CameBoy é um emulador minimalista de Game Boy escrito em C99, com front-end em SDL2, feito para aprender a mecânica crua do portátil clássico.
year: 2025–hoje
role: SOHNE, código aberto
linkLabel: Código no GitHub
facts:
  Início: Fevereiro de 2025
  Linguagem: C99
  Front-end: SDL2
media:
  - caption: Um emulador minimalista de Game Boy em C99
  - caption: Visualizador de áudio
---

CameBoy é um mergulho cru na computação retrô: um emulador de Game Boy em C99, montado a partir de uma colcha de retalhos de achados da internet para revelar a mecânica por trás do portátil clássico. Sem enfeites; cada linha tenta ser uma lição de minimalismo.

Ele já passa na ROM de teste de hardware `cpu_instrs`, do Blargg, e os tempos de instruções e de memória ainda estão sendo acertados.

## Recursos

- **Núcleo em C99**, separado do front-end
- **Front-end em SDL2** para vídeo, entrada e texto (SDL2 + SDL2_ttf)
- **Guiado por ROMs de teste**: o progresso é medido com as ROMs de teste de hardware do Blargg
- **Compilação e testes na CI**, com GitHub Actions

## Tecnologias

- **C99** com **CMake** (3.26+), com dependências gerenciadas pelo CPM.cmake
- **SDL2** e **SDL2_ttf**
- As notas do projeto estão no [Notion](https://leandroperes.notion.site/Game-Boy-C-Emulator-1a2d6f68a3ab8093a418fff30b2c236b)

## O que aprendi

- O mapa de memória do Game Boy, e por que emular é, em grande parte, contabilidade feita com honestidade.
- Precisão de instruções contra precisão de tempo: passar no `cpu_instrs` é a metade fácil.
- Usar ROMs de teste de hardware como uma especificação executável.

## Links

- [Código no GitHub](https://github.com/SOHNE/CameBoy)
- [Versões](https://github.com/SOHNE/CameBoy/releases)
