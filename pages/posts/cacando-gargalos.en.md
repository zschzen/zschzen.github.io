---
title: Hunting bottlenecks with 20,000 boids
subtitle: From a course's ECS to a 0.81 ms frame, with measurements, wrong bets and a few stumbles along the way.
date: 2026-12-15T21:00:00Z
lang: en
duration: 22min
type: post
tags: [performance, simulation, c, gamedev]
---

<p><img src="/assets/img/posts/boids/header.jpg" animated="/masters/boids/header.mp4" width="980" height="400" alt="Flock of 20,000 boids coloured by the direction they move in"></p>

"_Because it's an ECS_" is not an answer. I have written here before that what I love most about what I do is being curious, and that "_just because_" explains nothing. Well then: saying that something is fast only because it uses an **Entity Component System** is a "_just because_" with a ~_fancier_~ name.

For those who don't know it, an ECS is a way of organising a game in three parts: the **entities**, which are just identifiers; the **components**, which hold the data, such as position and velocity; and the **systems**, which go through that data and do something with it. It has a reputation for being fast, and it can indeed be. What the reputation doesn't tell is _where_ that speed comes from, nor what happens when it doesn't come.

I have an engine I use for studying, [rente], and I wanted to find out where it was spending its time. This post is about that: **how I looked for the bottlenecks, what I changed, what went wrong and when I decided to stop**.

Bear in mind, too, that this is not a tutorial on ECS, nor is it a formal paper. Far from it. I'm a game development student learning performance engineering, with a handful of numbers as my guide.

## Where this came from

rente was born from Pikuma's course [C++ 2D Game Engine Development]. It's the same school behind the physics course I recommended in the [introduction to physics engines] (in Portuguese), and the teaching is just as clear and approachable. In it, we build an ECS from scratch, with entities, components, systems and a working game at the end.

Once the course was over, I rewrote the ECS in `C++20`, now with my own decisions (and my own mistakes). To draw, I used [rhio], my rendering library.

What was missing, though, was something to make it all sweat. An ECS that moves half a dozen objects will be fast no matter what, and doesn't teach much. So I picked [Boids], the classic flocking simulation. In it, each individual looks at its neighbours and decides where to go, based on just three rules:

- **Separation**: don't bump into whoever is too close
- **Alignment**: head in the same direction as the neighbours
- **Cohesion**: don't stray from the group

Nobody commands the flock, and yet it behaves like one. It's the same charm as the [Game of Life] (in Portuguese), where simple rules give rise to complex behaviour. For an ECS, it's also a great stress test: that's 20,000 entities, all of them read and written on every frame.

## Methodology

Before optimising, I needed a way of measuring that I could trust. It may sound like a detail, but it isn't: a computer is never doing just one thing, and the same program, run twice, will hardly take the same time. Without some care, it's easy to celebrate an improvement that was nothing but luck.

That's why, before any chart, I'm leaving here how each number in this post was obtained.

### Environment

All the measurements, except for the iPad ones at the very end, came from the same machine:

| Item      | Setup                                               |
| --------- | --------------------------------------------------- |
| Processor | Intel i7-6700, 4 cores, 8 threads, performance mode |
| Graphics  | AMD RX 480, with Vulkan                             |
| System    | Linux 6.18                                          |
| rente     | C++20, GCC with `-O3`                               |
| Unity     | Unity 6, with DOTS and Burst, as a final build      |

Unity was measured outside the editor, and with the editor closed. The editor uses processing time of its own, and that would end up in the bill.

### Scenario

The simulation is the same in every run: 20,000 boids in a world of 320 by 180 units, with a view radius of 4 units and, at most, 32 neighbours considered per boid. The seed of the random generator is fixed, so the flock of a given program is always born the same. In the second round, three predators come into play, and I'll point out when that happens.

The time step is fixed too, at $\tfrac{1}{60}\,\text{s}$. This way, every run simulates the same amount of time, regardless of how fast the machine is. Vertical sync, in turn, stays off, or the monitor would be the one setting the pace.

### Procedure

For the full simulation, every configuration followed the same script:

