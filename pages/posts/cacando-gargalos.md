---
title: Caçando gargalos com 20 mil boids
subtitle: Do ECS de um curso a um frame de 0,81 ms, com medições, apostas erradas e alguns tropeços no caminho.
date: 2026-12-15T21:00:00Z
lang: pt
duration: 22min
type: post
tags: [performance, simulation, c, gamedev]
---

<p><img src="/assets/img/posts/boids/header.jpg" animated="/masters/boids/header.mp4" width="980" height="400" alt="Bando de 20 mil boids coloridos pela direção do movimento"></p>

"_Porque é ECS_" não é resposta. Já escrevi por aqui que o que mais amo no que faço é ser curioso, e que "_porque sim_" não explica nada. Pois bem: dizer que algo é rápido só porque usa um **Entity Component System** é um "_porque sim_" com nome mais ~_chique_~.

Para quem não conhece, o ECS é uma forma de organizar um jogo em três partes: as **entidades**, que são apenas identificadores; os **componentes**, que guardam os dados, como posição e velocidade; e os **sistemas**, que percorrem esses dados e fazem algo com eles. Ele tem fama de ser rápido, e de fato pode ser. O que a fama não conta é _de onde_ vem essa velocidade, e nem o que acontece quando ela não vem.

Tenho uma engine de estudos, a [rente], e quis descobrir onde ela gastava o tempo. Este post é sobre isso: **como procurei os gargalos, o que mudei, o que deu errado e quando decidi parar**.

Lembro, ainda, que este não é um tutorial sobre ECS, e tampouco um trabalho formal. Longe disso. Sou um estudante de desenvolvimento de jogos aprendendo engenharia de performance, com um punhado de números como guia.

## De onde isso veio

A rente nasceu do curso [C++ 2D Game Engine Development], da Pikuma. É a mesma casa do curso de física que recomendei na [introdução aos motores de física], e a didática segue clara e acessível. Nele, construímos um ECS do zero, com entidades, componentes, sistemas e um jogo funcionando no final.

Terminado o curso, reescrevi o ECS em `C++20`, agora com as minhas próprias decisões (e os meus próprios erros). Para desenhar, usei a [rhio], minha biblioteca de renderização.

Faltava, porém, algo que colocasse tudo isso para suar. Um ECS que move meia dúzia de objetos será rápido de qualquer jeito, e não ensina muita coisa. Escolhi, então, os [Boids], a simulação clássica de bando. Nela, cada indivíduo olha para os vizinhos e decide para onde ir, com base em apenas três regras:

- **Separação**: não esbarrar em quem está perto demais
- **Alinhamento**: seguir na mesma direção dos vizinhos
- **Coesão**: não se afastar do grupo

Ninguém comanda o bando, e ainda assim ele se comporta como um. É o mesmo encanto do [Jogo da Vida], em que regras simples determinam comportamentos complexos. Para um ECS, é também um ótimo teste de estresse: são 20 mil entidades, e todas elas são lidas e escritas a cada quadro.

## Metodologia

Antes de otimizar, precisei de uma forma de medir em que eu pudesse confiar. Parece um detalhe, mas não é: o computador nunca está fazendo uma coisa só, e o mesmo programa, executado duas vezes, dificilmente leva o mesmo tempo. Sem algum cuidado, é fácil comemorar uma melhoria que era apenas sorte.

Por isso, antes de qualquer gráfico, deixo aqui como cada número deste post foi obtido.

### Ambiente

Todas as medições, com exceção das do iPad, lá no final, saíram da mesma máquina:

| Item        | Configuração                                             |
| ----------- | -------------------------------------------------------- |
| Processador | Intel i7-6700, 4 núcleos e 8 threads, em modo desempenho |
| Placa       | AMD RX 480, com Vulkan                                   |
| Sistema     | Linux 6.18                                               |
| rente       | C++20, GCC com `-O3`                                     |
| Unity       | Unity 6, com DOTS e Burst, em um executável final        |

