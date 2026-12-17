---
title: Caçando gargalos com 20 mil boids
subtitle: Do ECS de um curso a um frame de 0,81 ms, medindo uma mudança por vez.
date: 2026-12-15T21:00:00Z
lang: pt
duration: 15min
type: post
tags: [performance, simulation, c, gamedev]
---

<p><img src="/assets/img/posts/boids/header.jpg" animated="/masters/boids/header.mp4" width="980" height="400" alt="Bando de 20 mil boids coloridos pela direção do movimento"></p>

Já escrevi por aqui que o que mais amo no que faço é ser curioso, e que "_porque sim_" não explica nada. Pois bem: dizer que um jogo é rápido só porque usa um **Entity Component System** é um "_porque sim_" com nome mais ~_chique_~.

Para quem não conhece, o ECS é uma forma de organizar um jogo em três partes: as **entidades**, que são apenas identificadores; os **componentes**, que guardam os dados, como posição e velocidade; e os **sistemas**, que percorrem esses dados e fazem algo com eles.

Ele tem fama de ser rápido, e de fato pode ser, mas a fama não conta de onde vem essa velocidade. Como tenho uma engine de estudos construída em volta de um, a [rente], decidi descobrir por conta própria onde ela gastava o tempo.

Lembro, ainda, que este não é um tutorial sobre ECS, e tampouco um trabalho formal. Longe disso. Sou um estudante de desenvolvimento de jogos aprendendo engenharia de performance, com um punhado de números como guia.

## De onde isso veio

A rente nasceu do curso [C++ 2D Game Engine Development], da Pikuma, a mesma casa do curso de física que recomendei na [introdução aos motores de física]. Nele, construímos um ECS do zero, com um jogo funcionando no final. Terminado o curso, reescrevi o ECS em `C++20`, agora com as minhas próprias decisões (e os meus próprios erros), e passei a desenhar com a [rhio], minha biblioteca de renderização.

Faltava, porém, algo que colocasse tudo isso para suar, já que um ECS que move meia dúzia de objetos será rápido de qualquer jeito. Escolhi, então, os [Boids], a simulação clássica de bando, em que cada indivíduo olha para os vizinhos e decide para onde ir com base em apenas três regras:

- **Separação**: não esbarrar em quem está perto demais
- **Alinhamento**: seguir na mesma direção dos vizinhos
- **Coesão**: não se afastar do grupo

Ninguém comanda o bando, e ainda assim ele se comporta como um. É o mesmo encanto do [Jogo da Vida], em que regras simples determinam comportamentos complexos. Para um ECS, é também um ótimo teste de estresse: são 20 mil entidades, fugindo de três predadores, e todas elas são lidas e escritas a cada quadro.

## Metodologia

Antes de otimizar, precisei de uma forma de medir em que eu pudesse confiar. Um programa devolve sempre o mesmo resultado, mas nunca no mesmo tempo, pois a frequência do processador sobe e desce, a temperatura muda e o sistema interrompe para cuidar de outra coisa. Sem algum cuidado, é fácil comemorar uma melhoria que era apenas sorte. Por isso, tomei por base o livro [Performance Analysis and Tuning on Modern CPUs], de Denis Bakhvalov, e medi tudo na mesma máquina, com exceção do iPad, lá no final:

| Item        | Configuração                                      |
| ----------- | ------------------------------------------------- |
| Processador | Intel i7-6700, 4 núcleos e 8 threads              |
| Frequência  | Modo desempenho, com o turbo ligado               |
| Placa       | AMD RX 480, com Vulkan                            |
| Sistema     | Linux 6.18                                        |
| rente       | C++20, GCC com `-O3`                              |
| Unity       | Unity 6, com DOTS e Burst, em um executável final |

Cada versão da simulação foi executada **10 vezes**, sempre em um processo novo. Em cada execução, descarto os 120 primeiros quadros, em que a memória e os caches ainda estão frios, e meço os 600 seguintes, sem jogar nenhum fora. Entre uma execução e outra há uma pausa de 3 segundos, e a ordem é embaralhada. Isso porque, se eu medisse sempre a versão antiga primeiro, com o processador frio, e a nova por último, com ele quente, acabaria culpando o código por um problema de temperatura.