1. Start a **new process**, so that nothing from the previous run gets reused
2. Discard the **first 120 frames**, as the first moments of a program don't represent the rest of it
3. Measure the next **600 frames**, keeping the times in memory and writing to disk only at the end
4. Wait 3 seconds and move on to the next run, in **shuffled order**
5. Repeat it all **3 to 5 times**

The shuffled order may look like overkill. But imagine that I always measured the old version first and the new one last: if the processor heated up along the tests, the new one would always be at a disadvantage, and I'd blame the code for a temperature problem. With shuffling, this kind of interference spreads over all the versions.

The isolated ECS test, which comes right after this, is too short for that script. There, each version ran 5 times, with 20 warm-up rounds and 200 measured ones per run.

### Metrics

There are three of them, and it pays not to mix them up:

- **Time per entity**, in nanoseconds: the cost of an ECS loop divided by the number of entities. I use the **median**, which doesn't flinch when the system interrupts a round or two
- **Simulation time**, in milliseconds: one full step of the boids, without the drawing
- **Frame time**, in milliseconds: the interval between one frame and the next, with everything included. I use the **mean**, because here the slow frames count too

When I say that something got "_$2$ times faster_", that's the old time divided by the new one.

> [!TIP]
> Prefer **milliseconds** to FPS. Going from 30 to 60 FPS saves $16.7\,\text{ms}$ per frame. Going from 1000 to 1030 saves just $0.03\,\text{ms}$. Both are "_30 more FPS_", but one of them changes the experience of whoever is playing, and the other goes unnoticed.

### Limitations

No measurement is perfect, and mine are no exception:

- It's **a single machine**. On another processor, with another cache, the proportions may change
- rente and Unity start from the same seed, but use different random generators. The flocks are alike on average, not identical frame by frame
- The measurements were made in rounds, as the code evolved, and each round has its own starting point. That's why I don't compare the milliseconds of one with those of another
- The smaller ideas were first tested in a **prototype**, outside the engine. It serves to tell which ones are worth it, not how much they yield in the real application

## Where is the component?

With the method settled, the first suspect was the ECS itself. After all, every time a system needs the position of an entity, someone has to find out where in memory that position is. It's a small question, but, with 20,000 entities, it gets asked tens of thousands of times on every frame.

For this post, I isolated that question. I took the simplest loop there is, _position plus velocity_, and measured how much it costs per entity in four versions:

<BarChart title="Same loop, four ways to find the component" subtitle="Lower is better. 20,000 entities, 1 thread, i7-6700, -O3." axis="Time per entity, median (ns)" unit=" ns" :groups="{ '': { 'Course ECS': 36.8, 'Vector indexed by id': 3.5, 'Sparse set, per entity': 4.1, 'Sparse set, as a group': 0.39 } }" />

_The maths is the same in all four bars. What changes is the path to the data._

Let's take it in parts, one bar at a time.

### The map

In the course's ECS, each `GetComponent` goes through a `std::unordered_map`, a table that answers at which position of the vector each entity's component is:

```cpp
T& Get(int entityId) {
    int index = entityIdToIndex[entityId]; // Map lookup
    return static_cast<T&>(data[index]);
}
```

Looking something up in a map like that isn't free. It has to work out where the id should be, go there, check whether that's really the one, and only then move on to the data. That's two lookups per entity, one for the position and another for the velocity, plus a copy of the entity list on every `Update`. All added up, $36.8\,\text{ns}$ per entity.

This is not a flaw of the course. The structure is there to be understood, and it plays that part very well.

> [!NOTE]
> Before any refactoring, look at the compiler flags. The `Makefile` of the course's project doesn't turn on any optimisation and, with it, the same loop takes $279\,\text{ns}$. One `-O3` brought it down to $36.8\,\text{ns}$, **without changing a line of code**.

### The vector

In the first version of rente, I replaced the map with a vector indexed by the entity's own id. In other words, the component of entity 42 lives at position 42, and there's nothing to look up: just go straight to it. The cost dropped to $3.5\,\text{ns}$, about ten times less.

That simplicity, however, has a price. If only entity 10,000 has a given component, the vector still has to set aside room for all the ones before it. Memory ends up full of holes, and going through it means going through those empty places too.

### The _sparse set_

