# Design principles

How simUI looks and feels, and why. The owner approved this look on 31 December 2026 after turning several
down, and the way around it (a list of rooms, one-screen Home) on the same day. Home got its large cards on 1 January 2027. The approved picture of cards and lines is
[`design/home-mock.html`](design/home-mock.html); of the layout, [`images/home.webp`](images/home.webp).

The aim: calm, exact and warm, like a well-made object. Show the right information, not the most.

## 1. One line per device

Every device reads the same way, on Home, on a room's page and in lists:

**picture (44px) → name, with its state under it → one control.** The line is 58px high.
A name too long for its place takes a second line. A song title does not: the card would change height with every song.

- The picture shows the state without words. A blind that is half down is drawn half down. A window, a
  garage door and a door are drawn in a frame. A light's round disc takes the light's own colour.
- The state is in words: "71%", "Cooling, 23° now", "Open for 5 hours". Never `heat_cool`.
- One control: a slider, a switch, two small buttons, or the bolt. The rest is in the sheet.
- Do not mix layouts in one card.

## 2. Home answers, rooms hold

- Home says what needs somebody and holds the few things people do every day. It fits one laptop screen. It never lists the
  home. Everything else is in its room or on the page of its kind.
- On Home the few things people do every day are large: the door on its own camera picture, the temperature as a dial, a slider for each
  room, the cover of what plays. Everywhere else a device is one line (section 1).
- Pictures bring the colour. The cards around them stay grey.
- Every room is always one click away and **always in the same place**. Order never follows what is on, and the panel never learns
  its own order: people find things by where they were.
- A small home needs no list: Home shows every room as a card.

### Rooms as cards (small homes and device pages). Floors are headings.

- A floor name, then its rooms. The room's name and temperature sit above its card, outside it.
- One open card per room, with no lines or gaps inside it.
- Home shows at most seven or so lines per room, then "3 more". Things that are on stay; quiet things go first.
- Every room card is a full column, however few devices it has: half cards cut names short. Floors with few rooms
  share a row.
- Offline devices are one quiet line at the end of the card, by name. They never leave a hole.

## 3. Colour means state

The page is grey. Colour appears only when something is happening:

| Colour | Means |
|---|---|
| The lamp's own colour | A light is on |
| `--heat`, `--chill` | A thermostat is heating or cooling right now, not waiting |
| `--hot` | Look at this: unlocked, open garage, alarm, water, smoke |
| `--plain` grey | On, but not a lamp: a fan, a blind, a socket |

The chosen tab or option is lighter, never coloured. Graphs may colour where power came from, and nothing else (section 12). No colour per category, no tinted cards, no gradients,
no glow, no tinted page background.

## 4. Safe hands

- Nothing that lets someone into the house opens on a tap. Locks, garage doors, gates and valves have a bolt:
  a tap makes it safe, a full slide opens it. From a keyboard or a screen reader it takes two presses.
- A control shows what Home Assistant says. It may show your finger for a moment. If the command fails, it goes back.
- Never cut power to a fridge or a server in one tap. Such sockets stay off Home and ask twice everywhere else.
- What turns off many things at once can be taken back: "All off" becomes "Undo".

## 5. The top of the page

One sentence says the thing to know ("Kitchen door is unlocked."), and a second, quieter one says the rest.
It turns `--hot` only for smoke, water, or an alarm that has gone off or is about to. "Everything is locked." appears only when every
lock says so. A page about a room or a kind of device has its name there, with one quiet line under it.

Tabs are kinds of device. Rooms are in the list at the left, on a wide screen only. On a phone both are under the thumb: tiles on
Home and a bar at the bottom. Everything rarer is behind "More". Home Assistant's own sidebar stays its own.

## 6. Type and space

- Host Grotesk, shipped with the panel, with the system font as fallback.
- Figures are tabular. Sentence case everywhere; no capital labels.
- Headline 30/600, floor 21/600, room 16/600, name 14/600, state 13/500. Nothing smaller than 12.5.
- Card radius 26, gap 16, 24 between rooms, 34 between floors. Round buttons are 38 to look at, 44 to touch.

## 7. Light and dark

- Two palettes of our own, in `src/tokens.css`: dark ground `#17191c` with cards `#24272b`, light ground
  `#e4e6e9` with cards `#fbfbfc`. They follow Home Assistant's light or dark. **More → Light colours** changes it on this
  device.
- Text needs 4.5:1 contrast. A coloured track also has a thumb with an edge, so its level never rests on colour alone.

## 8. Motion

Short and rare: 120 to 240 ms. A press shrinks a button a little. A garage door slides. A fan that is on turns.
Nothing else moves by itself. `prefers-reduced-motion` turns all of it off.

## 9. Words

- Plain and short. "Turn on", "Done", "Offline in Study".
- Say what is true. Never call a still picture "Live". Never say a thing is locked when it has not reported.
- No message for a wait under 0.4 seconds.

## 10. Speed is part of the look

- A line redraws only when its own entity changes. Lists and headlines read all their entities as one string.
- Home loads first. The editor, sheets and charts load later, in their own files.
- Never ask the page for a size while it is being drawn: it makes the browser lay everything out there and then. Read it
  in a `ResizeObserver`, and remember the last answer for the next time the page opens.
- Rows and cards have `contain`, so a new value in one does not lay out the others.
- Camera pictures refresh only while they are on screen. Live video runs only while its view is open.

## 11. Works for every home

It has to look right with 3 lights or 280, long names, no rooms set up, Fahrenheit, and half the devices offline.
Never list every entity. A page that needs a big home to look good is a bug.

## 12. Graphs

- A sentence first, then the picture: "79% was your own.", "Garage Door opened twice." The sentence is true for the data
  that is there, and says less when less is known.
- Lines and bars are the text colour or grey. Only power has colours: `--sun`, `--store` and `--mains`. They keep their
  meaning in every graph, and have a name beside them.
- The past is a thinner grey line behind today. Yesterday is what makes a number mean something.
- Silence is a gap, never a line drawn across it.
- Pointing, touching or the arrow keys read any moment. After a touch the reading stays for four seconds.
- At most five lines of scale, in round numbers. High and low are written on the line itself.
- A list shows the first five or six. A graph with nothing to show is not on the page.

## Turned down. Do not bring these back.

- A floor plan as Home. A 24-hour chart as Home.
- Light tiles with an amber glow and ruler ticks. Lights as big flat blocks of cream.
- Cells packed into one rounded block with hairline gaps.
- Different layouts for different devices in one card.

## Pop-ups

Tap a name: a sheet with everything that device can do. Right-click or hold: a short menu with the likely action
first. A sheet grows out of what was pressed, in a quarter of a second. On a phone it stands at the bottom; on a wide screen it hangs near the top and grows downwards, so
what you hold never moves. All of them render inside
`OverlayRoot`, because Home Assistant's shadow tree has no page-wide styles.