A Unity foi medida fora do editor, e com ele fechado. O editor consome processamento por conta própria, e isso entraria na conta.

### Cenário

A simulação é a mesma em todas as execuções: 20 mil boids em um mundo de 320 por 180 unidades, com raio de visão de 4 unidades e, no máximo, 32 vizinhos considerados por boid. A semente do gerador aleatório é fixa, logo o bando de um mesmo programa nasce sempre igual. Na segunda rodada, entram em cena três predadores, e aviso quando isso acontece.

O passo de tempo também é fixo, de $\tfrac{1}{60}\,\text{s}$. Assim, toda execução simula a mesma quantidade de tempo, independentemente da velocidade da máquina. Já a sincronização vertical fica desligada, ou o monitor é quem ditaria o ritmo.

### Procedimento

Para a simulação completa, cada configuração seguiu o mesmo roteiro:

1. Iniciar um **processo novo**, para que nada da execução anterior seja reaproveitado
2. Descartar os **120 primeiros quadros**, pois os primeiros instantes de um programa não representam o restante dele
3. Medir os **600 quadros** seguintes, guardando os tempos na memória e gravando em disco só no final
4. Esperar 3 segundos e partir para a próxima execução, em **ordem embaralhada**
5. Repetir tudo de **3 a 5 vezes**

A ordem embaralhada pode parecer exagero. Mas imagine que eu sempre medisse a versão antiga primeiro e a nova por último: se o processador esquentasse ao longo dos testes, a nova seria sempre prejudicada, e eu culparia o código por um problema de temperatura. Embaralhando, esse tipo de interferência se distribui entre todas as versões.

O teste isolado do ECS, que vem logo a seguir, é curto demais para esse roteiro. Nele, cada versão foi executada 5 vezes, com 20 rodadas de aquecimento e 200 medidas por execução.

### Métricas

São três, e vale não confundi-las:

- **Tempo por entidade**, em nanossegundos: o custo de um laço do ECS dividido pela quantidade de entidades. Uso a **mediana**, que não se abala com uma ou outra rodada interrompida pelo sistema
- **Tempo de simulação**, em milissegundos: um passo completo dos boids, sem o desenho
- **Tempo de frame**, em milissegundos: o intervalo entre um quadro e o próximo, com tudo incluído. Uso a **média**, pois aqui os quadros lentos também contam

Quando digo que algo ficou "_$2$ vezes mais rápido_", é o tempo antigo dividido pelo novo.

> [!TIP]
> Prefira **milissegundos** a FPS. Ir de 30 para 60 FPS economiza $16{,}7\,\text{ms}$ por quadro. Já ir de 1000 para 1030 economiza apenas $0{,}03\,\text{ms}$. Os dois são "_30 FPS a mais_", mas um deles muda a experiência de quem joga, e o outro ninguém percebe.

### Limitações

Nenhuma medição é perfeita, e as minhas não fogem à regra:

- É **uma máquina só**. Em outro processador, com outro cache, as proporções podem mudar
- Rente e Unity partem da mesma semente, mas usam geradores aleatórios diferentes. Os bandos são parecidos na média, e não idênticos quadro a quadro
- As medições foram feitas em rodadas, conforme o código evoluía, e cada rodada tem o seu próprio ponto de partida. Por isso, não comparo os milissegundos de uma com os de outra
- As ideias menores foram testadas primeiro em um **protótipo**, fora da engine. Ele serve para dizer quais valem a pena, e não quanto elas rendem na aplicação real

## Onde está o componente?

Com o método definido, o primeiro suspeito foi o próprio ECS. Afinal, toda vez que um sistema precisa da posição de uma entidade, alguém tem que descobrir em que lugar da memória essa posição está. É uma pergunta pequena, mas, com 20 mil entidades, ela se repete dezenas de milhares de vezes a cada quadro.