To get rid of the holes, I adopted the _sparse set_. The idea is to split the problem into two vectors. The first keeps the components packed, side by side, with no room to spare. The second works like the index of a book: you look for the entity's id, and it tells you which "_page_" the component is on.

It's a more elegant structure, used by renowned libraries such as EnTT, and you'd expect to see the number drop once more. Only it went up: the same loop went from $3.5$ to $4.1\,\text{ns}$. **It got worse**.

Well... thinking it over, it makes sense. The data was better organised, but I was still asking for one component at a time, entity by entity. And now, on every request, I had to go through the index before getting to the data. That is, I had tidied up the whole house, but I was still going in by the longest way.

### The group

The gain only showed up when I changed **the way of going through the data**, and not just the way of storing it. A _group_ builds on the _sparse set_ to keep at the start of the vectors, and **in the same order**, the components of whoever has a position _and_ a velocity. This way, the first position and the first velocity belong to the same entity, so do the second and the second, and so on.

With that guarantee, the index is no longer needed, and all it takes is walking both vectors at once:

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

This is also the kind of loop the processor likes best. The data is in sequence, so it can guess what comes next and fetch it ahead of time. The compiler, for its part, notices that the maths is always the same and starts doing several of them per instruction.

From $36.8$ to $0.39\,\text{ns}$: more than $90$ times faster. With a number like that, it would be easy to call it a day and go to bed happy.

## The bottleneck was elsewhere

It so happens that that loop does _just_ a sum, and a game does quite a bit more than that. It was time to look at the full simulation. See how much one step of it cost, on one thread, still **before** the groups:

| Stage                        | Time              |
| ---------------------------- | ----------------- |
| Copy the data out of the ECS | $0.12\,\text{ms}$ |
| **Compute the neighbours**   | $8.87\,\text{ms}$ |
| Write the result back        | $0.37\,\text{ms}$ |

As an attentive reader, you have surely spotted the problem. Out of $9.36\,\text{ms}$, the ECS accounted for about $0.5\,\text{ms}$, adding up the data's trip there and back. All the rest was spent by the boids, working out what to do about their neighbours. Even if I made the ECS _infinitely_ fast, the simulation would still take almost $8.9\,\text{ms}$.

Picture a ten-hour trip in which you spend half an hour stuck at a toll booth. Getting rid of the toll is great, but you still have nine and a half hours of road ahead. That's the idea behind [Amdahl's Law]: **the total gain is limited by the part you didn't improve**.

Mathematically, we can put it like this:

$$ S = \frac{1}{(1 - p) + \frac{p}{s}} $$

Where:

- $S$ is how many times faster the whole gets
- $p$ is the fraction of the time that the improvement reaches
- $s$ is how many times faster that part gets

In our case, the ECS took $0.49$ of the $9.36\,\text{ms}$, or $p \approx 0.05$. Even with $s \to \infty$, the whole step would be only $1.06$ times faster. My $90$ times, so pretty on the chart, would barely show on the screen.

### Who is near me?

The time was actually in the question that each boid asks at every moment: "_who is near me?_".

The most naive way to answer it is to compare each boid with all the others. With 20,000 of them, that would be 20,000 \* 20,000 = 400 million comparisons per frame, which is unfeasible. It's the same problem the _broadphase_ solves in a physics engine, and the solution is also the same: split the world into cells. That way, each boid only has to examine its own cell and the 8 around it, since whoever is beyond them can't possibly be a neighbour.

Try it right below. The pointer plays the part of a boid: in white are its neighbours; in yellow, the ones it tested for nothing. Click to switch between testing **all** of them and using the **grid**:

<JoguinEmbed cart="boids/neighbours" title="Who is near me?" description="The scene follows the pointer." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-swap', label: 'Switch search' }]" :actions="{ swap_search: 'Switch search' }" :legend="{ '#ffffff': 'Neighbour', '#ffbe3c': 'Tested for nothing', '#5c6373': 'Not tested' }" />

_The neighbours are the same. What changes is how much you pay to get to them._

That's 240 tests against some 20, and that's for **one** boid. Even so, notice the yellow left over in the grid: more than half of the tests still lead nowhere.

### Asking only once

