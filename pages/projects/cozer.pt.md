---
lang: pt
title: Cozer - Engine de jogos 2D
subtitle: Engine de jogos 2D com scripts em Lua e suporte a ECS
description: Cozer é uma engine de jogos 2D construída em torno de um núcleo entity-component-system, com Lua como camada de scripts.
---

Cozer é uma engine de jogos 2D construída em torno de duas ideias: um núcleo entity-component-system e Lua como camada de scripts por cima dele. O código da engine fica estrutural; o do jogo fica pequeno e em scripts.

## Tecnologias

- Arquitetura **ECS** (entity-component-system)
- **Lua** para os scripts de gameplay

## O que aprendi

- Estruturar uma engine em torno de ECS: composição em vez de herança, sistemas em vez de God objects.
- Embutir Lua: bindings, tempos de vida, e onde termina a engine e começa o script.