Para este post, isolei essa pergunta. Peguei o laço mais simples que existe, _posição mais velocidade_, e medi quanto ele custa por entidade em quatro versões:

<BarChart title="Mesmo laço, quatro formas de achar o componente" subtitle="Menor é melhor. 20 mil entidades, 1 thread, i7-6700, -O3." axis="Tempo por entidade, mediana (ns)" unit=" ns" :groups="{ '': { 'ECS do curso': 36.8, 'Vetor indexado pelo id': 3.5, 'Sparse set, por entidade': 4.1, 'Sparse set, em grupo': 0.39 } }" />

_O cálculo é o mesmo nas quatro barras. O que muda é o caminho até o dado._

Vamos por partes, uma barra de cada vez.

### O mapa

No ECS do curso, cada `GetComponent` passa por um `std::unordered_map`, uma tabela que responde em que posição do vetor está o componente de cada entidade:

```cpp
T& Get(int entityId) {
    int index = entityIdToIndex[entityId]; // Busca no mapa
    return static_cast<T&>(data[index]);
}
```

Consultar um mapa desses não é de graça. É preciso calcular onde o id deveria estar, ir até lá, conferir se é ele mesmo e só então seguir para o dado. São duas consultas por entidade, uma para a posição e outra para a velocidade, além de uma cópia da lista de entidades a cada `Update`. Tudo somado, $36{,}8\,\text{ns}$ por entidade.

Isso não é um defeito do curso. A estrutura está ali para ser entendida, e cumpre muito bem esse papel.

> [!NOTE]
> Antes de qualquer refatoração, olhe as flags de compilação. O `Makefile` do projeto do curso não liga otimização alguma e, com ele, o mesmo laço leva $279\,\text{ns}$. Um `-O3` trouxe para $36{,}8\,\text{ns}$, **sem mudar uma linha de código**.

### O vetor

Na primeira versão da rente, troquei o mapa por um vetor indexado pelo próprio id da entidade. Em outras palavras, o componente da entidade 42 mora na posição 42, e não há o que consultar: basta ir direto até ela. O custo caiu para $3{,}5\,\text{ns}$, cerca de dez vezes menos.

Essa simplicidade, entretanto, tem um preço. Se apenas a entidade 10.000 tiver um determinado componente, o vetor ainda precisa reservar espaço para todas as que vêm antes dela. A memória fica cheia de buracos, e percorrê-la significa passar também por esses lugares vazios.

### O _sparse set_

Para acabar com os buracos, adotei o _sparse set_. A ideia é separar o problema em dois vetores. O primeiro guarda os componentes compactados, um ao lado do outro, sem espaços sobrando. O segundo funciona como o índice de um livro: você procura pelo id da entidade, e ele diz em que "_página_" o componente está.

É uma estrutura mais elegante, usada por bibliotecas renomadas como o EnTT, e o esperado seria ver o número cair mais uma vez. Só que ele subiu: o mesmo laço passou de $3{,}5$ para $4{,}1\,\text{ns}$. **Piorou**.

Bom... pensando com calma, faz sentido. Os dados estavam mais bem organizados, mas eu continuava pedindo um componente por vez, entidade por entidade. E agora, a cada pedido, era preciso passar pelo índice antes de chegar ao dado. Ou seja, eu havia arrumado a casa inteira, mas continuava entrando nela pelo caminho mais longo.

### O grupo

O ganho só apareceu quando mudei **a forma de percorrer**, e não apenas a de guardar. Um _grupo_ se aproveita do _sparse set_ para manter no início dos vetores, e **na mesma ordem**, os componentes de quem tem posição _e_ velocidade. Deste modo, a primeira posição e a primeira velocidade são da mesma entidade, a segunda e a segunda também, e assim por diante.

Com essa garantia, o índice deixa de ser necessário, e basta caminhar pelos dois vetores ao mesmo tempo:

```cpp
const auto group      = registry.GetGroup< Position, Velocity >();
const auto positions  = group.Get< Position >();
const auto velocities = group.Get< Velocity >();

for( std::size_t i = 0; i < positions.size(); ++i )
  {
    positions[i].x += velocities[i].x * dt;
    positions[i].y += velocities[i].y * dt;
  }
```

Esse é também o tipo de laço de que o processador mais gosta. Os dados estão em sequência, logo ele consegue adivinhar o que virá a seguir e buscar com antecedência. O compilador, por sua vez, percebe que a conta é sempre a mesma e passa a fazer várias delas por instrução.

De $36{,}8$ para $0{,}39\,\text{ns}$: mais de $90$ vezes mais rápido. Com um número desses, seria fácil dar o assunto por encerrado e ir dormir contente.

## O gargalo era outro

Acontece que aquele laço faz _só_ uma soma, e um jogo faz bem mais do que isso. Faltava olhar para a simulação completa. Veja quanto custava um passo dela, em uma thread, ainda **antes** dos grupos:

| Etapa                         | Tempo               |
| ----------------------------- | ------------------- |
| Copiar os dados do ECS        | $0{,}12\,\text{ms}$ |
| **Calcular com os vizinhos**  | $8{,}87\,\text{ms}$ |
| Escrever o resultado de volta | $0{,}37\,\text{ms}$ |

Como leitor atento, você certamente notou o problema. De $9{,}36\,\text{ms}$, o ECS respondia por cerca de $0{,}5\,\text{ms}$, somando a ida e a volta dos dados. Todo o restante era gasto pelos boids, calculando o que fazer em relação aos vizinhos. Mesmo que eu tornasse o ECS _infinitamente_ rápido, a simulação ainda levaria quase $8{,}9\,\text{ms}$.

Imagine uma viagem de dez horas em que você passa meia hora parado em um pedágio. Eliminar o pedágio é ótimo, mas você ainda tem nove horas e meia de estrada pela frente. Essa é a ideia por trás da [Lei de Amdahl]: **o ganho total é limitado pela parte que você não melhorou**.

Matematicamente, podemos expressá-la assim:

$$ S = \frac{1}{(1 - p) + \frac{p}{s}} $$

Onde:

- $S$ é quantas vezes o todo fica mais rápido
- $p$ é a fração do tempo que a melhoria alcança
- $s$ é quantas vezes essa parte fica mais rápida

No nosso caso, o ECS ocupava $0{,}49$ dos $9{,}36\,\text{ms}$, ou $p \approx 0{,}05$. Mesmo com $s \to \infty$, o passo inteiro ficaria só $1{,}06$ vez mais rápido. As minhas $90$ vezes, tão bonitas no gráfico, mal apareceriam na tela.

### Quem está perto de mim?

O tempo estava, na verdade, na pergunta que cada boid faz a todo instante: "_quem está perto de mim?_".

A forma mais ingênua de respondê-la é comparar cada boid com todos os outros. Com 20 mil deles, seriam 20.000 \* 20.000 = 400 milhões de comparações por quadro, o que é inviável. É o mesmo problema que a _broadphase_ resolve em um motor de física, e a solução também é a mesma: dividir o mundo em células. Assim, cada boid só precisa examinar a própria célula e as 8 ao redor, pois quem está além delas não tem como ser um vizinho.

Teste aí embaixo. O ponteiro faz o papel de um boid: em branco, estão os vizinhos dele; em amarelo, quem ele testou à toa. Clique para alternar entre testar **todos** e usar a **grade**:

<JoguinEmbed cart="boids/neighbours" title="Quem está perto de mim?" description="A cena segue o ponteiro." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-swap', label: 'Trocar busca' }]" :actions="{ swap_search: 'Trocar busca' }" :legend="{ '#ffffff': 'Vizinho', '#ffbe3c': 'Testado à toa', '#5c6373': 'Nem testado' }" />

_Os vizinhos são os mesmos. O que muda é quanto se paga para chegar até eles._