Os tempos de frame e de simulação que apresento são médias. Como a média esconde os engasgos, e quem joga percebe justamente eles, trago em alguns momentos também o **p99**, que é o tempo que 99% dos quadros não ultrapassam. Entre as 10 repetições, o desvio padrão ficou abaixo de 6%, com uma única exceção, da qual falo mais adiante.

### Uso de IA

Usei IA para automatizar boa parte desse processo: a montagem do _testbed_, a execução dos testes e a plotagem dos gráficos. Ela também me serviu de guia em engenharia de performance num geral. Os números, por sua vez, vêm todos de execuções reais, na máquina da tabela acima.

### Limitações

Nenhuma medição é perfeita, e as minhas não fogem à regra. Tudo aqui vem de **uma máquina só** e, em outro processador, com outro cache, as proporções podem mudar. O ganho de cada otimização também depende da ordem em que ela entra, logo os valores valem para a sequência em que as apresento. Por fim, a rente e a Unity usam geradores aleatórios diferentes, e por isso os bandos são parecidos na média, mas não idênticos quadro a quadro.

## Onde está o componente?

Com o método definido, o primeiro suspeito foi o próprio ECS. Afinal, toda vez que um sistema precisa da posição de uma entidade, alguém tem que descobrir em que lugar da memória essa posição está. É uma pergunta pequena, mas, com 20 mil entidades, ela se repete dezenas de milhares de vezes a cada quadro.

Para saber quanto ela custa, peguei o laço mais simples que existe, _posição mais velocidade_, e o medi em quatro versões:

<BarChart title="Mesmo laço, quatro formas de achar o componente" subtitle="Menor é melhor. 20 mil entidades, 1 thread, i7-6700, -O3. Mediana de 5 execuções." axis="Tempo por entidade, mediana (ns)" unit=" ns" :groups="{ '': { 'ECS do curso': 36.8, 'Vetor indexado pelo id': 3.5, 'Sparse set, por entidade': 4.1, 'Sparse set, em grupo': 0.39 } }" />

_O cálculo é o mesmo nas quatro barras. O que muda é o caminho até o dado._

Vamos por partes, uma barra de cada vez.

### O mapa

No ECS do curso, cada `GetComponent` passa por um `std::unordered_map`, uma tabela que responde em que posição do vetor está o componente de cada entidade. Consultar um mapa desses não é de graça, pois é preciso calcular onde o id deveria estar, ir até lá e conferir se é ele mesmo, para só então seguir até o dado. Como são duas consultas por entidade, uma para a posição e outra para a velocidade, além de uma cópia da lista de entidades a cada `Update`, chegamos aos $36{,}8\,\text{ns}$.

Isso não é um defeito do curso. A estrutura está ali para ser entendida, e cumpre muito bem esse papel.

> [!NOTE]
> Antes de qualquer refatoração, olhe as flags de compilação. O `Makefile` do projeto do curso não liga otimização alguma e, com ele, o mesmo laço leva $279\,\text{ns}$. Um `-O3` trouxe para $36{,}8\,\text{ns}$, **sem mudar uma linha de código**.

### O vetor

Na primeira versão da rente, troquei o mapa por um vetor indexado pelo próprio id da entidade. Em outras palavras, o componente da entidade 42 mora na posição 42, e basta ir direto até ela. O custo caiu para $3{,}5\,\text{ns}$, cerca de dez vezes menos.

Essa simplicidade, entretanto, tem um preço. Se apenas a entidade 10.000 tiver um determinado componente, o vetor ainda precisa reservar espaço para todas as que vêm antes dela, e a memória fica cheia de buracos.

### O _sparse set_

Para acabar com os buracos, adotei o _sparse set_, que separa o problema em dois vetores. O primeiro guarda os componentes compactados, um ao lado do outro, enquanto o segundo funciona como o índice de um livro: você procura pelo id da entidade, e ele diz em que "_página_" o componente está.

