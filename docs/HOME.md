# Home

How Home, the device tabs and the room pages work. The code is in `src/home/`. The look is in
[DESIGN_PRINCIPLES.md](DESIGN_PRINCIPLES.md).

## From entities to lines

```
Home Assistant's registries + entity list → model.ts → floors → rooms → lines → rows.tsx
```

- `model.ts` builds the whole home as data. It runs again only when an entity is added, removed, renamed or moved to
  another room, or a group gets other members. Values are not in it: each row subscribes to its own entity.
- A **line** is one thing a person would name: "Bedside Lamps", not two bulbs. `curate.ts` prefers a group made in
  Home Assistant, then merges numbered twins ("Lamp", "Lamp 2"). `names.ts` drops the room's name from a device's name, and words for
  its wiring ("Contact Sensor").
- One speaker known to two integrations is one line. The row follows whichever copy is playing.
- `status.ts` decides what shows (`pickLines`) and writes the headline.
- Two sensors on one door are one line. A sensor on a door that also has a lock is called "Front Door sensor".
- `pack.ts` puts rooms into columns. It ignores current state, so cards do not jump about.
- A climate named after a floor sits beside the floor's name. The alarm, energy, whole-home heating and a running
  dryer go in the card at the top.
- Devices in no room are behind one link at the bottom, if the home uses rooms. If it does not, they are a card.

- Under the rooms, the Climate tab has "Rooms today" and the Security tab "Doors and windows, last 24 hours"
  (`src/graphs/HomeGraphs.tsx`, loaded when they come near the screen). They follow the chosen floor.

## What people can change

- **More → Arrange Home**: move rooms, hide a room or a device. Right-click or hold a device to hide it too.
- **More → Arrange Home → Cameras**: in one row, in their rooms, or off ([CAMERAS.md](CAMERAS.md)).
- **More → Add your own cards**: cards from the editor, shown under the rooms ([EDITOR.md](EDITOR.md)).
- Saved on the room in the dashboard config, all optional: `label` (its name here), `hidden`, `hiddenLines`,
  `lineOrder` and `lineNames` (by line key), and `custom` (the room has cards of its own). `homeCameras` sits beside the
  rooms.
- A change that Home Assistant did not take is tried again, and a notice says so until it is saved (`useSaving.ts`).
  If another device saved something in the meantime, both changes are kept (`merge.ts`).

## Adding a kind of device

1. Add it to `LineKind`, `ORDER` and, if it belongs on a tab, `TABS` in `model.ts`, and collect it in `roomLines`.
2. Say when it counts as active in `ACTIVE` in `status.ts`.
3. Draw it with `Row` in `rows.tsx` or a file of its own. Use `useLineCall` for commands.
4. Add it to a section in `RoomPage.tsx`.

If it can let someone in, its control is `Bolt`. A switch, button or script that works a door asks twice
(`useGuarded`). The name decides, so a relay called "Relay 4" is not caught.

## Never say it is safe when nobody knows

`unknown` reads "No report yet" and `unavailable` reads "Offline". The headline says "Everything is locked" only when
every lock says locked and every door closed, hidden ones too.
