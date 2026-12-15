---
title: Do we live in a simulation?
summary: The Simulation Clock is a Drake-style equation for the odds, wired to real physics results so the number can move as evidence comes in. Today it reads about 7%.
door: wonder
status: active
tags: [Physics, Math, AI]
order: 4.6
image: /images/projects/simulation-clock.jpg
imageAlt: "The clock's reading on 3 December 2026: 7.2%, with its three parts. The anthropic probability is 8.4%, the evidence has moved the odds by 0.85×, and 59% of what remains can never be tested from inside."
links:
  - label: Open the clock
    href: /simulation-clock
  - label: Infographic (PNG)
    href: /simulation-clock/simulation-odds-infographic.png
  - label: Infographic (SVG)
    href: /simulation-clock/simulation-odds-infographic.svg
---

**[Open the Simulation Clock →](/simulation-clock)**

The Fermi paradox got the Drake equation: a chain of fractions you can argue about one at a time. I wanted the same thing for the simulation hypothesis, but with one more property. It should be a clock. You put real experimental results into it, and the number moves. If we aren't in a simulation, it should never reach 100%. If we are, it could.

## How it works

The clock has three layers, and it reports each one on its own, because only the last one rests on data.

1. **Can simulated observers exist at all?** This layer covers two things. One is whether a computed mind can be conscious. The other is whether physics allows anything like our world to be computed.
2. **How many of them would there be?** This is Bostrom's trilemma written as a Drake-style product. It multiplies four things:
   - how many civilizations reach the technology;
   - how many of those choose to run simulations;
   - how many runs each one does;
   - how many observers each run holds.
3. **What do our experiments say?** Every null result that could have caught a glitch and didn't pushes the number down a little:
   - cosmic-ray lattice bounds;
   - Lorentz-violation limits from gamma-ray bursts;
   - Holometer noise limits;
   - IceCube decoherence limits;
   - gravitational-wave dispersion;
   - drift limits on the fine-structure constant;
   - quantum-supremacy complexity results.

   A positive signal would push it up a lot.

The update rule is Bayesian search theory, the same mathematics used to find the wreck of Air France 447. To check it, the clock rebuilds part of that search: on a rough version of the real search, the rule ranks the wreck's actual location in the top 2% of the search area.

## What would it take to change the odds?

![What would it take to change the odds: scenarios from 0% to 98%, and which assumption moves the reading most](/simulation-clock/simulation-odds-infographic.png)

The short version:

- **Philosophy outweighs physics.** Three questions each move the reading more than every experiment so far combined:
  - whether computed minds can be conscious;
  - how many simulations a civilization would bother to run;
  - which rule you use to count observers.
- **Null results only nudge it down.** Even if every testable kind of simulation were ruled out, the reading would sit at about 4%, not zero. Some simulations would leave no trace, by design.
- **Only three things push it past 50%:**
  - we build conscious simulations ourselves;
  - someone finds a real glitch;
  - you fully adopt the self-indication assumption, which favours worlds with more observers in them.

## Which way is it trending?

A reading only means something next to earlier ones, and the clock is new. So I ran the same model backwards. For each decade since 1926, the dials are set to what someone could have defended at the time, and the evidence log is cut off at that year. Then it runs forwards ten years.

![A hundred years of the odds, and the next ten: the clock's reading back-cast for each decade from 1926, with a projection to 2036](/simulation-clock/simulation-history.png)

- **For eighty years it only went up.** It starts under a tenth of a percent in 1926 and climbs about a point a decade. No experiment was involved. Turing, ENIAC, Moore's law and Feynman just made the idea thinkable.
- **It peaked near 8% around 2006 to 2016.** Then the first searches that could have caught a glitch started coming back empty. Eight of them have taken about 1.2 points off. That is the only data in the whole curve.
- **The next ten years are a tug of war.** AI is making machine consciousness a live question, which pushes the dials up faster than empty searches pull them down. The best guess for 2036 is about 8.4%. If nothing moves but the searches, it's about 6%.
- **Two things would end the slow drift.** If we build minds we judge conscious, the reading jumps to about 50%. If someone finds a real glitch, about 87%.

The past dial settings are judgments, and they are the whole of the back-cast. They are listed decade by decade on [the clock itself](/simulation-clock), so you can argue with each one.

## The rules

I built this with AI systems, then gave it to three other AIs and asked them to tear it apart. They found real errors. The first version averaged posteriors when it should have weighted them by likelihood. It also double-counted two experiments that probe the same thing. Each fix is listed on the clock itself.

The clock keeps a fixed reference setting, chosen before any evidence was entered. Past readings are frozen and never edited. Any change to the model gets a new version label instead of quietly moving the number.

This is not a proof of anything. The ranges are documented judgments, not measurements, and the clock tells you which ones matter most. Other people have done this kind of estimate before: Bibeau-Delisle and Brassard published a Drake-style equation in 2020, and Kipping published a Bayesian estimate of just under 50% the same year. What's new here is turning the estimate into a running tally that updates from real null results.

The page here is a snapshot. You can move every dial, but the evidence log is updated by hand as new results land.

[Jason: add why you got curious about this, and whether you think the number is too high or too low.]