São 240 testes contra uns 20, e isso para **um** boid. Ainda assim, repare no amarelo que sobra na grade: mais da metade dos testes continua não dando em nada.

### Perguntar uma vez só

A rente já usava essa grade desde o começo. O desperdício estava em um detalhe fácil de deixar passar: boids da mesma célula têm **exatamente as mesmas células vizinhas**. Ainda assim, cada um deles refazia a busca do zero, como se fosse o primeiro a perguntar.

É como se, em uma mesa de restaurante, cada pessoa chamasse o garçom para pedir o mesmo cardápio. Basta que ele traga um, e todos da mesa leem juntos. Foi o que fiz: passei a montar a lista de candidatos **uma vez por célula**, e todos os boids dela consultam a mesma lista.

Essa lista trouxe ainda um segundo benefício. Com os candidatos em sequência na memória, pude reescrever a busca com **AVX2**, um conjunto de instruções que opera sobre 8 números ao mesmo tempo. Em vez de perguntar "_este está perto?_" a um candidato por vez, o processador faz a pergunta a 8 deles em uma única instrução.

Eis o efeito no frame completo, agora já com as 8 threads:

<BarChart title="O frame da rente, etapa por etapa" subtitle="Menor é melhor. 20 mil boids, i7-6700, 8 threads, Vulkan." axis="Tempo médio do frame (ms)" unit=" ms" :groups="{ '1ª rodada: sem predadores': { 'Ponto de partida': 2.41, 'Grupos + células': 1.75, '+ AVX2': 1.01 }, '2ª rodada: com 3 predadores': { 'Ponto de partida': 1.04, '+ cópia, ordem e shader': 0.81 } }" />

_As duas rodadas não se comparam diretamente: na segunda, os predadores deixaram a simulação mais pesada._

Na primeira rodada, o frame foi de $2{,}41$ para $1{,}01\,\text{ms}$. Porém, tenho uma confissão a fazer sobre a segunda barra.

> [!WARNING]
> Os grupos e a busca por célula entraram juntos, então não sei dizer quanto cada um rendeu. Foi um erro de método. **Uma mudança por vez**, ou o número não responde à sua pergunta.

Repare também que processar 8 por vez não deixou nada 8 vezes mais rápido. A etapa dos vizinhos, em uma thread, ficou $2{,}9$ vezes mais rápida. Isso porque o teste de distância é apenas uma parte do trabalho: ainda é preciso juntar os candidatos, descartar quem está longe e somar a contribuição de quem sobrou. É a Lei de Amdahl outra vez, agora dentro de uma única etapa.

## As pequenas mudanças

Depois disso, adicionei três predadores, dos quais os boids fogem, medi tudo outra vez e parti para uma segunda rodada. Os grandes desperdícios já tinham ido embora, e restavam as ideias menores, daquelas que rendem um pouco aqui e outro ali.

Desta vez, com a lição aprendida, testei cada uma **separadamente**, em um protótipo fora da engine:

| Ideia                                           | 1 thread       | 8 threads      |
| ----------------------------------------------- | -------------- | -------------- |
| Copiar 3 células vizinhas de uma só vez         | $1{,}15\times$ | $1{,}10\times$ |
| Reordenar os boids na memória a cada 30 quadros | $1{,}09\times$ | $1{,}18\times$ |
| Calcular a direção no shader, e não na CPU      | $1{,}05\times$ | $1{,}09\times$ |
| Células com metade da altura                    | nada           | nada           |

A última linha está ali de propósito. Células mais baixas deveriam cobrir uma área menor e, portanto, trazer menos candidatos inúteis. No papel, fazia sentido, mas a medição não mostrou ganho algum, e a ideia ficou de fora. As outras três merecem uma explicação.

### Copiar de três em três