rente had been using that grid from the start. The waste was in a detail that's easy to miss: boids in the same cell have **exactly the same neighbouring cells**. Even so, each of them redid the search from scratch, as if it were the first to ask.

It's as if, at a restaurant table, each person called the waiter to ask for the same menu. It's enough for them to bring one, and everybody at the table reads it together. That's what I did: I started building the list of candidates **once per cell**, and all of its boids check the same list.

That list brought a second benefit. With the candidates in sequence in memory, I could rewrite the search with **AVX2**, a set of instructions that works on 8 numbers at the same time. Instead of asking "_is this one near?_" to one candidate at a time, the processor puts the question to 8 of them in a single instruction.

Here's the effect on the full frame, now with all 8 threads:

<BarChart title="rente's frame, stage by stage" subtitle="Lower is better. 20,000 boids, i7-6700, 8 threads, Vulkan." axis="Mean frame time (ms)" unit=" ms" :groups="{ '1st round: no predators': { 'Starting point': 2.41, 'Groups + cells': 1.75, '+ AVX2': 1.01 }, '2nd round: with 3 predators': { 'Starting point': 1.04, '+ copy, order and shader': 0.81 } }" />

_The two rounds can't be compared directly: in the second, the predators made the simulation heavier._

In the first round, the frame went from $2.41$ to $1.01\,\text{ms}$. However, I have a confession to make about the second bar.

> [!WARNING]
> The groups and the per-cell search went in together, so I can't tell how much each of them yielded. It was a mistake of method. **One change at a time**, or the number doesn't answer your question.

Notice also that processing 8 at a time didn't make anything 8 times faster. The neighbours stage, on one thread, got $2.9$ times faster. That's because the distance test is only part of the work: you still have to gather the candidates, discard the ones that are far and add up the contribution of the ones left. It's Amdahl's Law again, now inside a single stage.

## The small changes

After that, I added three predators, from which the boids flee, measured everything again and set off on a second round. The big wastes were already gone, and what remained were the smaller ideas, the kind that yields a little here and a little there.

This time, lesson learned, I tested each one **separately**, in a prototype outside the engine:

| Idea                                              | 1 thread     | 8 threads    |
| ------------------------------------------------- | ------------ | ------------ |
| Copy 3 neighbouring cells in one go               | $1.15\times$ | $1.10\times$ |
| Reorder the boids in memory every 30 frames       | $1.09\times$ | $1.18\times$ |
| Compute the heading in the shader, not on the CPU | $1.05\times$ | $1.09\times$ |
| Cells with half the height                        | nothing      | nothing      |

The last row is there on purpose. Shorter cells should cover a smaller area and, therefore, bring in fewer useless candidates. On paper, it made sense, but the measurement showed no gain at all, and the idea was left out. The other three deserve an explanation.

### Copying three by three

The first came from looking at what was already there. To build the list of candidates, I was copying the 9 surrounding cells, one by one. But the grid keeps the cells of a same row in sequence in memory. So three cells side by side on the screen are also a single block in memory, which can be copied in one go with `memcpy`. Instead of nine small copies, I do three slightly bigger ones.

### Tidying up the memory

The second is my favourite. The boids are born in one order and spread around the world, but in memory they stay in the order they were born. Over time, neighbours on the screen end up far apart in memory.

And why does that matter? Because the processor is much faster than memory, and spends a good deal of its time waiting for it. To ease that wait, it never fetches a piece of data alone: it brings a whole block at once, called a **cache line**, betting that you'll need what's next to it. If the neighbours are together, the bet pays off. If they're scattered, each one of them costs another trip.

The solution was, every 30 frames, to put everyone back in the order of the cells. There's no need to do it all the time, since a flock doesn't fall apart from one frame to the next.

It's the same search as in the previous example, but now the bar at the bottom is the **memory**, and each block is a cache line. Click to reorder and then just watch the mess come back:

<JoguinEmbed cart="boids/memory" title="Where are they in memory?" description="The scene follows the pointer." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-sort-ascending', label: 'Reorder' }]" :actions="{ reorder: 'Reorder' }" :legend="{ '#ffffff': 'Neighbour', '#ffbe3c': 'Tested for nothing', '#78581c': 'Line read', '#5c6373': 'Not tested' }" />

