---
lang: pt
title: Ray Tracing in One Weekend em C99
subtitle: Uma versão em C99 do ray tracer de Peter Shirley
description: Uma implementação em C99 puro do ray tracer de Ray Tracing in One Weekend, de Peter Shirley, compilada com CMake e que roda até em um PSP 3000.
role: Pessoal, código aberto
linkLabel: Código no GitHub
facts:
  Início: Junho de 2025
  Linguagem: C99
  Compilação: CMake, CPM.cmake
  Plataformas: Linux, macOS, Windows, PSP
media:
  - caption: Ray Tracing in One Weekend
  - caption: Rodando em um PSP 3000
---

Uma implementação em C99 do ray tracer de [Ray Tracing in One Weekend](https://raytracing.github.io/books/RayTracingInOneWeekend.html), de Peter Shirley. Segue a progressão do livro passo a passo, em C simples e portável em vez de C++, e grava o resultado em um PNG.

## Recursos

- **C99 puro**: sem recursos de C++ para se apoiar, então vetores, materiais e câmera são todos structs e funções simples
- **Multiplataforma**: compila em Linux, macOS e Windows, com CI no GitHub Actions
- **Roda em um PSP 3000**

## Tecnologias

- **C99**
- **CMake** 3.26+ com **CPM.cmake** para as dependências

## O que aprendi

- Traduzir a hierarquia de classes em C++ do livro para structs e tabelas de funções em C99.
- Onde um ray tracer de CPU gasta o tempo, e o que isso significa em hardware limitado.

## Links

- [Código no GitHub](https://github.com/zschzen/RayTracing-One-Week)
