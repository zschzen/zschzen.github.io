---
lang: pt
title: Deferred Jobs - Time slicing na Unity e na Unreal
subtitle: Coleta adiada de resultados e time slicing na Unity e na Unreal
description: Protótipos em Unity e Unreal dos padrões de coleta adiada de resultados e time slicing de Allen Chou, aplicados a consultas de visibilidade adiadas.
role: Pessoal, código aberto
linkLabel: Código da versão Unreal no GitHub
facts:
  Engines: Unity, Unreal Engine 5
  Linguagens: C#, C++
  Padrão: Time slicing, coleta adiada
---

Dois protótipos práticos dos padrões dos artigos de Allen Chou sobre [Delayed Result Gathering](https://allenchou.net/2021/05/delayed-result-gathering/) e [Time Slicing](https://allenchou.net/2021/05/time-slicing/), um na Unity e outro na Unreal.

Os dois usam o mesmo caso de teste: um observador varre uma grade com raios distribuídos entre frames. Os resultados montam um mapa de exposição (as células vermelhas estão visíveis e as verdes, escondidas), e uma IA corredora vai para a célula escondida mais próxima. O mapa é só o caso de teste: a ideia é agendar o trabalho e coletar os resultados alguns frames depois, para que a thread principal nunca trave.

## Recursos

- **Unity**: lotes de `RaycastCommand` com time slicing, jobs de preparo e coleta compilados com Burst, e um controle do orçamento de raios em tempo de execução.
- **Unreal**: um módulo genérico `DeferredJobs` (`ITimeSlicedJob` e `UDeferredWorkSystem`) que dispara uma fatia por tick e coleta a anterior sem bloquear, com linhas de depuração de cada fatia ao vivo.
- **Visualização da exposição ao vivo** nas duas engines.

## Tecnologias

- **Unity** com **C#**, o Job System e Burst
- **Unreal Engine 5** com **C++**

## O que aprendi

- Separar agendamento de coleta, e o que um frame de latência compra.
- Como o mesmo padrão se encaixa no Job System da Unity e na game thread da Unreal.

## Links

- [Código da versão Unreal no GitHub](https://github.com/zschzen/Unreal-Deferred-Jobs)
- [Código da versão Unity no GitHub](https://github.com/zschzen/Unity-Deferred-Jobs)
