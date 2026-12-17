---
title: Hunting bottlenecks with 20,000 boids
slug: hunting-bottlenecks
subtitle: From a course's ECS to a 0.81 ms frame, measuring one change at a time.
date: 2026-12-15T21:00:00Z
lang: en
duration: 15min
type: post
tags: [performance, simulation, c, gamedev]
---

<p><img src="/assets/img/posts/boids/header.jpg" animated="/masters/boids/header.mp4" width="980" height="400" alt="Flock of 20,000 boids coloured by the direction they move in"></p>

I have written here before that what I love most about what I do is being curious, and that "_just because_" explains nothing. Well then: saying that a game is fast only because it uses an **Entity Component System** is a "_just because_" with a ~_fancier_~ name.

For those who don't know it, an ECS is a way of organising a game in three parts: the **entities**, which are just identifiers; the **components**, which hold the data, such as position and velocity; and the **systems**, which go through that data and do something with it. It has a reputation for being fast, and it can indeed be, but the reputation doesn't tell where that speed comes from. Since I have an engine I use for studying built around one, [rente], I decided to find out for myself where it was spending its time.

Bear in mind, too, that this is not a tutorial on ECS, nor is it a formal paper. Far from it. I'm a game development student learning performance engineering, with a handful of numbers as my guide.

## Where this came from

rente was born from Pikuma's course [C++ 2D Game Engine Development], the same school behind the physics course I recommended in the [introduction to physics engines] (in Portuguese). In it, we build an ECS from scratch, with a working game at the end. Once the course was over, I rewrote the ECS in `C++20`, now with my own decisions (and my own mistakes), and started drawing with [rhio], my rendering library.

What was missing, though, was something to make it all sweat, since an ECS that moves half a dozen objects will be fast no matter what. So I picked [Boids], the classic flocking simulation, in which each individual looks at its neighbours and decides where to go based on just three rules:

- **Separation**: don't bump into whoever is too close
- **Alignment**: head in the same direction as the neighbours
- **Cohesion**: don't stray from the group

Nobody commands the flock, and yet it behaves like one. It's the same charm as the [Game of Life] (in Portuguese), where simple rules give rise to complex behaviour. For an ECS, it's also a great stress test: that's 20,000 entities, fleeing from three predators, all of them read and written on every frame.

## Methodology

Before optimising, I needed a way of measuring that I could trust. A program always gives back the same result, but never in the same time, as the processor's frequency goes up and down, the temperature changes and the system interrupts to take care of something else. Without some care, it's easy to celebrate an improvement that was nothing but luck. That's why I drew on the book [Performance Analysis and Tuning on Modern CPUs], by Denis Bakhvalov, and measured everything on the same machine, except for the iPad at the very end:

| Item      | Setup                                          |
| --------- | ---------------------------------------------- |
| Processor | Intel i7-6700, 4 cores, 8 threads              |
| Frequency | Performance mode, with turbo on                |
| Graphics  | AMD RX 480, with Vulkan                        |
| System    | Linux 6.18                                     |
| rente     | C++20, GCC with `-O3`                          |
| Unity     | Unity 6, with DOTS and Burst, as a final build |

Each version of the simulation ran **10 times**, always in a new process. On each run, I discard the first 120 frames, while memory and caches are still cold, and measure the next 600, throwing none away. Between one run and the next there's a 3-second pause, and the order is shuffled. That's because, if I always measured the old version first, with a cold processor, and the new one last, with a hot one, I'd end up blaming the code for a temperature problem.

The frame and simulation times I show are means. As the mean hides the hitches, and those are precisely what a player notices, at times I also bring the **p99**, which is the time that 99% of the frames don't exceed. Across the 10 repetitions, the standard deviation stayed below 6%, with a single exception, which I get to further on.

### Use of AI

I used AI to automate a good part of this process: setting up the testbed, running the tests and plotting the charts. It was also my guide to performance engineering in general. The numbers, in turn, all come from real runs, on the machine in the table above.