É uma estrutura mais elegante, usada por bibliotecas renomadas como o EnTT, e eu esperava ver o número cair mais uma vez. Só que ele subiu, de $3{,}5$ para $4{,}1\,\text{ns}$. Bom... pensando com calma, faz sentido. Os dados estavam mais bem organizados, mas eu continuava pedindo um componente por vez e, agora, cada pedido ainda precisava passar pelo índice. Ou seja, eu havia arrumado a casa inteira, mas continuava entrando nela pelo caminho mais longo.

### O grupo

O ganho só apareceu quando mudei também a forma de percorrer os dados. Um _grupo_ se aproveita do _sparse set_ para manter no início dos vetores, e **na mesma ordem**, os componentes de quem tem posição _e_ velocidade. Deste modo, a primeira posição e a primeira velocidade são da mesma entidade, a segunda e a segunda também, e assim por diante. Com essa garantia, o índice deixa de ser necessário, e basta caminhar pelos dois vetores ao mesmo tempo:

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

Esse é também o tipo de laço de que o processador mais gosta. Como os dados estão em sequência, ele consegue adivinhar o que virá a seguir e buscar com antecedência, enquanto o compilador percebe que a conta é sempre a mesma e passa a fazer várias delas por instrução.

De $36{,}8$ para $0{,}39\,\text{ns}$, são mais de $90$ vezes. Com um número desses, seria fácil dar o assunto por encerrado e ir dormir contente.

## O gargalo era outro

Acontece que aquele laço faz _só_ uma soma, e um jogo faz bem mais do que isso. Faltava olhar para a simulação completa. Veja quanto custava um passo dela, em uma thread, ainda **antes** dos grupos:

| Etapa                         | Tempo                |
| ----------------------------- | -------------------- |
| Copiar os dados do ECS        | $0{,}11\,\text{ms}$  |
| **Calcular com os vizinhos**  | $10{,}16\,\text{ms}$ |
| Escrever o resultado de volta | $0{,}36\,\text{ms}$  |

Como leitor atento, você certamente notou o problema. Somando a ida e a volta dos dados, o ECS respondia por menos de $0{,}5\,\text{ms}$, e todo o restante era gasto pelos boids, calculando o que fazer em relação aos vizinhos.

Imagine uma viagem de dez horas em que você passa meia hora parado em um pedágio. Eliminar o pedágio é ótimo, mas você ainda tem nove horas e meia de estrada pela frente. Essa é a ideia por trás da [Lei de Amdahl]: **o ganho total é limitado pela parte que você não melhorou**. Matematicamente, podemos expressá-la assim:

$$ S = \frac{1}{(1 - p) + \frac{p}{s}} $$

Onde:

- $S$ é quantas vezes o todo fica mais rápido
- $p$ é a fração do tempo que a melhoria alcança
- $s$ é quantas vezes essa parte fica mais rápida

No nosso caso, $p \approx 0{,}045$. Mesmo que eu tornasse o ECS _infinitamente_ rápido, com $s \to \infty$, o passo inteiro ficaria apenas $1{,}05$ vez mais rápido. As minhas $90$ vezes, tão bonitas no gráfico, mal apareceriam na tela.

### Quem está perto de mim?

O tempo estava, na verdade, na pergunta que cada boid faz a todo instante: "_quem está perto de mim?_".

A forma mais ingênua de respondê-la é comparar cada boid com todos os outros, o que, com 20 mil deles, daria 400 milhões de comparações por quadro. É o mesmo problema que a _broadphase_ resolve em um motor de física, e a solução também é a mesma: dividir o mundo em células. Assim, cada boid só precisa examinar a própria célula e as 8 ao redor, pois quem está além delas não tem como ser um vizinho.

Teste aí embaixo. O ponteiro faz o papel de um boid: em branco, estão os vizinhos dele; em amarelo, quem ele testou à toa. Clique para alternar entre testar **todos** e usar a **grade**:

