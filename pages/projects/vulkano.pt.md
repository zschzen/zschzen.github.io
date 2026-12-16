---
lang: pt
title: Vulkano - Biblioteca de renderização em Vulkan
subtitle: Uma biblioteca simples de renderização em Vulkan
description: Vulkano é uma biblioteca simples de renderização em Vulkan escrita em C++.
role: SOHNE, código aberto
linkLabel: Código no GitHub
---

Vulkano é uma biblioteca simples de renderização em Vulkan escrita em C++, desenvolvida na [SOHNE](https://github.com/SOHNE). É a irmã em Vulkan da [LeveGL](/projects/levegl/pt): o mesmo gosto por código de renderização pequeno e legível, apontado para uma API explícita e moderna.

Está em estágio inicial, ainda sem documentação pública.

## Tecnologias

- **C++** na biblioteca
- **Vulkan** como API de renderização
- **CMake** para compilar

## O que aprendi

- Quanto do Vulkan é cerimônia deliberada: instância, dispositivo, filas e swapchain antes do primeiro pixel.
- Sincronização explícita com fences e semáforos, e por que o driver não salva mais você.

## Links

- [Código no GitHub](https://github.com/SOHNE/Vulkano)
