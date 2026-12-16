---
lang: pt
title: GLASM - OpenGL em NASM x64
subtitle: Um renderizador de triângulo em OpenGL escrito em assembly NASM x64
description: GLASM renderiza um triângulo colorido em OpenGL com GLFW, escrito inteiramente em assembly NASM x64, com uma biblioteca de macros reutilizável.
role: Pessoal, código aberto
linkLabel: Código no GitHub
facts:
  Início: Agosto de 2025
  Linguagem: NASM x64
  Bibliotecas: GLFW, OpenGL
media:
  - caption: OpenGL em NASM x64
---

GLASM é uma pequena demo de OpenGL escrita em assembly NASM x64: abre uma janela com GLFW, trata redimensionamento e teclado e desenha um triângulo colorido, sem nenhum C no meio.

Ela também serve de material didático. Uma biblioteca de macros reutilizável reduz a repetição e mantém o código legível, e as [notas sobre o `struc` do NASM](/notes/2025/nasm-struc) explicam como os dados são organizados.

## Recursos

- Janela, redimensionamento e teclado com **GLFW**
- **Triângulo colorido** renderizado com OpenGL
- **Biblioteca de macros** que corta a repetição das convenções de chamada
- Compilação **multiplataforma** com Makefile (testada no macOS; Linux e Windows sem teste)

## Tecnologias

- **NASM** 2.15+ para o assembly
- **GCC** como linker
- **GLFW** e **OpenGL**

## O que aprendi

- Chamar bibliotecas C a partir do assembly: convenções de chamada, alinhamento da pilha e shadow space.
- Usar `struc` para deixar a organização da memória explícita e legível.

## Links

- [Código no GitHub](https://github.com/zschzen/GLASM)
- [Notas: o struc do NASM](/notes/2025/nasm-struc)