### Limitations

No measurement is perfect, and mine are no exception. Everything here comes from **a single machine** and, on another processor, with another cache, the proportions may change. The gain of each optimisation also depends on the order in which it goes in, so the values hold for the sequence in which I present them. Finally, rente and Unity use different random generators, which is why the flocks are alike on average, but not identical frame by frame.

## Where is the component?

With the method settled, the first suspect was the ECS itself. After all, every time a system needs the position of an entity, someone has to find out where in memory that position is. It's a small question, but, with 20,000 entities, it gets asked tens of thousands of times on every frame.

To know how much it costs, I took the simplest loop there is, _position plus velocity_, and measured it in four versions:

<BarChart title="Same loop, four ways to find the component" subtitle="Lower is better. 20,000 entities, 1 thread, i7-6700, -O3. Median of 5 runs." axis="Time per entity, median (ns)" unit=" ns" :groups="{ '': { 'Course ECS': 36.8, 'Vector indexed by id': 3.5, 'Sparse set, per entity': 4.1, 'Sparse set, as a group': 0.39 } }" />

_The maths is the same in all four bars. What changes is the path to the data._

Let's take it in parts, one bar at a time.

### The map

In the course's ECS, each `GetComponent` goes through a `std::unordered_map`, a table that answers at which position of the vector each entity's component is. Looking something up in a map like that isn't free, as it has to work out where the id should be, go there and check whether that's really the one, and only then move on to the data. With two lookups per entity, one for the position and another for the velocity, plus a copy of the entity list on every `Update`, we get to the $36.8\,\text{ns}$.

This is not a flaw of the course. The structure is there to be understood, and it plays that part very well.

> [!NOTE]
> Before any refactoring, look at the compiler flags. The `Makefile` of the course's project doesn't turn on any optimisation and, with it, the same loop takes $279\,\text{ns}$. One `-O3` brought it down to $36.8\,\text{ns}$, **without changing a line of code**.

### The vector

In the first version of rente, I replaced the map with a vector indexed by the entity's own id. In other words, the component of entity 42 lives at position 42, and all it takes is going straight to it. The cost dropped to $3.5\,\text{ns}$, about ten times less.

That simplicity, however, has a price. If only entity 10,000 has a given component, the vector still has to set aside room for all the ones before it, and memory ends up full of holes.

### The _sparse set_

To get rid of the holes, I adopted the _sparse set_, which splits the problem into two vectors. The first keeps the components packed, side by side, while the second works like the index of a book: you look for the entity's id, and it tells you which "_page_" the component is on.

It's a more elegant structure, used by renowned libraries such as EnTT, and I expected to see the number drop once more. Only it went up, from $3.5$ to $4.1\,\text{ns}$. Well... thinking it over, it makes sense. The data was better organised, but I was still asking for one component at a time and, now, each request also had to go through the index. That is, I had tidied up the whole house, but I was still going in by the longest way.

### The group

The gain only showed up when I also changed the way of going through the data. A _group_ builds on the _sparse set_ to keep at the start of the vectors, and **in the same order**, the components of whoever has a position _and_ a velocity. This way, the first position and the first velocity belong to the same entity, so do the second and the second, and so on. With that guarantee, the index is no longer needed, and all it takes is walking both vectors at once:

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

This is also the kind of loop the processor likes best. As the data is in sequence, it can guess what comes next and fetch it ahead of time, while the compiler notices that the maths is always the same and starts doing several of them per instruction.

From $36.8$ to $0.39\,\text{ns}$, that's more than $90$ times. With a number like that, it would be easy to call it a day and go to bed happy.

## The bottleneck was elsewhere

It so happens that that loop does _just_ a sum, and a game does quite a bit more than that. It was time to look at the full simulation. See how much one step of it cost, on one thread, still **before** the groups:

| Stage                        | Time               |
| ---------------------------- | ------------------ |
| Copy the data out of the ECS | $0.11\,\text{ms}$  |
| **Compute the neighbours**   | $10.16\,\text{ms}$ |
| Write the result back        | $0.36\,\text{ms}$  |

As an attentive reader, you have surely spotted the problem. Adding up the data's trip there and back, the ECS accounted for less than $0.5\,\text{ms}$, and all the rest was spent by the boids, working out what to do about their neighbours.

Picture a ten-hour trip in which you spend half an hour stuck at a toll booth. Getting rid of the toll is great, but you still have nine and a half hours of road ahead. That's the idea behind [Amdahl's Law]: **the total gain is limited by the part you didn't improve**. Mathematically, we can put it like this:

$$ S = \frac{1}{(1 - p) + \frac{p}{s}} $$

Where:

- $S$ is how many times faster the whole gets
- $p$ is the fraction of the time that the improvement reaches
- $s$ is how many times faster that part gets

In our case, $p \approx 0.045$. Even if I made the ECS _infinitely_ fast, with $s \to \infty$, the whole step would be only $1.05$ times faster. My $90$ times, so pretty on the chart, would barely show on the screen.

### Who is near me?

The time was actually in the question that each boid asks at every moment: "_who is near me?_".

The most naive way to answer it is to compare each boid with all the others, which, with 20,000 of them, would take 400 million comparisons per frame. It's the same problem the _broadphase_ solves in a physics engine, and the solution is also the same: split the world into cells. That way, each boid only has to examine its own cell and the 8 around it, since whoever is beyond them can't possibly be a neighbour.

Try it right below. The pointer plays the part of a boid: in white are its neighbours; in yellow, the ones it tested for nothing. Click to switch between testing **all** of them and using the **grid**:

<JoguinEmbed cart="boids/neighbours" title="Who is near me?" description="The scene follows the pointer." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-swap', label: 'Switch search' }]" :actions="{ swap_search: 'Switch search' }" :legend="{ '#ffffff': 'Neighbour', '#ffbe3c': 'Tested for nothing', '#5c6373': 'Not tested' }" />

_The neighbours are the same. What changes is how much you pay to get to them._

That's 240 tests against some 20, and that's for **one** boid. Even so, notice the yellow left over in the grid: more than half of the tests still lead nowhere. rente had been using that grid from the start, so it was from there on that I had to improve.

## One change at a time

There were seven changes in all. To know how much each one yielded, I compiled eight versions of rente, the first being the starting point and each of the following ones the previous version plus **a single change**. Then I measured them all in the same round:

<BarChart title="rente's frame, one change at a time" subtitle="Lower is better. 20,000 boids, i7-6700, 8 threads, Vulkan. Mean of 10 runs." axis="Mean frame time (ms)" unit=" ms" :groups="{ '': { 'Starting point': 2.65, '+ groups': 2.34, '+ list per cell': 2.23, '+ parallel grid': 2.05, '+ AVX2': 1.07, '+ block copy': 1.03, '+ reordering': 0.94, '+ heading in shader': 0.81 } }" />

On the chart, the frame goes from $2.65$ to $0.81\,\text{ms}$ with all 8 threads. It's also worth looking at what happens with a single thread, as not every change behaves the same in both cases. Here is how many times faster the frame got at each step:

| Change                | 1 thread     | 8 threads    |
| --------------------- | ------------ | ------------ |
| Groups                | $1.06\times$ | $1.13\times$ |
| List per cell         | $1.17\times$ | $1.05\times$ |
| Parallel grid         | $1.00\times$ | $1.09\times$ |
| **AVX2**              | $2.46\times$ | $1.91\times$ |
| Block copy            | $1.11\times$ | $1.04\times$ |
| Reordering            | $1.09\times$ | $1.09\times$ |
| Heading in the shader | $1.11\times$ | $1.16\times$ |
| **All together**      | $4.1\times$  | $3.3\times$  |

The gains of 4% and 5% are small enough to sit close to the noise, and reordering, with 8 threads, is the exception I mentioned in the methodology, with a deviation of 7.7%. On one thread, though, all three show up clearly.

