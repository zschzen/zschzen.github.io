---
lang: pt
title: Vosgi / Ubura - Engine de jogos de texto
subtitle: Uma engine de jogos de texto com analisador léxico integrado
description: Vosgi é uma engine de jogos de texto; Ubura é seu analisador léxico integrado, que lê e empacota scripts e assets do jogo.
tags: [Jogos de texto, Analisador léxico]
---

Vosgi é uma engine de jogos de texto: o maquinário para jogos em que a interface é prosa e as mecânicas são escolhas. Ubura é o analisador léxico embutido nela, que lê os scripts do jogo para que a engine os empacote com os assets.

A meta era um fluxo de trabalho enxuto para scripts e assets, em que quem escreve se concentra na história e nas mecânicas enquanto as ferramentas cuidam da leitura e do empacotamento.

## Recursos

- **Analisador léxico Ubura**: divide em tokens os scripts do jogo para a engine
- **Empacotamento**: junta scripts e assets em um jogo distribuível
- **Gerência de assets** embutida no fluxo de criação

## O que aprendi

- Projetar um formato de escrita para conteúdo narrativo.
- Analisadores léxicos, parsers e máquinas de estado: a engine de verdade por baixo de um jogo de texto.