_The processor doesn't read one boid at a time, but the whole line, with 8 positions. The fewer the lines, the shorter the wait._

> [!NOTE]
> Reordering changes the simulation a little. Each boid considers at most 32 neighbours and, in another order, the first 32 may be others. For a flock, I took the trade. For a simulation that has to repeat itself exactly, I'd think twice.

> [!TIP]
> Both examples run on **JOGUIN**, a make-believe console I'm writing. Open the **Code** of the first one, change `BOIDS` to 480 and click **Compile**: the C is compiled right there, in your browser. The first time, the button says **Download compiler**: it's some 100 MB, so avoid doing it on mobile data. And, if you want to take the result with you, the **HTML** button exports the example as a single file, which runs offline.

### Not computing what's already known

The third, then, is almost a confession. To draw each boid pointing where it's going, I was computing the angle with an `atan2`, a relatively expensive function, 20,000 times per frame. All that just to rotate a triangle.

It turns out that velocity is a vector and, as we saw in [Newtonian Dynamics] (in Portuguese), a vector already carries its own direction. The angle was an unnecessary detour. Now I send the velocity as it is, and the vertex shader deals with it on the graphics card.

---

In the prototype, the three together yielded $1.48\times$ with 8 threads. In the real application, which has other things to do, the simulation got $1.37\times$ faster, and the whole frame went from $1.04$ to **$0.81\,\text{ms}$**.

## Comparing with the big ones

A number alone says little. Is $0.81\,\text{ms}$ good? Compared to what? To have a reference, I made the same simulation in Unity 6, with **DOTS**, which is its ECS, and **Burst**, the compiler that turns C# into heavily optimised native code. The first comparison was wonderful: rente **$4.1$ times** faster!

Well... when a study project beats an engine of that size by that margin, the most likely thing is that the comparison is wrong. So I went looking for what was different between the two, and with each difference fixed the advantage changed:

<BarChart title="How many times shorter rente's frame is" subtitle="Above 1x, rente is faster. 20,000 boids, i7-6700, 8 threads, Vulkan." axis="Unity's mean frame ÷ rente's mean frame" :reference="{ value: 1, label: 'tie' }" unit="x" :groups="{ '': { 'First comparison': 4.1, 'Same AVX2 in Unity': 2.5, 'Same drawing': 1.9, 'Same 3 optimisations': 2.2, 'My mistake fixed': 1.7 } }" />

_Except for the three optimisations, which went into both sides, I only touched the Unity project._

1. **The algorithm wasn't the same.** Only rente had the AVX2 search, that is, I was comparing my best code with my simplest code. I took the same search to Burst and turned off in Unity effects that rente doesn't even have. The advantage dropped to $2.5\times$.

2. **The drawing wasn't the same.** Unity was using Entities Graphics, made for complete 3D scenes, with different meshes, materials and cameras. rente, on the other hand, drew everything in a single call. For 20,000 identical triangles, the former is too much work. With the same drawing on both sides, $1.9\times$.

3. **The new optimisations had to go into both sides.** If they're good for rente, they should be good for Unity too. Only the gap widened, to $2.2\times$, and that made me suspicious: if the algorithm was the same, why was Unity getting less out of it?

4. **The mistake was mine.** In the Unity code, I was creating a temporary buffer for each one of the 3,600 cells, on every frame. It was like buying a new notebook for every note. I started reusing one per batch, and the difference settled at $1.7\times$.

<video controls muted loop playsinline preload="none" poster="/assets/img/posts/boids/lado-a-lado.jpg" src="/assets/img/posts/boids/lado-a-lado.mp4" aria-label="Unity 6 on the left and rente on the right, each simulating 20,000 boids"></video>

_Unity on the left, rente on the right. The screen recording weighs a little on both._

The final score was $0.81\,\text{ms}$ against $1.38\,\text{ms}$ per frame. But that number also calls for care. Looking **only at the simulation**, the difference is much smaller: $0.66$ against $0.81\,\text{ms}$, or $1.2\times$. In other words, Burst delivers what it promises.

