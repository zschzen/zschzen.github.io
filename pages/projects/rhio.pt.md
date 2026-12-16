---
lang: pt
title: rhio - Render Hardware Interface em C99
subtitle: Uma Render Hardware Interface em um único header, para OpenGL, OpenGL ES e Vulkan
description: rhio é uma Render Hardware Interface em um único header, escrita em C99, com vtables explícitas e backends para OpenGL 3.3, OpenGL ES 2.0/3.0 e Vulkan 1.4.
year: 2026–hoje
role: Pessoal, código aberto
linkLabel: Código no GitHub
facts:
  Início: Abril de 2026
  Linguagem: C99
  Backends: OpenGL 3.3, OpenGL ES 2.0/3.0, Vulkan 1.4
  Distribuição: Um único header
---

rhio é uma Render Hardware Interface (RHI) mínima, construída em torno de um contrato explícito entre dispositivo e backend. Com ela, o código de renderização continua portável entre APIs gráficas sem esconder a posse dos backends nem as regras de ciclo de vida atrás de um framework pesado.

Ela continua de onde [LeveGL](/projects/levegl/pt) e [Vulkano](/projects/vulkano/pt) pararam: uma única API em C sobre a família OpenGL e o Vulkan.

## Recursos

- **Só um header**: inclua `rhio.h` e defina `RHIO_IMPLEMENTATION` em uma unidade de tradução.
- **C99 puro**, para ser portável entre compiladores e plataformas.
- **Backend escolhido ao criar o dispositivo**: OpenGL 3.3, OpenGL ES 2.0/3.0 ou Vulkan 1.4.
- **Despacho fino por vtable**: tabelas de funções explícitas, binário pequeno e gerência manual de recursos.
- **Extensível**: backends próprios se encaixam nos mesmos ganchos da vtable.

## Tecnologias

- **C99** em toda a biblioteca
- Backends **OpenGL**, **OpenGL ES** e **Vulkan**
- Exemplos em `examples/`

## O que aprendi

- Traçar a linha entre uma API portável e o que cada backend precisa possuir.
- Mapear o estado implícito do OpenGL para os recursos explícitos do Vulkan, e o contrário.
- Manter uma API em C baseada em vtables pequena o bastante para se ler de uma vez.

## Links

- [Código no GitHub](https://github.com/zschzen/rhio)
- [Documentação](https://peres.dev/rhio/)
