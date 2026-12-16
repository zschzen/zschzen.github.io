---
lang: pt
title: LeveGL - Biblioteca mínima de renderização em C99
subtitle: Uma biblioteca de renderização simples para um mundo mais simples
description: LeveGL é uma biblioteca de renderização leve escrita em C99, inspirada na simplicidade da Raylib e na robustez da liblava.
year: 2024–hoje
role: SOHNE, código aberto
linkLabel: Código no GitHub
facts:
  Início: Novembro de 2024
  Linguagem: C99
  Gráficos: OpenGL, OpenGL ES
  Compilação: CMake, CPM.cmake
  Plataformas: Linux, macOS, Windows, Web, PSP
media:
  - caption: Rodando no PSP com a Dura2D
---

LeveGL é uma biblioteca de renderização leve escrita em C99, desenvolvida na [SOHNE](https://github.com/SOHNE). Ela se inspira na simplicidade da [Raylib](https://github.com/raysan5/raylib) e na robustez da [liblava](https://github.com/liblava/liblava): com um punhado de chamadas você tem uma janela, um laço de frames e formas na tela.

Começou como projeto de estudo, e a API ainda é instável e muda. Isso faz parte da ideia: o código continua pequeno e claro o bastante para se aprender com ele.

## Recursos

- **API no estilo da Raylib**: `InitWindow`, `SetTargetFPS`, desenhe, repita. Nada de repetição antes do primeiro triângulo.
- **Desenho em modo imediato**: formas e primitivas são desenhadas direto no laço de frames.
- **Formas 2D em lote**: retângulos, círculos e linhas dividem as mesmas draw calls, atrás de uma API extensível.
- **Uma API, dois backends**: uma camada única sobre OpenGL de desktop (com o carregador GLAD) e OpenGL ES.
- **Backends de janela trocáveis**: a camada de janelas é escolhida na compilação, sem tocar no código de quem usa.
- **Baixe e compile**: o CMake com CPM.cmake busca todas as dependências, e um clone compila do jeito que está.
- **Núcleo pequeno e legível**: escrito para ser lido, e não só linkado.

## Tecnologias

- **C99** em toda a biblioteca
- **OpenGL / OpenGL ES** como backends de renderização
- **CMake** para compilar

## O que aprendi

- Como as APIs no estilo da Raylib escondem uma máquina de estados atrás de poucas chamadas amigáveis.
- O que é preciso para colocar uma única API em C sobre OpenGL de desktop e OpenGL ES.
- Manter acessível um código C99 que cresce: nomes, headers e disciplina.

## Links

- [Código no GitHub](https://github.com/SOHNE/LeveGL)
