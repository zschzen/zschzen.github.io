---
lang: pt
title: Run, Coliru! Run. - Um front-end para o Coliru
subtitle: Um front-end leve para o Coliru
description: Um front-end leve para o compilador online Coliru, feito com Next.js e publicado no Cloudflare Workers.
year: 2024–hoje
role: Pessoal, código aberto
linkLabel: Código no GitHub
---

O [Coliru](https://coliru.stacked-crooked.com/) é um compilador online de C++ querido e sem frescura. Run, Coliru! Run. dá a ele um front-end limpo: cole ou carregue o código, compile e leia a saída.

Está no ar em [coliru.peres.dev](https://coliru.peres.dev/).

## Recursos

- **Interface limpa** para enviar código rápido
- Trechos de **C e C++** compilados pela API do Coliru
- **Carrega Gists do GitHub**, para compartilhar código com facilidade
- **Baixa o projeto em zip**, com o Makefile gerado automaticamente

## Tecnologias

- **Next.js** no front-end
- **Cloudflare Workers** para hospedagem serverless
- **API do Coliru** para compilar

## O que aprendi

- Publicar Next.js no Cloudflare Workers.
- Projetar uma camada fina e honesta sobre a API de outra pessoa.

## Links

- [No ar em coliru.peres.dev](https://coliru.peres.dev/)
- [Código no GitHub](https://github.com/zschzen/run-coliru)