### Working in place

The **groups** are the same ones from the loop above. With them, the simulation started reading and writing the components right where they are, without copying them to temporary vectors and bringing them back afterwards. On one thread, the gain was modest, as Amdahl's Law had already warned.

The **parallel grid** follows a similar line of thought. On every frame the boids have to be distributed over the cells, and that job fell to a single thread while the others waited. Now, all of them take part. With just one thread, of course, there's nobody to share it with, and that's why the table shows exactly $1.00\times$.

### Asking only once

There was also a waste that's easy to miss: boids in the same cell have **exactly the same neighbouring cells**, but each of them redid the search from scratch, as if it were the first to ask. It's as if, at a restaurant table, each person called the waiter to ask for the same menu. It's enough for them to bring one, and everybody at the table reads it together. That's what I did by building the list of candidates **once per cell**.

On its own, that list yields little, but it's what opens the way for the biggest gain of all. With the candidates in sequence in memory, I could rewrite the search with **AVX2**, a set of instructions that works on 8 numbers at the same time. Instead of asking "_is this one near?_" to one candidate at a time, the processor puts the question to 8 of them in a single instruction.

Notice, however, that processing 8 at a time didn't make anything 8 times faster. On one thread, the neighbours' maths got $3$ times faster, because the distance test is only part of the work: you still have to gather the candidates, discard the ones that are far and add up the contribution of the ones left. It's Amdahl's Law again, now inside a single stage.

Gathering the candidates, by the way, could be improved too. I was copying the 9 surrounding cells one by one, but the grid keeps the cells of a same row in sequence in memory. So three cells side by side on the screen are also a single block in memory, which can be copied in one go with `memcpy`. That's the **block copy** in the table: instead of nine small copies, three slightly bigger ones.

### Tidying up the memory

**Reordering** is my favourite. The boids are born in one order and spread around the world, but in memory they stay in the order they were born. Over time, neighbours on the screen end up far apart in memory.

And why does that matter? Because the processor is much faster than memory, and spends a good deal of its time waiting for it. To ease that wait, it never fetches a piece of data alone: it brings a whole block at once, called a **cache line**, betting that you'll need what's next to it. If the neighbours are together, the bet pays off. If they're scattered, each one of them may cost another trip.

The solution was, every 30 frames, to put everyone back in the order of the cells. There's no need to do it all the time, since a flock doesn't fall apart from one frame to the next. In the example below, the bar at the bottom is the memory, and each block is a cache line. Click to reorder and then just watch the mess come back:

<JoguinEmbed cart="boids/memory" title="Where are they in memory?" description="The scene follows the pointer." :inputs="[{ by: ['left', 'KeyZ'], icon: 'i-ph-sort-ascending', label: 'Reorder' }]" :actions="{ reorder: 'Reorder' }" :legend="{ '#ffffff': 'Neighbour', '#ffbe3c': 'Tested for nothing', '#78581c': 'Line read', '#5c6373': 'Not tested' }" />

_The processor reads the whole line, with 8 positions. The fewer the lines, the shorter the wait._

> [!NOTE]
> Reordering changes the simulation a little. Each boid considers at most 32 neighbours and, in another order, the first 32 may be others. For a flock, I took the trade. For a simulation that has to repeat itself exactly, I'd think twice.

> [!TIP]
> Both examples run on **JOGUIN**, a make-believe console I'm writing. Open the **Code** of the first one, change `BOIDS` to 480 and click **Compile**: the C is compiled right there, in your browser. The first time, it downloads some 100 MB of compiler, so avoid doing it on mobile data.

### Not computing what's already known

The last change is almost a confession. To draw each boid pointing where it's going, I was computing the angle with an `atan2`, a relatively expensive function, 20,000 times per frame. All that just to rotate a triangle.

