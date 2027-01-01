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
- Two sensors on one door are one line. A sensor on a door that also has a lock is part of the lock's line (`door`): it reads
  "Open" when the door stands open, whatever the bolt says.
- `pack.ts` puts rooms into columns. It ignores current state, so cards do not jump about.
- A climate named after a floor sits beside the floor's name on the Climate page.
- A lock or a window whose device also has a GPS tracker is a car. It does not count as part of the house.
- **Several entities can be one machine** (`kin.ts`). See the next part.

## One machine, several entities

Home Assistant shows each part of a machine by itself, and some parts do something else than they say. `kin.ts` puts them together
again from the device registry. Rows, sheets and cards all ask it (`kinFor`).

- **A fan that also heats** is a fan line with `heater`. The brands that call plain blowing "cool" say Fan here. Setting a
  temperature can switch the heater on, so the temperature shows only while it heats.
- **An air conditioner with vents** is one line for the whole home, with a button for each zone (`ac.ts`, `AcRow.tsx`). A zone is a
  vent, not a machine. A zone pressed while the unit is off runs the unit for that zone alone. Closing the last open one stops the
  unit, so it never blows against closed vents. A room shows the vent that serves it, by its area or its floor's name.
- **Blinds that never answer** say "50%" for ever. They get Open, Stop and Close, and "Position unknown". Add a brand to
  `NEVER_SAYS` in `kin.ts` only after reading its integration's code.
- Nothing is guessed from a name when the registry can tell. Before you add a rule, read what the integration really does with
  each command.

## Getting around

`Frame.tsx` stands around every page and decides by the panel's own width:

| Width | What is there |
|---|---|
| From 860px | The list of rooms at the left (`RoomList.tsx`), kinds of device as tabs at the top |
| 641 to 859px | The tabs, and the rooms as tiles on Home |
| Up to 640px | A bar at the bottom: Home, three kinds, More (`BottomBar.tsx`), and the rooms as tiles |

- The list and the tiles keep Home Assistant's floors and the owner's order. **What is on never moves a room.**
- Places with nothing to press (a cupboard with a thermometer) and devices in no room wait behind "3 more places" at the end of the list.
- `Find.tsx` finds rooms, pages, devices, scenes, scripts and helpers (`search.ts` has the rules), and a room's main readings. Also by
  maker, by a word like "aircon", by kind ("kitchen light" is every light there), and pages by what is on them ("battery", "wifi"). `/` goes to it from any page, except on a wall
  tablet.
- **The same box takes orders** (`orders.ts`): "kitchen off", "bedroom 40%", "lock front door", "lights off", "aircon 21", "close
  blinds", the name of a scene. At most three ways to read it, then the devices that match.
  - It works like a switch: it never unlocks, never opens a way in and never touches a guarded socket. Asked for that, it finds the
    device, and opening stays a slide on its bolt.
  - Every command goes out at once (`atOnce`), so a jammed lock does not hold up the other doors.
  - Home Assistant says "done" when it told a lock, not when the lock did it. So "Done" comes from the doors themselves (`shutSays`),
    else it says which one is jammed or is not locked.
- `navigation.ts` keeps the place in the address. A sheet, More, Find and editing are each one step, so Back
  closes them. Home comes back at the height it was left.
- While somebody arranges or edits, the list and the bar are out of sight.

## What Home shows

- **A small home** (up to six rooms and 24 lines, `isSmall` in `now.ts`): every device in its room's card. No list. The alarm,
  energy, whole-home heating and a running dryer go in the card at the top.
- **Any other home** (`board/Board.tsx`): a few large things people look at and press every day. It fits one laptop screen. (Without a camera it can be a little
  higher.)
  - **The door** (`DoorStage`): the camera's picture with the bolt of the front door on it. Other doors are labels on the picture, the
    ones that need somebody first, in `--hot`, with their own Lock. Without a camera it is a card of doors (`DoorsCard.tsx`).
  - **The air** (`AirStage`): one dial, for the climate that was running when the page was made. Another one that comes on goes in the small
    cards and never pushes this one away.
  - **The lights** (`LightDeck`): one slider for each room, the lit ones first to get a place, always in the order of the home. A room
    switched off keeps its place. Six rooms, four in a low window or on a phone, twelve when a home has nothing beside the lights.
  - **The sound** (`SoundStage`): what plays, with its cover. A speaker that only plays the TV's sound does not count.
  - Then up to four scenes, and small cards for what else is going on: a second speaker, a dryer, a robot, another climate that runs.
- **Doors** are the front door and the garage, always in the same place. Another lock that is open joins them. Doors with only a
  sensor are one line: "Open: Bedroom and Garden". A home without locks shows its open doors as lines.
- **The headline** goes: danger, a lock, a garage door, then what is locked. An open patio door is in the quieter second line, unless the
  alarm is on, nobody is home, or the home has no locks.
- On a phone the air and the sound stand side by side under the door, then the lights, the scenes and the rooms.
- A door that was just shut, and a room that just went dark, stay for a minute (`useLinger.ts`). A line must not
  vanish from under a finger.
- After **All off**, Undo brings back exactly the lights it turned off. It is there for eight seconds. A room's own switch brings back the last ones that shone
  (`wasOn.ts`).
- Scenes are picked by name, one for each occasion, from scenes for the whole home. Never a script: nobody can tell what one does.
  Somebody can choose scripts in Arrange Home.
- **On a wall** (More → Wall tablet mode, `Wall.tsx`): a clock, the sentence and doors at the left, every room at the right. It goes
  back to the top of Home after 90 seconds without a touch, or five minutes with a sheet open.

