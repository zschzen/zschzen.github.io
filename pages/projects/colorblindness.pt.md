---
lang: pt
title: Colorblindness - Simulação de daltonismo na Unity
subtitle: Pós-processamento na Unity para simular paletas de daltonismo
description: Um pacote para Unity URP/HDRP que simula oito tipos de daltonismo pelo sistema de volumes do pós-processamento.
role: SOHNE, código aberto
linkLabel: Código no GitHub
tags: [Unity, Acessibilidade]
---

Colorblindness é um pacote da Unity que simula como uma cena aparece para jogadores daltônicos. Ele se encaixa no sistema de volumes do Scriptable Render Pipeline e aplica matrizes de cor pelo Channel Mixer, cobrindo oito perfis: protanopia, protanomalia, deuteranopia, deuteranomalia, tritanopia, tritanomalia, acromatopsia e acromatomalia.

Foi usado em [Robots Fight At Night](/projects/robots-fight-at-night/pt) para conferir a legibilidade da paleta.

## Recursos

- **Oito perfis de daltonismo**, baseados em simulações publicadas com matrizes de cor
- **Troca em tempo de execução**: passe pelos filtros dentro do jogo com uma tecla (F1 por padrão)
- **Persistência**: o filtro escolhido fica salvo nos PlayerPrefs
- **À prova de cenas**: os filtros voltam sozinhos aos volumes quando outra cena carrega
- **Instalação fácil**: URL git do UPM ou .unitypackage

## Tecnologias

- **Unity** (2018.4 LTS+) com **C#**
- **URP / LWRP** e **HDRP**, pelo Channel Mixer do pós-processamento

## O que aprendi

- Como simular daltonismo se resume a matrizes de cor bem estudadas.
- Trabalhar com os volumes e o pós-processamento do SRP da Unity.
- Empacotar para o Unity Package Manager: branches do UPM, versões e instalação.

## Links

- [Código no GitHub](https://github.com/SOHNE/Colorblindness)