It turns out that velocity is a vector and, as we saw in [Newtonian Dynamics] (in Portuguese), a vector already carries its own direction. The angle was an unnecessary detour. Now I send the velocity as it is, and the vertex shader deals with it on the graphics card.

## Comparing with the big ones

A number alone says little. Is $0.81\,\text{ms}$ good? Compared to what? To have a reference, I made the same simulation in Unity 6, with **DOTS**, which is its ECS, and **Burst**, the compiler that turns C# into heavily optimised native code.

For the comparison to be fair, I took care to put the two on equal terms. The algorithm is the same, with the same grid, the same list per cell, the same AVX2 search and the same reordering, split between 8 threads. The rendering is the same too: both use Vulkan and draw the whole flock in a single call, with the heading computed in the shader.

<BarChart title="rente and Unity, same simulation and same drawing" subtitle="Lower is better. 20,000 boids, i7-6700, 8 threads, Vulkan. Mean of 10 runs." axis="Time (ms)" unit=" ms" :groups="{ 'Simulation only': { 'Unity': 0.81, 'rente': 0.65 }, 'Whole frame': { 'Unity': 1.38, 'rente': 0.81 }, 'Frame p99': { 'Unity': 2.21, 'rente': 1.11 } }" />

<video controls muted loop playsinline preload="none" poster="/assets/img/posts/boids/lado-a-lado.jpg" src="/assets/img/posts/boids/lado-a-lado.mp4" aria-label="Unity 6 on the left and rente on the right, each simulating 20,000 boids"></video>

_Unity on the left, rente on the right. The screen recording weighs a little on both._

Looking only at the simulation, rente is $1.2$ times faster, a small difference. Burst delivers what it promises, and both make the same use of the threads, speeding up $3.8$ times from one to eight.

On the whole frame, the gap rises to $1.7$ times, and about $70\%$ of it is outside the simulation, in what each engine does around it on every frame. That result calls for care: Unity is a complete engine, with everything a real game needs, and it pays for that even when the scene is simple. rente does next to nothing, and that's why it pays next to nothing.

## What about a 2011 iPad?

Out of curiosity, I ran the same 20,000 boids on an iPad 2, with two threads and OpenGL ES 2.0. It's a device from 2011, with a dual-core processor at 1 GHz, a long way from my computer, and even so the frame comes out in $34\,\text{ms}$, or 29 FPS.

There, $86\%$ of the time is still the neighbours' maths, done one by one, because AVX2 only exists on x86 processors, and the iPad's is an ARM. The equivalent over there is called **NEON**, and I haven't written that version yet. The next bottleneck, therefore, already has a name and an address.

## Conclusion

I stopped at $0.81\,\text{ms}$, although there's always more to squeeze out. A 60 FPS game has $16.7\,\text{ms}$ per frame, and the simulation already takes a pretty small slice of that. From here on, each gain costs more than it gives back, and that time would be better spent on something else, like an actual game. Knowing when to stop is also part of optimising.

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

The ECS, my first suspect, accounted for less than $5\%$ of the time, and the _sparse set_, which was supposed to improve everything, got worse before it got better. Both bets seemed to make sense in my head and, without measuring, I would have believed them. So, if you take a single thing from this post, let it be this one: before asking how to make something faster, ask **where the time is being spent**.

## Expanding your knowledge

For those who want to go deeper, here are some references I strongly recommend:

- Pikuma's course [C++ 2D Game Engine Development] is where all this started. I recommend it to anyone who wants to understand an engine from the inside.

- The book [Performance Analysis and Tuning on Modern CPUs], by Denis Bakhvalov, guided the methodology section and goes far beyond it. The PDF is free, and the second chapter alone changes the way you look at a benchmark.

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
[Performance Analysis and Tuning on Modern CPUs]: https://github.com/dendibakh/perf-book
[Data Locality]: https://gameprogrammingpatterns.com/data-locality.html
[ECS back and forth]: https://skypjack.github.io/2019-03-07-ecs-baf-part-2/
[//]: (EOF)