<JoguinEmbed cart="boids/neighbours" title="Quem está perto de mim?" description="A cena segue o ponteiro." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-swap', label: 'Trocar busca' }]" :actions="{ swap_search: 'Trocar busca' }" :legend="{ '#ffffff': 'Vizinho', '#ffbe3c': 'Testado à toa', '#5c6373': 'Nem testado' }" />

_Os vizinhos são os mesmos. O que muda é quanto se paga para chegar até eles._

São 240 testes contra uns 20, e isso para **um** boid. Ainda assim, repare no amarelo que sobra na grade: mais da metade dos testes continua não dando em nada. A rente já usava essa grade desde o começo, logo era dali para a frente que eu precisava melhorar.

## Uma mudança por vez

Foram sete mudanças ao todo. Para saber quanto cada uma rendeu, compilei oito versões da rente, sendo a primeira o ponto de partida e cada uma das seguintes a anterior com **uma única mudança** a mais. Depois, medi todas na mesma rodada:

<BarChart title="O frame da rente, uma mudança por vez" subtitle="Menor é melhor. 20 mil boids, i7-6700, 8 threads, Vulkan. Média de 10 execuções." axis="Tempo médio do frame (ms)" unit=" ms" :groups="{ '': { 'Ponto de partida': 2.65, '+ grupos': 2.34, '+ lista por célula': 2.23, '+ grade paralela': 2.05, '+ AVX2': 1.07, '+ cópia em bloco': 1.03, '+ reordenação': 0.94, '+ direção no shader': 0.81 } }" />

No gráfico, o frame vai de $2{,}65$ para $0{,}81\,\text{ms}$ com as 8 threads. Vale olhar também para o que acontece com uma thread só, pois nem toda mudança se comporta igual nos dois casos. Aqui está quantas vezes o frame ficou mais rápido a cada passo:

| Mudança           | 1 thread       | 8 threads      |
| ----------------- | -------------- | -------------- |
| Grupos            | $1{,}06\times$ | $1{,}13\times$ |
| Lista por célula  | $1{,}17\times$ | $1{,}05\times$ |
| Grade paralela    | $1{,}00\times$ | $1{,}09\times$ |
| **AVX2**          | $2{,}46\times$ | $1{,}91\times$ |
| Cópia em bloco    | $1{,}11\times$ | $1{,}04\times$ |
| Reordenação       | $1{,}09\times$ | $1{,}09\times$ |
| Direção no shader | $1{,}11\times$ | $1{,}16\times$ |
| **Todas juntas**  | $4{,}1\times$  | $3{,}3\times$  |

Os ganhos de 4% e 5% são pequenos a ponto de ficarem próximos do ruído, e a reordenação, com 8 threads, é a exceção que mencionei na metodologia, com um desvio de 7,7%. Em uma thread, porém, as três aparecem com folga.

### Trabalhar no lugar

Os **grupos** são os mesmos do laço lá de cima. Com eles, a simulação passou a ler e escrever os componentes diretamente onde estão, sem copiá-los para vetores temporários e depois trazê-los de volta. Em uma thread, o ganho foi modesto, como a Lei de Amdahl já avisava.

A **grade paralela** segue um raciocínio parecido. A cada quadro é preciso distribuir os boids pelas células, e essa tarefa ficava com uma única thread enquanto as outras esperavam. Agora, todas participam. Com uma thread só, é claro, não há com quem dividir, e por isso a tabela mostra exatamente $1{,}00\times$.

### Perguntar uma vez só

Havia também um desperdício fácil de deixar passar: boids da mesma célula têm **exatamente as mesmas células vizinhas**, mas cada um deles refazia a busca do zero, como se fosse o primeiro a perguntar. É como se, em uma mesa de restaurante, cada pessoa chamasse o garçom para pedir o mesmo cardápio. Basta que ele traga um, e todos da mesa leem juntos. Foi o que fiz ao montar a lista de candidatos **uma vez por célula**.

Sozinha, essa lista rende pouco, mas é ela que abre caminho para o maior ganho de todos. Com os candidatos em sequência na memória, pude reescrever a busca com **AVX2**, um conjunto de instruções que opera sobre 8 números ao mesmo tempo. Em vez de perguntar "_este está perto?_" a um candidato por vez, o processador faz a pergunta a 8 deles em uma única instrução.