`now.ts` has all the rules and sentences for this, without React, so they can be tested as plain functions.

A room's page has its sections always in the same order. Readings are one of each kind, the room's own first (`readings.ts`). The rest, and the
sockets of hubs and bridges, are behind one line under them.

- Security has the alarm, then water, smoke and gas in one line each (`safety.tsx`), the doors (`SecurityDoors.tsx`), then the cameras. Shut doors are
  behind one line.
- Many cameras can hear the beep of a smoke alarm. That is a line of its own, "None heard, 3 cameras listening" (`watch.heard`). It never
  counts as a smoke or gas sensor: a home could think it has one.
- `folded` in `now.ts` says what a device page keeps behind a line at its end: wiring on Switches, exhaust fans on Climate.

- Under the rooms, the Climate tab has "Rooms today" and the Security tab "Doors and windows, last 24 hours"
  (`src/graphs/HomeGraphs.tsx`, loaded when they come near the screen). They follow the chosen floor.

## Speed

A tap is answered in under 8 ms of work, drawing included, in a home with over a thousand entities: about 2 to 4 ms on a
laptop, and near 8 ms on a processor four times slower.

- **Pages are made ahead** (`ReadyPages.tsx`). Once the open page is up, the others are made one by one while nothing else goes on,
  and wait out of sight with their layout done. Opening one only shows it. A small tablet keeps fewer.
- **A page that waits is held.** It hears nothing from Home Assistant or the settings, and catches up before it is
  painted. So nothing on a page may use `useRoute` or `useSheetId` (its own address is `usePageRoute`), and nothing that
  changes with a tap may be in a React context around the pages: every waiting page would be drawn again.
- **One piece at a time** (`inTurn.ts`). `Turn` and `Near` draw cards and graphs a few a frame, the open page first. Wrap a new
  long list in `Turn`.
- **The start is in steps too.** `prepareHome` looks through the home in short pieces, `Opening.tsx` measures the empty
  frame, then the list comes, then the page.
- Do not ask for sizes (`offsetTop`, `clientWidth`) or move the focus while a page opens: the browser then lays it out
  twice. Never do it on a page with `.is-waiting`.
- **A pop-up is there in its first frame, and keeps its shape.** `lazyPart` draws a part that was warmed straight away; React's own
  `lazy` shows nothing for 300 ms. Show what a device can do from the start, dimmed (`off`) while it does nothing, so
  nothing moves under the finger. `WarmSheets.tsx` makes one sheet of each kind out of sight while nothing happens: the first of
  a kind costs twice as much. A sheet with its work, drawing included, stays under 8 ms on a laptop.
- **A pop-up grows out of what was pressed** (`components/tapped.ts`, `growFrom` in `Sheet.tsx`). It moves by `transform` alone. Opened from
  the keyboard it has no such place, and comes in as before.
- **A switch for a room shows what was asked at once**, and goes back when Home Assistant did not do it within eight seconds.
  The sample home answers 40 ms late for the same reason: a switch that only works with instant answers shows there.
- **A slider** (`Rail.tsx`) moves by `transform`, measures itself only when the finger lands, and sends one command at a time. Keep long
  lists in the same sheet in a `memo`.
- A waiting page differs from an open one only by its height. A property that children inherit would be worked out again for each
  of them.

## What people can change

- **More → Arrange Home**: move rooms, hide a room or a device. Right-click or hold a device to hide it too.
- **More → Arrange Home**, at its top: which camera is on Home, if any, and up to four scenes. Six are listed, the rest
  are behind "N more". In a small home the cameras are in one
  row, in their rooms, or off ([CAMERAS.md](CAMERAS.md)).
- **More → Arrange this room**, on a room's page.
- **More → Add your own cards**: cards from the editor, shown at the bottom of Home ([EDITOR.md](EDITOR.md)).
- Saved on the room in the dashboard config, all optional: `label` (its name here), `hidden`, `hiddenLines`,
  `lineOrder` and `lineNames` (by line key), and `custom` (the room has cards of its own). `homeCameras`,
  `homeCamera` and `homeScenes` sit beside the rooms.
- A hidden room is not on Home or in the list. It still shows on the device pages, and its open or unlocked door is still
  named on Home.
- A change that Home Assistant did not take is tried again, and a notice says so until it is saved (`useSaving.ts`).
  If another device saved something in the meantime, both changes are kept (`merge.ts`).

## Adding a kind of device

1. Add it to `LineKind`, `ORDER` and, if it belongs on a tab, `TABS` in `model.ts`, and collect it in `roomLines`.
2. Say when it counts as active in `ACTIVE` in `status.ts`.
3. Draw it with `Row` in `rows.tsx` or a file of its own. Use `useLineCall` for commands.
4. Add it to a section in `RoomPage.tsx`.

If it can let someone in, its control is `Bolt`. A switch, button or script that works a door asks twice
(`useGuarded`), and so does the socket of a fridge, a washing machine, a router or a server. The name and the id decide, so a
relay called "Relay 4" is not caught.

## Never say it is safe when nobody knows

`unknown` reads "No report yet" and `unavailable` reads "Offline". The headline says "the rest is shut" only when
every lock says locked and every door closed, hidden ones too. It says "locked" only of what has a lock. "Every light is off" and "Every room is dark" follow the same
rule.

A time since Home Assistant started is no time at all: everything in it "changes" in those minutes. `noteStart` in `util.ts` finds
them, and the words then say "Open" and not "Open for 7 hours".
