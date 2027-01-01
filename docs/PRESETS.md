# simUI — Preset gallery

Presets are **editable starting points**, not fixed layouts. Onboarding = pick a preset → it
lays out *your* real devices → you edit. Auto-generate is one preset among several. Each preset
is just **data**: an ordered list of Blocks ([`FRAMEWORK.md`](FRAMEWORK.md)) bound to entities
resolved from the area/entity registry. They must look right whether a home has 3 lights or 280
([`AGENTS.md`](../AGENTS.md): templates for other people).

The builders are in `src/dashboard/presets/`. This page says what each surface is meant to be. The
builder is what it does now.

> **Degradation is part of every spec.** A preset that only looks good in a very large home
> is a failure. Every surface states how it scales down.

## The pages

| Page | What it shows, in order | When the home is small |
|---|---|---|
| **Home** | what needs attention → doors, a camera, scenes → lights by room, climate, sound ([HOME.md](HOME.md)) | every room as a card |
| **Lights, Climate, Blinds, Media, Security, Switches** | Home's own lines for that kind of device, by floor and room | rooms without any are left out |
| **Energy** (`power.ts`) | how power flows now → what uses the most now → made and used, today or this week → where it came from → what used the most today | no solar: one big number and one line. No meters per circuit: no lists |
| **Sensors** (`sensors.ts`) | what needs a look → one card per kind (temperature, humidity, air, water and smoke, doors, motion, power), each room once, then "N more" | only the kinds it finds |
| **Scenes** (`scenes.ts`) | scenes and scripts, one tap to run | says how to make one |
| **System** (`server.ts`) | what needs a look → updates → one card per machine → virtual machines → containers → services → storage → backups → network | only the parts it finds |

Lights, Climate, Media and Security also have a version made of blocks. It is used only after someone picks **More →
Customise this page**. From then on the page is their own copy, until they go back to the ready-made one.

**System** works for any home with a server. Proxmox, Docker and TrueNAS share no device class, so it reads names, and
puts every device in one group only. Stopping or starting something takes two taps. It uses our own controls only: no
embedded pages. A machine that two integrations tell about is one card (`sameMachine`), with each fact once (`vitals`).

## Ready-made pages in the editor

`src/editor/templates/templates.ts` holds the starting pages people can pick for their own cards.

## Rules for a new page

- Put what needs a person first, then what they look at most.
- Name things as people do: the room is in the heading, so leave it out of the line.
- A list shows its first six and says how many more there are.
- With nothing to show, say so in one sentence and say what to do.
- Give block ids a fixed name (`blockId('power-flow')`), so a page can be compared with its saved copy.
