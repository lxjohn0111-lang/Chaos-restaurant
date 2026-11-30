# Game Design: Why Chaos Cooking Simulator Keeps You Coming Back

This document maps established player-psychology and retention research to concrete systems in the game. These are the same principles behind most hit casual games. The goal is an honest "one more day" pull through fun and variety, without manipulative real-money mechanics: there are no paid loot boxes, no energy timers, and ads are optional except brief midgame breaks between days.

## 1. Variable-ratio reinforcement (the "slot machine" effect)

Rewards that arrive unpredictably produce the highest and most durable engagement. Operant-conditioning research shows variable-ratio schedules beat fixed ones, and a Princeton study on game reward schedules found players preferred variable schedules.

**Where it's used**
- **159 random chaos events**, weighted by rarity (common / uncommon / rare / legendary). You never know what's next: a fire, a goat, a golden customer paying 10x, or the Moon peeking through the window.
- **Tips vary** with speed, quality and combo, so the size of each payout is variable.
- **Mystery boxes and briefcases** roll random outcomes: cash, spatulas, frogs, a glitter bomb, happy hour.
- **Crypto-paying robot customer** (×0.1 or ×8), **lottery phone call** (30% chance of $200), **wizard spells** with random effects.

## 2. Novelty & curiosity (completionism)

Humans are driven to close knowledge gaps. Collections with visible blanks create a strong pull.

**Where it's used**
- **The Weirdpedia** shows every event category with `???` cards for undiscovered ones and a discovered/total progress bar.
- **Undiscovered events get 1.7x selection weight**, so new players see fresh content quickly and the codex fills steadily.
- **"NEW!" badges**, discovery toasts and **spatula rewards for first discoveries** (more for rarer events).
- **Legendary events** (Time Loop, The Moon Visits) are rare stories players tell friends about.

## 3. Zeigarnik effect & visible next goals

Unfinished tasks stay on our minds. Showing the *next* thing creates a pull back to the game.

**Where it's used**
- **"Next unlock at Lv X: …"** teaser on every end-of-day screen with an XP bar.
- **3 daily goals** always visible on the HUD with progress counters.
- **Rent preview for tomorrow** shown before you press "Next Day".
- Days are short (about 3 minutes), so "one more day" is always a small commitment.

## 4. Endowed progress

People who start with some progress complete goals more often (Nunes & Drèze, 2006).

**Where it's used**
- The **tutorial grants ~60 XP**, so the XP bar is already partly filled when Day 1 starts, and the first level-up (fries) arrives during Day 1.
- The starting reputation is 3 stars, not zero.

## 5. Ownership, the IKEA effect & the endowment effect

We value things more when we've invested effort in them and when they feel like *ours*.

**Where it's used**
- Right after the tutorial: **"Make it YOURS!"**. You name the restaurant (shown on the neon sign, the chalkboard menu and the paper cups), and pick colours, floors, seats, tables, your chef sleeves and a counter mascot.
- **21 permanent decorations** bought with Golden Spatulas appear physically in the 3D restaurant, give **Coziness** (more tips and patience), and **persist across runs**. Even after a game over, *your* restaurant reopens.
- Cosmetics unlock by chef level, giving the customisation menu its own progression.

## 6. Loss aversion & meaningful stakes

Losses loom larger than gains (Kahneman & Tversky). Stakes make wins feel earned.

**Where it's used**
- **Reputation stars** visibly drain from fires, messes and angry walkouts. At 0 the restaurant closes.
- **Rent grows daily.** If you can't pay, you're bankrupt.
- **Combos** multiply tips and break dramatically ("COMBO BROKEN 💔").
- **Daily login streaks** build up and are worth keeping.
- **Second Chance** (rewarded ad, once per run) turns a loss into a relief moment rather than a quit moment.

## 7. Flow: clear goals, immediate feedback, rising challenge

Csikszentmihalyi's flow needs clear goals, instant feedback and challenge matched to skill.

**Where it's used**
- **Tickets** show exactly what each customer wants, with live patience bars.
- **Cooking gauges** show raw / PERFECT / burnt zones; "FLIP ME!" and "DONE!" call-outs; a fill gauge for drinks.
- **Difficulty ramps by day:** more customers, shorter patience, more complex orders, more simultaneous chaos. Recipes are introduced one at a time by level.
- **Hover outlines and prompts** always tell you what a click will do.

## 8. Juice & sensory reward

Satisfying feedback makes repetitive actions intrinsically fun.

**Where it's used**
- Patty flips with arcs and sizzle bursts; melting cheese; bouncy bun stacking with rising pitch; knife chops with flying bits; pouring sounds whose pitch rises as the cup fills; lids that pop on.
- Coins fly into your cash counter; "PERFECT!" pop-ups; screen shake; bloom; particles everywhere.
- Escalating combo sounds whose pitch rises with the combo.

## 9. Competence, autonomy, relatedness (Self-Determination Theory)

- **Competence:** perfect-cook tracking, achievements, personal bests ("🏆 NEW RECORD!").
- **Autonomy:** you choose which upgrades to buy and how to decorate, and you can solve chaos your way (catch critters by hand or throw food at them).
- **Relatedness:** recurring characters (Uncle Sal, Zorp the alien, Grandma Gloop, Monsieur Snoot), funny dialogue, a newspaper headline when you lose, and a TV that reports on *your* chaos.

## 10. Humour & shareable moments

Surprise and comedy create memorable moments people share, which drives word-of-mouth on platforms like CrazyGames.

**Where it's used**
- Ragdolling jelly customers who slip on banana peels, three kids in a trench coat who fall apart, a cursed burger chasing you, a dine-and-dasher you can bonk with a bun, a self-aware fridge that needs compliments.

## Session design for web portals

- **Gameplay starts immediately** after loading: there's no main menu, just a single click-to-start (needed for pointer lock and audio).
- Returning players jump straight into their next day.
- Menus only appear when the player pauses (Esc) or between days.
- **Midgame ads only between days** (from day 3), never during gameplay. Rewarded ads are always optional and offer clear value.