A primeira saiu de olhar para o que já estava pronto. Para montar a lista de candidatos, eu copiava as 9 células ao redor, uma a uma. Só que a grade guarda as células de uma mesma linha em sequência na memória. Logo, três células lado a lado na tela são também um único bloco na memória, que dá para copiar de uma vez com `memcpy`. Em vez de nove cópias pequenas, faço três um pouco maiores.

### Arrumar a memória

A segunda é a minha favorita. Os boids nascem em uma ordem e se espalham pelo mundo, mas na memória continuam na ordem em que nasceram. Com o tempo, quem é vizinho na tela acaba ficando distante na memória.

E por que isso importa? Porque o processador é muito mais rápido do que a memória, e passa boa parte do tempo esperando por ela. Para amenizar essa espera, ele nunca busca um dado sozinho: traz logo um bloco inteiro, chamado de **linha de cache**, apostando que você vai precisar do que está ao lado. Se os vizinhos estão juntos, a aposta se paga. Se estão espalhados, cada um deles custa uma nova viagem.

A solução foi, a cada 30 quadros, colocar todos de volta na ordem das células. Não é preciso fazer isso sempre, pois um bando não se desfaz de um quadro para o outro.

É a mesma busca do exemplo anterior, mas agora a barra de baixo é a **memória**, e cada bloco é uma linha de cache. Clique para reordenar e, depois, só observe a bagunça voltar:

<JoguinEmbed cart="boids/memory" title="Onde eles estão na memória?" description="A cena segue o ponteiro." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-sort-ascending', label: 'Reordenar' }]" :actions="{ reorder: 'Reordenar' }" :legend="{ '#ffffff': 'Vizinho', '#ffbe3c': 'Testado à toa', '#78581c': 'Linha lida', '#5c6373': 'Nem testado' }" />

_O processador não lê um boid por vez, e sim a linha inteira, com 8 posições. Quanto menos linhas, menos espera._

> [!NOTE]
> Reordenar muda um pouco a simulação. Cada boid considera no máximo 32 vizinhos e, com outra ordem, os 32 primeiros podem ser outros. Para um bando, aceitei a troca. Para uma simulação que precise se repetir com exatidão, eu pensaria duas vezes.

> [!TIP]
> Os dois exemplos rodam no **JOGUIN**, um console de mentirinha que estou escrevendo. Abra o **Código** do primeiro, mude `BOIDS` para 480 e clique em **Compilar**: o C é compilado aí mesmo, no seu navegador. Na primeira vez, o botão é **Baixar compilador**: são uns 100 MB, então evite fazer isso no plano de dados. E, se quiser levar o resultado com você, o botão **HTML** exporta o exemplo em um único arquivo, que roda sem internet.

### Não calcular o que já se sabe

Já a terceira é quase uma confissão. Para desenhar cada boid apontando para onde ele vai, eu calculava o ângulo com um `atan2`, uma função relativamente cara, 20 mil vezes por quadro. Tudo isso só para girar um triângulo.

Acontece que a velocidade é um vetor e, como vimos na [Dinâmica Newtoniana], um vetor já carrega a sua direção. O ângulo era uma volta desnecessária. Agora, envio a velocidade como está, e o vertex shader se vira com ela na placa de vídeo.

---

No protótipo, as três juntas renderam $1{,}48\times$ com 8 threads. Na aplicação real, que tem outras coisas a fazer, a simulação ficou $1{,}37\times$ mais rápida, e o frame inteiro foi de $1{,}04$ para **$0{,}81\,\text{ms}$**.

## Comparando com gente grande

Um número sozinho diz pouco. $0{,}81\,\text{ms}$ é bom? Comparado a quê? Para ter uma referência, fiz a mesma simulação na Unity 6, com **DOTS**, que é o ECS dela, e **Burst**, o compilador que transforma C# em código nativo bastante otimizado. A primeira comparação foi uma maravilha: rente **$4{,}1$ vezes** mais rápida!

Bom... quando um projeto de estudos ganha por essa margem de uma engine desse porte, o mais provável é que a comparação esteja errada. Fui, então, procurar o que havia de diferente entre as duas, e a cada diferença corrigida a vantagem mudava:

<BarChart title="Quantas vezes o frame da rente é mais curto" subtitle="Acima de 1x, a rente é mais rápida. 20 mil boids, i7-6700, 8 threads, Vulkan." axis="Frame médio da Unity ÷ frame médio da rente" :reference="{ value: 1, label: 'empate' }" unit="x" :groups="{ '': { 'Primeira comparação': 4.1, 'Mesmo AVX2 na Unity': 2.5, 'Mesmo desenho': 1.9, 'Mesmas 3 otimizações': 2.2, 'Meu erro corrigido': 1.7 } }" />

_Com exceção das três otimizações, que entraram nos dois lados, só mexi no projeto da Unity._

1. **O algoritmo não era o mesmo.** Só a rente tinha a busca em AVX2, ou seja, eu estava comparando o meu melhor código com o meu código mais simples. Levei a mesma busca para o Burst e desliguei da Unity efeitos que a rente nem possui. A vantagem caiu para $2{,}5\times$.

2. **O desenho não era o mesmo.** A Unity usava o Entities Graphics, feito para cenas 3D completas, com malhas, materiais e câmeras diferentes. A rente, por outro lado, desenhava tudo em uma única chamada. Para 20 mil triângulos iguais, o primeiro é trabalho demais. Com o mesmo desenho nos dois lados, $1{,}9\times$.

3. **As otimizações novas precisavam ir para os dois lados.** Se elas são boas para a rente, também deveriam ser para a Unity. Só que a distância aumentou, para $2{,}2\times$, e isso me deixou desconfiado: se o algoritmo era o mesmo, por que a Unity aproveitava menos?

4. **O erro era meu.** No código da Unity, eu criava um buffer temporário para cada uma das 3.600 células, a cada quadro. Era como comprar um caderno novo para cada anotação. Passei a reaproveitar um por lote, e a diferença fechou em $1{,}7\times$.

<video controls muted loop playsinline preload="none" poster="/assets/img/posts/boids/lado-a-lado.jpg" src="/assets/img/posts/boids/lado-a-lado.mp4" aria-label="Unity 6 à esquerda e rente à direita, cada uma simulando 20 mil boids"></video>

_Unity à esquerda, rente à direita. A gravação de tela pesa um pouco nas duas._

O placar final ficou em $0{,}81\,\text{ms}$ contra $1{,}38\,\text{ms}$ por frame. Mas esse número também pede cuidado. Olhando **só para a simulação**, a diferença é bem menor: $0{,}66$ contra $0{,}81\,\text{ms}$, ou $1{,}2\times$. Ou seja, o Burst entrega o que promete.

Cerca de $75\%$ da vantagem está fora da simulação, no que cada engine faz em volta dela a cada quadro. A Unity é uma engine completa, com tudo o que um jogo de verdade precisa, e paga por isso mesmo quando a cena é simples. A rente não faz quase nada, e por isso quase nada paga.

No caminho, perdi $2{,}4$ "_vezes_" de vantagem. Em troca, fiquei com um número em que acredito.

## Apostas erradas

Nem tudo virou gráfico, e acho injusto contar só o que deu certo. Aqui estão alguns tropeços que valem o registro:

- **As fibers não fizeram mágica.** Para dividir o trabalho entre as threads, a rente usa um agendador que escrevi com _fibers_, tarefas leves que podem ser pausadas e retomadas. Eu apostava que ele brilharia com 8 threads. A rente de fato acelera $3{,}8$ vezes de uma para 8 threads. A Unity, com o agendador dela, também $3{,}8$.

- **Ler o mouse custava caro.** No modo interativo, consultar a posição do ponteiro a cada quadro levava $0{,}24\,\text{ms}$, quase um terço do frame de hoje! E, na maior parte do tempo, ninguém estava clicando em nada. Agora só consulto com algum botão pressionado.