About $75\%$ of the advantage is outside the simulation, in what each engine does around it on every frame. Unity is a complete engine, with everything a real game needs, and it pays for that even when the scene is simple. rente does next to nothing, and that's why it pays next to nothing.

Along the way, I lost $2.4$ "_times_" of advantage. In return, I got a number I believe in.

## Wrong bets

Not everything became a chart, and I find it unfair to tell only what worked. Here are some stumbles worth putting on record:

- **Fibers did no magic.** To split the work between threads, rente uses a scheduler I wrote with _fibers_, lightweight tasks that can be paused and resumed. I was betting it would shine with 8 threads. rente does speed up $3.8$ times from one to 8 threads. Unity, with its own scheduler, also $3.8$.

- **Reading the mouse was expensive.** In interactive mode, asking for the pointer's position on every frame took $0.24\,\text{ms}$, almost a third of today's frame! And, most of the time, nobody was clicking on anything. Now I only ask while some button is pressed.

- **Watching gets in the way.** While I recorded the video, the screen recorder fought the simulation for the CPU, and the numbers got worse just for being filmed. That's why the measurements in this post were made with no recording at all.

## What about a 2011 iPad?

Out of curiosity, I ran the same 20,000 boids on an iPad 2, with two threads and OpenGL ES 2.0. It's a device from 2011, with a dual-core processor at 1 GHz, a long way from my computer. The optimisations of the second round took the frame from $37$ to $34\,\text{ms}$, or 29 FPS.

There, $86\%$ of the time is still the neighbours' maths, done one by one, because AVX2 only exists on x86 processors, and the iPad's is an ARM. The equivalent over there is called **NEON**, and I haven't written that version yet. The next bottleneck, therefore, already has a name and an address.

## Conclusion

I stopped at $0.81\,\text{ms}$. Not because there's nothing left to squeeze out, as there always is. It's that a 60 FPS game has $16.7\,\text{ms}$ per frame, and the simulation already takes a pretty small slice of that. From here on, each gain costs more than it gives back, and that time would be better spent on something else, like an actual game. **Knowing when to stop is also part of optimising.**

If I could sum up the process, it would be like this:

```mermaid
graph LR
    A[Measure] --> B[Suspect]
    B --> C[Change one thing]
    C --> D[Measure again]
    D -->|Better| E[Keep]
    D -->|Worse| F[Understand why]
    E --> A
    F --> A
```

I slipped up in almost every stage of that drawing. The ECS, my first suspect, accounted for just $5\%$ of the time. The _sparse set_, which was supposed to improve everything, got worse before it got better. And my greatest victory over Unity was, for the most part, the fault of my own code.

All three stories seemed to make sense in my head and, without measuring, I would have believed every one of them. So, if you take a single thing from this post, let it be this one: before asking how to make something faster, ask **where the time is being spent**. And don't take "_because it's an ECS_" for an answer.

## Expanding your knowledge

For those who want to go deeper, here are some references I strongly recommend:

- Pikuma's course [C++ 2D Game Engine Development] is where all this started. I recommend it to anyone who wants to understand an engine from the inside.

- The chapter [Data Locality], from the book _Game Programming Patterns_, explains why the order of data in memory matters so much. If the part about cache lines sparked your curiosity, start there.

- The series [ECS back and forth], by the author of EnTT, details _sparse sets_ and groups, in far more depth than I managed to bring here.

- The page of [Craig Reynolds][Boids], creator of Boids, is a trip back in time that's worth the click.

Live long and prosper 🖖

[//]: (Externals)
[rente]: https://github.com/zschzen/2D-Game-Engine
[rhio]: /projects/rhio
[C++ 2D Game Engine Development]: https://pikuma.com/courses/cpp-2d-game-engine-development
[introduction to physics engines]: /posts/introducao-motor-fisica
[Game of Life]: /posts/jogo-da-vida
[Newtonian Dynamics]: /posts/dinamica-newtoniana
[Boids]: https://www.red3d.com/cwr/boids/
[Amdahl's Law]: https://en.wikipedia.org/wiki/Amdahl%27s_law
[Data Locality]: https://gameprogrammingpatterns.com/data-locality.html
[ECS back and forth]: https://skypjack.github.io/2019-03-07-ecs-baf-part-2/
[//]: (EOF)