Repare, no entanto, que processar 8 por vez não deixou nada 8 vezes mais rápido. Em uma thread, o cálculo dos vizinhos ficou $3$ vezes mais rápido, porque o teste de distância é apenas uma parte do trabalho: ainda é preciso juntar os candidatos, descartar quem está longe e somar a contribuição de quem sobrou. É a Lei de Amdahl outra vez, agora dentro de uma única etapa.

Juntar os candidatos, aliás, também dava para melhorar. Eu copiava as 9 células ao redor uma a uma, só que a grade guarda as células de uma mesma linha em sequência na memória. Logo, três células lado a lado na tela são também um único bloco na memória, que dá para copiar de uma vez com `memcpy`. Essa é a **cópia em bloco** da tabela: em vez de nove cópias pequenas, três um pouco maiores.

### Arrumar a memória

A **reordenação** é a minha favorita. Os boids nascem em uma ordem e se espalham pelo mundo, mas na memória continuam na ordem em que nasceram. Com o tempo, quem é vizinho na tela acaba ficando distante na memória.

E por que isso importa? Porque o processador é muito mais rápido do que a memória, e passa boa parte do tempo esperando por ela. Para amenizar essa espera, ele nunca busca um dado sozinho: traz logo um bloco inteiro, chamado de **linha de cache**, apostando que você vai precisar do que está ao lado. Se os vizinhos estão juntos, a aposta se paga. Se estão espalhados, cada um deles pode custar uma nova viagem.

A solução foi, a cada 30 quadros, colocar todos de volta na ordem das células. Não é preciso fazer isso sempre, pois um bando não se desfaz de um quadro para o outro. No exemplo abaixo, a barra de baixo é a memória, e cada bloco é uma linha de cache. Clique para reordenar e, depois, só observe a bagunça voltar:

<JoguinEmbed cart="boids/memory" title="Onde eles estão na memória?" description="A cena segue o ponteiro." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-sort-ascending', label: 'Reordenar' }]" :actions="{ reorder: 'Reordenar' }" :legend="{ '#ffffff': 'Vizinho', '#ffbe3c': 'Testado à toa', '#78581c': 'Linha lida', '#5c6373': 'Nem testado' }" />

_O processador lê a linha inteira, com 8 posições. Quanto menos linhas, menos espera._

> [!NOTE]
> Reordenar muda um pouco a simulação. Cada boid considera no máximo 32 vizinhos e, com outra ordem, os 32 primeiros podem ser outros. Para um bando, aceitei a troca. Para uma simulação que precise se repetir com exatidão, eu pensaria duas vezes.

> [!TIP]
> Os dois exemplos rodam no **JOGUIN**, um console de mentirinha que estou escrevendo. Abra o **Código** do primeiro, mude `BOIDS` para 480 e clique em **Compilar**: o C é compilado aí mesmo, no seu navegador. Na primeira vez, ele baixa uns 100 MB de compilador, então evite fazer isso no plano de dados.

### Não calcular o que já se sabe

A última mudança é quase uma confissão. Para desenhar cada boid apontando para onde ele vai, eu calculava o ângulo com um `atan2`, uma função relativamente cara, 20 mil vezes por quadro. Tudo isso só para girar um triângulo.

Acontece que a velocidade é um vetor e, como vimos na [Dinâmica Newtoniana], um vetor já carrega a sua direção. O ângulo era uma volta desnecessária. Agora, envio a velocidade como está, e o vertex shader se vira com ela na placa de vídeo.

## Comparando com gente grande

Um número sozinho diz pouco. $0{,}81\,\text{ms}$ é bom? Comparado a quê? Para ter uma referência, fiz a mesma simulação na Unity 6, com **DOTS**, que é o ECS dela, e **Burst**, o compilador que transforma C# em código nativo bastante otimizado.

