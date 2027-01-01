# simUI

A beautiful React UI layer for Home Assistant, embedded as a
**custom panel** — it lives in the HA sidebar and shows up in every Companion app
(iOS / macOS / Android) at your normal HA address. No separate URL, no separate login,
no YAML.

simUI is three things:

- **A home view** — floors, rooms and one calm line per device, laid out by itself from *your* areas. Hide,
  move or add to it in the app. See [`docs/HOME.md`](docs/HOME.md).
- **A framework** — a small, legible block/widget model plus a binding system. One
  universal **Tile** leaf (owns a single entity), composed by a handful of **Block**
  primitives (`hero / group / list / chart / card / attention`) that own layout and grouping, bound
  to live Home Assistant state. See [`docs/FRAMEWORK.md`](docs/FRAMEWORK.md).
- **A preset gallery** — pre-composed, editable starting points (Lights,
  Media, Climate, Security, Sensors, Power, Server/Homelab). Pick one, it lays out *your* real devices,
  then you edit it in the app. See [`docs/PRESETS.md`](docs/PRESETS.md).

It is built to be a template gallery **for other people** — every surface is editable
without YAML, approachable to non-power users (sensible auto-defaults, progressive
disclosure, graceful degradation), and adaptive across phone, tablet, and desktop.

> **Status: beta.** It works, but it is young. Known gaps and what's next are in
> [`TODO.md`](TODO.md).

## What it looks like

![Home on a laptop: the rooms at the left, one sentence on top, then the front door on its camera, a dial for the temperature, a slider for each room and the music](https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/home.webp)

<p align="center">
  <img src="https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/phone-home.webp" width="24%" alt="Home on a phone, light">
  <img src="https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/phone-lights.webp" width="24%" alt="Lights in every room, dark">
  <img src="https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/phone-lamp.webp" width="24%" alt="A lamp's sheet: brightness, colour and strength of colour">
  <img src="https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/phone-security.webp" width="24%" alt="Security: what is open, the alarm, then every camera">
</p>

![A room's page, light: lights and blinds at the left, climate and media at the right](https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/room.webp)

![A tablet on the wall: a clock, what needs you and the doors at the left, every room at the right](https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/wall.webp)

![The Energy page: what makes and uses power right now, the day as a graph, where the power came from and what used the most](https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/energy.webp)

![Adding a card in the editor: every card shows a live preview of your own devices](https://raw.githubusercontent.com/watari-dev/ha-simui/main/docs/images/editor.webp)

These pictures show the made-up home that comes with the code. Yours is laid out from your own floors, rooms and
devices.

## Install (HACS)

1. In Home Assistant → **HACS → ⋮ → Custom repositories**, add
   `https://github.com/watari-dev/ha-simui` with category **Integration**.
2. Install **simUI**, then **restart** Home Assistant.
3. **Settings → Devices & services → Add integration → simUI.**

simUI appears in the sidebar — and in every Companion app — serving its own bundled
frontend. No manual file copy, no YAML, no token (it inherits HA auth).

> **Manual install (no HACS):** copy `custom_components/simui/` into your HA
> `config/custom_components/`, restart, then add the integration as in step 3.

## What it does

- **Lands on Home** — one sentence that says what needs you ("Kitchen door is unlocked."), then your front door on its
  camera picture, the temperature as a dial, a slider for every room, and what plays. On a laptop it is one screen.
- **Every room, one click away** — a list at the left on a wide screen, tiles and a bar at the bottom on a phone, always in the
  same order. Press `/` to find any room or device, or type an order: "kitchen off", "bedroom 40%". A small home shows all its rooms on Home instead.
- **A wall tablet mode** — a big clock, the doors and every room, readable from across the room.
- **Device tabs** — Lights, Climate, Blinds, Media and Security across all rooms. Energy, Sensors, Scenes and
  System have their own pages.
- **Safe by design** — locks, garage doors, gates and valves open with a slide, never with a tap.
- **Cameras** — live pictures that run only while you look at them.
- **Tap for more** — a tap on a name opens a sheet with everything the device can do. Right-click or hold for a
  short menu.
- **Edit in the app, no YAML** — add cards from a gallery of 20 kinds, each with a live preview of your own
  devices. Name them, size them, choose what a tap does and when a card shows, start from a ready-made page, drag to
  move and resize, with undo and redo. Home, rooms and device pages can all be edited. Changes are saved per user, in
  Home Assistant.
- **Entity widgets** — light, sensor, climate, media_player, cover, lock, camera, weather,
  gauge, fan, vacuum, valve, water heater, alarm, person, number and select helpers,
  scene/script/button actions, and a generic fallback. Unavailable and
  unknown states degrade gracefully (said in words, no controls, no invented history).
- **Graphs that say it in words** — power made and used, where it came from, what used the most, how warm each room
  has been, when each door stood open, and any sensor against yesterday. Point at one to read any moment. Charts of any
  other reading can be added too.

## Design language

Calm, exact and warm. Colour means state and nothing else. Every device reads the same way. The rules are in
[`docs/DESIGN_PRINCIPLES.md`](docs/DESIGN_PRINCIPLES.md).

## How it connects to Home Assistant

- **Auth is inherited, not managed.** When embedded as a panel, HA injects an
  authenticated `hass` object (connection + live states) — no token, no separate login,
  identical in every Companion app. A long-lived access token is used *only* for
  standalone local dev.
- **Live + real-time** via [`home-assistant-js-websocket`](https://github.com/home-assistant/home-assistant-js-websocket):
  state subscriptions, service calls, and the area / device / entity registries (the
  registries drive auto-grouping and keep surfaces from reading as an entity dump).
- **Light and dark** — follows Home Assistant, with a switch under More for this device.
- **Surgical updates** — per-entity subscriptions (`useEntity` / `useAggregate`) so a
  single state change doesn't re-render the whole surface.

One React app, two entry points feeding the same minimal `Hass` shape
([`src/types.ts`](src/types.ts)):

- `src/panel.tsx` — defines the `<simui-panel>` custom element HA mounts; inherits HA's
  `hass` (no token).
- `src/main-dev.tsx` — standalone dev server (Vite HMR), connects to HA with a long-lived
  token, and falls back to a mock snapshot when no token is set.

## Develop

```bash
npm install
npm run dev            # Vite dev server — runs on mock data with no token
```

To point the dev server at a real HA instance, copy `.env.example` to `.env.local` and set
`VITE_HASS_TOKEN` (Profile → Security → Long-lived access tokens). A browser talking to a
remote HA needs CORS: add your dev origin (e.g. `http://localhost:5173`) to HA's
`http: cors_allowed_origins:`.

```bash
npm run check             # types, a scratch build, Python and whitespace
npm run typecheck         # tsc --noEmit
npm run build             # type-check + build → dist/ (simui-panel.js plus parts that load later)
npm run build:integration # build, then copy it to custom_components/simui/frontend/
```

`build:integration` is what produces the files the HACS integration serves.

## Documentation

- [`docs/`](docs/README.md) — the framework, the editor, the presets and the look-and-feel rules.
- [`CHANGELOG.md`](CHANGELOG.md) — releases. [`TODO.md`](TODO.md) — what's next.
- [`AGENTS.md`](AGENTS.md) — fixed decisions, code map and rules for AI coding tools.

## License

[MIT](LICENSE).