- **Observar atrapalha.** Ao gravar o vídeo, o gravador de tela disputava a CPU com a simulação, e os números pioravam só por estarem sendo filmados. Por isso, as medições deste post foram feitas sem gravação alguma.

## E num iPad de 2011?

Por curiosidade, rodei os mesmos 20 mil boids em um iPad 2, com duas threads e OpenGL ES 2.0. É um aparelho de 2011, com um processador de dois núcleos a 1 GHz, muito distante do meu computador. As otimizações da segunda rodada levaram o frame de $37$ para $34\,\text{ms}$, ou 29 FPS.

Ali, $86\%$ do tempo ainda é a conta dos vizinhos, feita um a um, pois o AVX2 só existe em processadores x86, e o do iPad é um ARM. O equivalente por lá se chama **NEON**, e ainda não escrevi essa versão. O próximo gargalo, portanto, já tem nome e endereço.

## Conclusão

Parei em $0{,}81\,\text{ms}$. Não porque não haja mais o que tirar, pois sempre há. É que um jogo a 60 FPS tem $16{,}7\,\text{ms}$ por quadro, e a simulação já ocupa uma fatia bem pequena disso. Daqui em diante, cada ganho custa mais do que devolve, e esse tempo seria mais bem gasto em outra coisa, como em um jogo de fato. **Saber parar também faz parte da otimização.**

Se eu pudesse resumir o processo, seria assim:

```mermaid
graph LR
    A[Medir] --> B[Suspeitar]
    B --> C[Mudar uma coisa]
    C --> D[Medir de novo]
    D -->|Melhorou| E[Manter]
    D -->|Piorou| F[Entender o porquê]
    E --> A
    F --> A
```

Errei em quase todas as etapas desse desenho. O ECS, meu primeiro suspeito, respondia por apenas $5\%$ do tempo. O _sparse set_, que deveria melhorar tudo, piorou antes de melhorar. E a minha maior vitória contra a Unity era, em boa parte, culpa do meu próprio código.

As três histórias pareciam fazer sentido na minha cabeça e, sem medir, eu teria acreditado em todas elas. Por isso, se você levar uma única coisa deste post, que seja esta: antes de perguntar como deixar algo mais rápido, pergunte **onde o tempo está sendo gasto**. E não aceite "_porque é ECS_" como resposta.

## Expandindo o Conhecimento

Para quem deseja se aprofundar, aqui estão algumas referências que recomendo fortemente:

- O curso [C++ 2D Game Engine Development], da Pikuma, é onde tudo isso começou. Recomendo para quem quer entender uma engine por dentro.

- O capítulo [Data Locality], do livro _Game Programming Patterns_, explica por que a ordem dos dados na memória importa tanto. Se a parte das linhas de cache despertou a sua curiosidade, comece por ele.

- A série [ECS back and forth], do autor do EnTT, detalha os _sparse sets_ e os grupos, com bem mais profundidade do que consegui trazer aqui.

- A página do [Craig Reynolds][Boids], criador dos Boids, é uma viagem no tempo que vale o clique.

Vida longa e próspera 🖖

[//]: (Externals)
[rente]: https://github.com/zschzen/2D-Game-Engine
[rhio]: /projects/rhio
[C++ 2D Game Engine Development]: https://pikuma.com/courses/cpp-2d-game-engine-development
[introdução aos motores de física]: /posts/introducao-motor-fisica
[Jogo da Vida]: /posts/jogo-da-vida
[Dinâmica Newtoniana]: /posts/dinamica-newtoniana
[Boids]: https://www.red3d.com/cwr/boids/
[Lei de Amdahl]: https://pt.wikipedia.org/wiki/Lei_de_Amdahl
[Data Locality]: https://gameprogrammingpatterns.com/data-locality.html
[ECS back and forth]: https://skypjack.github.io/2019-03-07-ecs-baf-part-2/
[//]: (EOF)
