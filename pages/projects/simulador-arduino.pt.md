---
lang: pt
title: Simulador Arduino - Simulador de circuitos na Unreal
subtitle: Simulador de circuitos e Arduino Uno em tempo real, feito na Unreal Engine 4
description: Simulador Arduino é um simulador em tempo real de circuitos eletrônicos e do Arduino Uno, feito na Unreal Engine 4 para o curso de Arduino do LabTIME.
facts:
  Engine: Unreal Engine 4
  Linguagem: C++, Blueprints
  Meu papel: Interface, integração do NGSpice, arquitetura
media:
  - caption: Escrevendo um sketch e rodando a simulação
  - caption: Ligando LEDs e resistores na protoboard
---

Simulador Arduino é uma ferramenta de simulação em tempo real de circuitos eletrônicos e do Arduino Uno, feita para professores e alunos de um curso de Arduino oferecido pelo [LabTIME](https://labtime.ufg.br). A pessoa monta circuitos a partir de uma bandeja de componentes eletrônicos e escreve sketches para o Arduino Uno em um editor embutido, e o simulador compila o código e o executa no circuito.

## Meu trabalho

- **Simulação de circuitos**: integrei a biblioteca de terceiros NGSpice, configurei seus scripts de build, escrevi as interfaces que a envolvem e validei a precisão da simulação.
- **Interface**: fiz o editor de código e os layouts responsivos com Slate e UMG.
- **Arquitetura**: refatorei o código do jogo em módulos da Unreal Engine, para facilitar a manutenção.

## Tecnologias

- **Unreal Engine 4** com **C++** e **Blueprints**
- **Slate** e **UMG** para a interface
- **NGSpice** para a simulação de circuitos

## O que aprendi

- Envolver uma biblioteca nativa de simulação em C para usar dentro da Unreal.
- Construir um editor de texto com Slate, onde a UMG deixa de bastar.
- Dividir em módulos um projeto da Unreal que cresce, sem quebrar o build.
