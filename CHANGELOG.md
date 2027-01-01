# Changelog

All notable changes to simUI are documented here. Versions follow
[semantic versioning](https://semver.org/); the tag, `package.json`, and
`custom_components/simui/manifest.json` are kept in sync. This project follows
[Keep a Changelog](https://keepachangelog.com/).

## [Unreleased]

## [0.9.0] - 2027-01-01

A new Home, and a find box that does what you type.

### Added
- **A new Home.** The camera's picture with the bolt of the front door on it, the temperature as a dial, a slider for every room, and what
  plays with its cover. On one screen, on a computer and a tablet. A small home still shows every device.
- **Type what you want**: "kitchen off", "bedroom 40%", "lock front door", "lights off", or the name of a scene. It never unlocks or opens
  a door. After "lock" it waits for the locks themselves, and names one that is jammed.
- A pop-up grows out of what you pressed.

### Changed
- A room's switch on Home answers at once, also when the lamps take seconds.
- A speaker that only plays the TV's sound is no longer a second thing that plays.
- An air conditioner that is off shows how warm it is inside, when it has no thermometer of its own.

## [0.8.2] - 2027-01-01

Pop-ups open at once, and a slider stays with your finger.

### Fixed
- The first pop-up after opening the page stayed empty for a third of a second.
- The pop-up of a lamp changed its height when the lamp came on, so the slider moved away while you held it. What a lamp
  can do now has its place from the start, and is dimmed while the lamp is off. On a wide screen a pop-up grows downwards.
- With a lamp that answers slowly, the slider jumped back to the old place. It now waits for the answer.
- While you drag, a new command is sent only when the one before it was answered. Slow lamps no longer get a queue, and the
  place where you let go always counts.

### Changed
- Opening a pop-up takes at most 6 ms of work on a laptop in a large home, the first one included, and usually 3.
- Sliders are moved by the graphics card, and dragging one no longer draws the rest of the pop-up again.

## [0.8.1] - 2027-01-01

Every page, control and device type was opened and pressed, on a computer, a tablet and a phone.

### Added
- Details for dates and times, calendars (the next seven days), to-do lists (tick off, add), timers and counters.
- Find knows a room's temperature and other readings, every light when you type "kitchen light", and pages by what is on them,
  like "battery" or "wifi".
- An old address, or a page that is gone, opens Home.
- A room you arranged by hand can go back to the automatic page.

### Changed
- System starts with what is wrong, and shows each machine once, with short names.
- Sensors is sorted by kind, so the same thing in every room is side by side. It is less than half as long on a phone.
- Arrange Home shows six scenes, and the rest when you ask.

### Fixed
- A room could fall back to the old page with cards after you added new devices to it.
- Raising the volume of a muted player left it muted.
- An empty password box could be saved over the password.
- "Undo" could show after "All off" when Home Assistant had not done it.
- The Security page could miss that an alarm sensor had gone off while it was open.
- Steppers lost the decimals of small steps.
- A sensor that is offline now says so on its room's page, and a stuck one says to check it.
- Words: times read as times, "Animal detected" says Yes or No, a lot of free disk is no longer red, and homes without rooms or
  devices get sentences that fit.

## [0.8.0] - 2027-01-01

Every control was checked against what Home Assistant really does with it. Less on every page, too.

### Added
- An air conditioner with zones is one line, with a button for each floor or room. Pressing one runs the air conditioner for that
  zone alone, or opens or closes its vent. The last one switches it off.
- A fan that also heats is one line. Its details have Fan or Heat, night mode, and which way the air comes out.
- Water, smoke and gas sensors on Security, one line for each. Cameras that listen for a smoke alarm are named as that, and never as
  a sensor.
- Find knows scenes, scripts and helpers, makers' names, and words like "aircon" and "heater".
- A page you arranged a while ago says when its devices are gone, and offers the automatic page.
- Tap the weather for the forecast.

### Changed
- Home always has the front door and the garage in the same place. Open doors that only have a sensor are one line of words.
- The headline is about locks and danger first. An open patio door leads only when the alarm is on or nobody is home.
- Security starts with the alarm and the doors. The cameras come after them, and shut doors are behind one line.
- A room shows one reading of each kind. Sockets of hubs and bridges are behind one line.
- Playing speakers keep their name, with the song under it.
- The garage door is on Security, and no longer on Blinds.

### Fixed
- Changing the temperature of a fan that only blows could switch its heater on.
- An open vent was called "Fan only", and an air conditioner that was running could be missing from Home.
- "Someone is at the door" could show only because it was dark.
- "Open for 7 hours" could be the time since Home Assistant started.
- "All off" on an arranged Lights page switched off status lights and screens as well.
- A room's light switch could turn on heat lamps.
- Blinds that never report their position showed 50% and a slider.
- A front door with a lock and a sensor counted as two doors.
- On a wall tablet an unlocked door is called unlocked, and not open.
- Scripts that need extra details were run without them.
- White lamps showed a colour, and coloured ones a warmth.
- An air sensor stuck at 999 says "Check the sensor".

## [0.7.1] - 2026-12-31

Everything opens faster. Restart Home Assistant after the update.

### Changed
- Pages, rooms and details open faster, the first time too. simUI gets the other pages ready while you do nothing, and
  draws long pages in small pieces, so a slow tablet does not get stuck.
- simUI starts in small steps, so the screen is never frozen while it loads.
- Typing in Find shows each letter at once.

### Fixed
- Opening a page no longer asks every camera on it for a new picture when there is a fresh one.

## [0.7.0] - 2026-12-31

A new way around: every room one click away, and Home on one screen. Restart Home Assistant after the update.

### Added
- On a wide screen, a list of all rooms at the left, with a small mark for lights, music and open doors. It never changes
  its order.
- Find: press `/`, or tap the magnifier, and type the name of a room or a device.
- On a phone, a bar at the bottom, and every room as a tile on Home.
- "All off" for the whole home, a floor or a room, with Undo.
- Scenes and one large camera on Home. Choose them in Arrange Home.
- Wall tablet mode has a big clock, the doors and every room, and goes back to Home by itself.
- Who is home, and the temperature inside.

### Changed
- Home shows what needs you and what is on, on one laptop screen, in place of every device in every room. A small home keeps
  every room on Home.
- A room's page has its sections always in the same order.
- Pages open about twice as fast in a large home: the rooms on the screen are drawn first, the rest right after.
- Back closes an open sheet or ends editing, and Home comes back where you left it.

### Fixed
- The socket of a fridge, a washing machine, a router or a server no longer goes off with one tap: it asks first.
- A car's lock no longer counts as a door of the house.
- "All lights off" and "Every light is off" are said only when every light has reported.
- Home Assistant's menu button shows when its sidebar is always hidden. No double gap under a phone's clock.

## [0.6.0] - 2026-12-31

Graphs. Restart Home Assistant after the update.

### Added
- Energy has graphs: power made and used today, where each day of the week got its power, how much was your own, and
  what used the most.
- Climate shows how warm each room has been today. Security shows when each door and window stood open.
- A sensor's sheet draws its day, week or month against the one before, with its high and low.
- The sheet of a door, a lamp, a lock or a motion sensor says what it did in the last 24 hours ("Opened six times, 14
  min in all").
- Four of the graphs are in "Add a card".

### Changed
- Solar is gold, the battery green and the grid blue, in every energy graph.

## [0.5.1] - 2026-12-31

Fixes for the redesign. Restart Home Assistant after the update.

### Changed
- The panel is built with Vite 8 and TypeScript 7. It is a little smaller and works the same.
- The README has pictures.
- A device tab that you customise starts with the same rooms and lines it showed before.
- On a phone, four or more cameras under Security sit two across.
- Home starts a little sooner, and tabs switch a little faster.
- While you edit on a wide screen, the place for a card's settings says what it is for.

### Fixed
- Cards of half a column cut names and states short. Every room card is a full column now.
- Speakers and TVs have their picture at the left and one play button at the right, like every other line.
- Names lose words that say nothing: "Contact Sensor", "Switch Power", a number behind a virtual machine, or the same
  word twice. Two sensors on one door are one line.
- A group of sensors no longer counts its members twice under "Needs attention" and "Using the most".
- Room temperatures show on Home and Climate only.
- The fan no longer looks like a loading spinner.
- A camera without a picture no longer fades into the page.
- A long name takes a second line before it is cut, so "Bedside Lamp Left" and "Bedside Lamp Right" can be told apart.
- Pages open with the right number of columns at once. On a wide screen they were drawn as one column first.
- The highlight under the mouse follows the card's round corners.
- The camera view fits a phone held sideways and a low window.
- A menu too long for the screen can be scrolled without closing.
- The floor buttons and tabs fade at an end that has more to show.
- Clock times under charts, thousands separators, and the line-up of headings, menus, quiet lines and edit buttons.

## [0.5.0] - 2026-12-31

A complete redesign. Restart Home Assistant after the update. Saved pages are kept.

### Added
- **A new Home**: one sentence on top, then floors, rooms and one line per device, with drawn windows, doors and
  garage doors, sliders in the lamp's own colour, and a door bolt that must be slid to open.
- **Device tabs** across all rooms, and a page per room in the same lines.
- **Arrange Home**: move rooms, hide rooms and devices.
- **Live cameras**: fresh pictures on Home, in rooms and under Security, and live video with sound and full screen.
  Only what is on screen is loaded.
- **A light palette**, and a light/dark switch.
- Changes made on one device show on the others by themselves. A change that could not be saved is tried again, and you
  are told. Two devices that change different things both keep their change.
- Rooms and devices added in Home Assistant show up without a reload.
- **Small charts** and **Open ones first** for groups, a line after a heading, and settings for the energy picture.

### Changed
- The first download is about a quarter of its old size. The editor, charts and sheets load when needed.
- Locks, garage doors, gates and valves no longer open with a tap. Neither do the groups, switches, buttons and
  scripts that work them.
- simUI uses its own light and dark colours instead of the theme's.

### Fixed
- Device tabs could show another tab's rooms.
- A saved layout could be replaced with a new one after a failed load.
- Actions that needed `crypto.randomUUID` failed over plain `http://`.
- "Lights on" counted a group and the bulbs in it.
- The Energy page lost its solar half at night, and could list the grid under "Using the most".
- A second scale on a chart did nothing.
- Password helpers showed their password.

## [0.5.0-beta.2] - 2026-06-15

### Changed
- **Universal Minimalist icon disc** — every tile (climate, cover, lock, fan, generic),
  not just lights, now renders the UI-Lovelace-Minimalist round icon cell that fills
  with its soft state colour when active. Covers gained a blinds icon. Consistent
  icon-disc anatomy across the whole grid.

## [0.5.0-beta.1] - 2026-06-15

Preview of the room-first Minimalist redesign — grounded in the actual
[UI-Lovelace-Minimalist](https://github.com/UI-Lovelace-Minimalist/UI) theme tokens.

### Changed
- **Room-first Home** (Apple-Home gestalt) — the landing page is no longer a
  category-launcher list + room-overview cards; each room is now a section of its own
  device tiles (lights, climate, media, covers, locks…) rendered inline, with a quiet
  tappable room header. The category launcher + security drop below as secondary nav.
- **Minimalist visual language** — soft pastel state palette (yellow `#fcd663`, blue
  `#89b3f8`, green `#80c994`, coral `#f18b82`); `#1d1d1d` cards that FLOAT on a soft
  drop shadow (`0 2px 4px rgba(0,0,0,.16)`); 20px radius; a barely-there ~12% active
  tint on a round icon disc. Reverses the flat "depth from light" look.

## [0.4.1] - 2026-06-15

### Fixed
- **Popups rendered unstyled when embedded in Home Assistant** — the context menu, detail
  sheets, and the add-card / template galleries portaled to `document.body`, which sits
  *outside* the panel's stylesheet scope in a real HA install, so they appeared completely
  unstyled (the right-click menu blew out to full-width native sliders across the screen).
  They now portal into an overlay container *inside* the panel's styled subtree, so their CSS
  and design tokens always apply. (Worked in standalone dev all along, which is why it was
  only visible embedded.)

## [0.4.0] - 2026-06-15

An Apple-Home design pass over the whole shell — a redesigned light tile, a glanceable
top-of-home highlights band, a dedicated Media surface, and a Powerwall-style energy-flow
object — alongside a sweep of UX bug fixes (editing, the add-card gallery, the context
menu) and a real design-token layer.

### Added
- **Apple-Home top highlights** — an always-present, tappable band on the Home summary
  (Lights / Climate / Security / Media / Fans), each a live aggregate that taps through to its
  filtered category view; Security reads a calm "Secure" when everything is locked.
- **Media category surface** — "Now playing" rich transport cards (album · title · prev/play/next)
  over a compact speaker & display list, with mirror-entity dedup + curation so a large real home
  isn't a wall of unavailable ghosts.
- **Wall-tablet / kiosk mode** — a chrome-off, screen-awake display mode (enter from the Home
  header or `?kiosk=1`): hides the header, switches the ambient to the dot-matrix field, holds a
  Screen Wake Lock, suppresses the editor (tap-to-control kept), with a floating exit button.
- **Powerwall-style energy-flow object** — a compact Solar / Home / Grid / Battery flow diagram
  with live values, battery state-of-charge, signed grid/battery direction, and motion only on
  active wires. Emitted by the Power preset when a real solar + battery/grid system is detected.
- **Range toggle (24h / 7d / 30d)** on the always-on Power flow chart (previously only in the
  expand sheet).
- **Design-token layer** — a 4px spacing scale, two radius tiers, an elevation/bezel material and
  a type scale declared on `:root`, so surfaces share one rhythm.

### Changed
- **Apple-Home light tile** — the everyday light surface is now the premium drag-to-set tile: a
  soft warm-glow brightness fill (no more muddy block), a round icon disc, a warm card wash +
  squircle radius only when on, and a bold tabular % headline. Split-action gesture — the icon
  disc toggles in place, the body opens the detail sheet, a drag sets brightness.
- **Inline top edit bar** — Undo / Redo / Add card / Done live inline in the surface header while
  editing, instead of a bar floating at the bottom of the screen.
- **Borderless cards** — tiles, room cards, surfaces, scene tiles and control chrome trade hard
  1px borders for a raised fill + hairline bezel ("depth from light, not boxes"); surface radii
  unified to 18px.
- **Cleaner Power surface** — the energy-flow object drops its redundant mid-wire value labels and
  empty lower third; history charts show their window (anchored at the latest sample) instead of
  stretching to fit a stray sample.
- **Curated highlight counts** — the status strip applies the same registry curation as the preset
  builders, so counts exclude hidden/diagnostic entities on a real home.

### Fixed
- **Right-click / long-press context menu** position when embedded in Home Assistant — it anchors
  to its real containing block instead of jumping to the far left.
- **Add-card gallery** — an opaque panel (some themes made `--surface` translucent → see-through)
  and live previews that no longer collapse to a sliver.
- **Editor scrim** — entering edit mode no longer paints an opaque full-screen overlay over the
  surface.
- **Power chart battery series** — signed battery power was pinned to a 0–100 SOC axis and drawn
  off-screen; it now shares the power axis.

### Performance
- **Batched sparkline-wall history** — a metric wall fetches its whole history in one request and
  feeds each cell its slice, instead of one WebSocket request per cell.

## [0.3.0] - 2026-06-14

The no-YAML editor lands end-to-end — the make-or-break feature for "a framework
for other people" — plus a live-tick performance pass for large real homes, an
adaptive shell with URL/route persistence, and release hygiene (LICENSE + docs).

### Added
- **In-app editor** — enter edit mode on any surface to add, reorder, resize, and
  remove cards with no YAML. Entering edit snapshots the live preset into an
  editable override; changes are debounced and persisted per user. Includes undo /
  redo, a floating toolbar, a one-time onboarding hint, and an empty-state
  ("start from a template" / "add a card").
- **Card gallery — ~23 card kinds** — pick a card from a catalogue (Group, List,
  History chart, Hero, Card, Scenes, Sliders, Metrics wall, Sensors-by-type,
  Security board, Climate, Media, Camera, State hero, Status strip, Glance,
  What's-on, Energy + Power, Week trend, plus display-only Stat / Gauge / Section /
  Divider). Each card shows a **live preview built from the user's real entities**.
- **Inspector (no-YAML configuration)** — per-block settings (title / width / axis),
  per-tile settings (name / icon / accent / size / state-line / features / actions),
  a chart editor, an entity-members editor, and a visibility (condition) editor.
- **Page templates** — a gallery of six role/density variants (Minimal, Standard
  home, Family hub, Wall tablet, Power user, By category), each a live full-page
  preview built from the user's real entities; picking one snapshots it onto the
  surface.
- **Area-grouped entity picker** — a faceted, virtualized chooser over the
  area-aware entity index, with domain and area facets, live counts, and per-area
  "select all".
- **Drag-to-resize** — a resize handle on the block edit chrome snapping to
  1 / 2 / full columns, alongside the existing drag-to-reorder.
- **URL / route persistence** — the active surface lives in the location hash
  (`#/category/lights`, `#/room/<id>`); Back, forward, and reload restore the view.
- **Adaptive shell** — the panel consumes HA's `narrow` flag, and the home packs
  rooms two-up on phone-width (the surfaces, editor panels, and detail sheet were
  already responsive).
- **LICENSE (MIT)** + a rewritten README covering the framework, editor, and presets.

### Changed
- **All three surfaces are editable** — Home, room, and category surfaces now share
  one edit contract via the shared `useEditableSurface` hook (the per-view
  duplication is gone).
- **Authored tap-actions execute on every leaf** — actions configured in the
  Inspector (toggle / more-info / navigate / call-service / url) run on every domain
  widget, slider and status-board tile, hero, and row. A leaf keeps its domain
  default unless a slot is explicitly set, so no existing behaviour regresses.

### Performance
- **Live-tick de-jank** — the embedded panel replaces the whole `states` object
  every tick; surface builders now key their memos on a memoized **entity-keys
  version** (bumps only when the key set changes) and read live state lazily, so a
  value tick no longer re-renders or re-sorts the whole surface or rebuilds the
  editor's entity index.
- **Input-scoped `useAggregate`** — aggregates skip recompute on ticks where no
  tracked entity changed identity, scoping the O(all-entities) source scans
  (count pills, dynamic lists) to the relevant domains.

## [0.2.0] — 2026-06-14

Competitiveness batch — a large step toward Lovelace parity, plus the first
versioned release so HACS surfaces proper semantic updates.

### Added
- **Registry curation gate** — `isPrimaryEntity` excludes diagnostic/config,
  hidden/disabled, and id-pattern noise (`browser_mod_*`, `*_signal_strength`,
  `*_linkquality`, `update.*`, restart/identify buttons) from every entity scan,
  so surfaces stop reading as a database dump on a large real home. Graceful
  pattern-only fallback when the registry is unavailable; `ListSource.includeNoise`
  opt-out for surfaces that intentionally show maintenance entities.
- **New entity widgets** — camera, weather, gauge (opt-in), generalized
  action/button (scene/script/button/input_button), fan, and vacuum.
- **Per-domain detail Sheets** — richer more-info for light, climate, media_player,
  cover, lock, and sensor, composed from existing primitives.
- **Error boundaries + reconnect banner** — app-level and per-surface error
  boundaries (one bad widget no longer blanks the panel) and a quiet
  connection-lost/reconnecting banner.

### Changed
- **Unavailable/unknown states** now applied across every tile (StatusBoard,
  MetricSpark, and all domain widgets): dimmed, placeholder value, no controls,
  and no fabricated history.
- **Accessibility + reduced motion** — ARIA roles/labels and keyboard operation
  on the custom controls, a shared focus-ring token, and a global
  `prefers-reduced-motion` pass.
- Versions synced and the bundled panel rebuilt with all of the above.

### Removed
- The planned ⌘K command-palette differentiator (Home Assistant already ships a
  built-in quick-bar).