Para que a comparação fosse justa, prezei por deixar as duas em pé de igualdade. O algoritmo é o mesmo, com a mesma grade, a mesma lista por célula, a mesma busca em AVX2 e a mesma reordenação, dividido entre 8 threads. A renderização também é a mesma: as duas usam Vulkan e desenham o bando inteiro em uma única chamada, com a direção calculada no shader.

<BarChart title="rente e Unity, mesma simulação e mesmo desenho" subtitle="Menor é melhor. 20 mil boids, i7-6700, 8 threads, Vulkan. Média de 10 execuções." axis="Tempo (ms)" unit=" ms" :groups="{ 'Só a simulação': { 'Unity': 0.81, 'rente': 0.65 }, 'Frame inteiro': { 'Unity': 1.38, 'rente': 0.81 }, 'p99 do frame': { 'Unity': 2.21, 'rente': 1.11 } }" />

<video controls muted loop playsinline preload="none" poster="/assets/img/posts/boids/lado-a-lado.jpg" src="/assets/img/posts/boids/lado-a-lado.mp4" aria-label="Unity 6 à esquerda e rente à direita, cada uma simulando 20 mil boids"></video>

_Unity à esquerda, rente à direita. A gravação de tela pesa um pouco nas duas._

Olhando só para a simulação, a rente é $1{,}2$ vez mais rápida, uma diferença pequena. O Burst entrega o que promete, e as duas aproveitam as threads da mesma forma, acelerando $3{,}8$ vezes de uma para oito.

No frame inteiro, a distância sobe para $1{,}7$ vez, e cerca de $70\%$ dela está fora da simulação, no que cada engine faz em volta dela a cada quadro. Esse resultado pede cuidado: a Unity é uma engine completa, com tudo o que um jogo de verdade precisa, e paga por isso mesmo quando a cena é simples. A rente não faz quase nada, e por isso quase nada paga.

## E num iPad de 2011?

Por curiosidade, rodei os mesmos 20 mil boids em um iPad 2, com duas threads e OpenGL ES 2.0. É um aparelho de 2011, com um processador de dois núcleos a 1 GHz, muito distante do meu computador, e ainda assim o frame sai em $34\,\text{ms}$, ou 29 FPS.

Ali, $86\%$ do tempo ainda é a conta dos vizinhos, feita um a um, pois o AVX2 só existe em processadores x86, e o do iPad é um ARM. O equivalente por lá se chama **NEON**, e ainda não escrevi essa versão. O próximo gargalo, portanto, já tem nome e endereço.

## Conclusão

Parei em $0{,}81\,\text{ms}$, embora sempre haja mais o que tirar. Um jogo a 60 FPS tem $16{,}7\,\text{ms}$ por quadro, e a simulação já ocupa uma fatia bem pequena disso. Daqui em diante, cada ganho custa mais do que devolve, e esse tempo seria mais bem gasto em outra coisa, como em um jogo de fato. Saber parar também faz parte da otimização.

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

O ECS, meu primeiro suspeito, respondia por menos de $5\%$ do tempo, e o _sparse set_, que deveria melhorar tudo, piorou antes de melhorar. As duas apostas pareciam fazer sentido na minha cabeça e, sem medir, eu teria acreditado em ambas. Por isso, se você levar uma única coisa deste post, que seja esta: antes de perguntar como deixar algo mais rápido, pergunte **onde o tempo está sendo gasto**.

## Expandindo o Conhecimento

Para quem deseja se aprofundar, aqui estão algumas referências que recomendo fortemente:

- O curso [C++ 2D Game Engine Development], da Pikuma, é onde tudo isso começou. Recomendo para quem quer entender uma engine por dentro.

- O livro [Performance Analysis and Tuning on Modern CPUs], de Denis Bakhvalov, guiou a seção de metodologia e vai muito além dela. O PDF é gratuito, e o segundo capítulo já muda a forma de olhar para um benchmark.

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
[Performance Analysis and Tuning on Modern CPUs]: https://github.com/dendibakh/perf-book
[Data Locality]: https://gameprogrammingpatterns.com/data-locality.html
[ECS back and forth]: https://skypjack.github.io/2019-03-07-ecs-baf-part-2/
[//]: (EOF)
