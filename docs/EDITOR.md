# The editor

How people change a dashboard inside simUI. No YAML. The code is in `src/editor/`; the types are in
`src/editor/types.ts`.

## Three steps, each one optional

1. **Arrange.** The same lines the person was looking at, each with a handle, a pencil and an eye: order,
   rename, hide. *Arrange Home* does it for rooms and their devices, *Arrange this room*, in More on a room's page, does it for that
   room. Every change is saved at once; Undo takes it back, and so does *Put this room back to normal*.
2. **Cards.** *Add your own cards* on a room, *Add your own cards* on Home, or *Customise this page*. Tap a
   card for its settings (name, size, devices), drag it by its handle, or use the buttons on it.
3. **More options**, closed until asked for: how devices are drawn, when the card shows, what a tap does.

A room, Home and the other pages are made fresh from the home until somebody edits their cards. The first
change keeps a copy (an *override*, or `custom` on a room). Done without a change keeps nothing.

## Parts

| Part | File |
|---|---|
| Arrange: the screens, one room's lines, saving and undo | `src/home/EditHome.tsx`, `ArrangeLines.tsx`, `useArrange.ts` |
| The owner's order and names laid over the home | `src/home/arranged.ts` |
| Cards: working copy, selection, undo | `store.tsx`, `blockEdits.ts`, `history.ts`, `clipboard.ts` |
| The cards with their handles and buttons | `CardGrid.tsx` |
| Dragging, for lines and for cards | `drag/startDrag.ts`, `drag/useReorder.tsx` |
| Gallery and ready-made pages | `CardGallery.tsx`, `cardKinds.ts`, `templates/`, pictures in `CardPicture.tsx` and `samples.ts` |
| Settings of a card or a device on it | `Inspector.tsx`, `inspectors/` |
| Picking devices | `EntityPicker.tsx`, `pickerModel.ts` |
| Buttons at the top, first-time tip, empty page | `chrome/` |
| Keys | `useShortcuts.ts` |

The settings never touch the store; they only send patches. `useEditableSurface.ts` in `src/dashboard/`
joins a page to the editor.

## Keys

Arrow keys move the item whose handle has focus. ⌘Z and ⇧⌘Z undo and redo, ⌘C, ⌘V and ⌘D copy, paste and
duplicate the chosen card, Delete removes it. Back in the browser ends arranging and editing, as Done does. Escape closes one thing at a time: a drag, a sheet, a device's
settings, the card's settings. It does not leave editing; Done does.

## What is saved

- The config is `version: 3`, saved per user with Home Assistant's `frontend/set_user_data` under the key
  `simui:dashboard:v2`, with a copy in the browser's local storage (`src/dashboard/storage.ts`). The key
  says v2 on purpose: renaming it would lose everyone's saved dashboards.
- Version 2 configs are upgraded when read. Any other version is ignored and a new dashboard is made, so
  accept a new number in `loadDashboard` before writing it.
- On a room: `hidden`, `hiddenLines`, `label`, `lineOrder` and `lineNames`. The last three are only what the
  owner changed. A device that is new in Home Assistant still shows up, after the ones that were ordered.
- Beside the rooms, for Home: `homeCameras`, `homeCamera` and `homeScenes`.
- Settings for one device on a card sit in `tiles[entityId]`. Every new field is optional, so old saved
  dashboards keep working. Do not save a value that is just the default.

## Watch out

- **A card being edited is `inert`.** The button over it takes every tap, so editing never moves a lock or
  a garage door. New cards also start without them, and no tap action can work them
  (`inspectors/guarded.ts`).
- **Dragging writes styles straight to the elements.** React draws once, at the drop. Keep it that way:
  a page can hold a hundred live cards.
- **Pictures in the gallery are real cards**, drawn only when they come into view.
- Keep the folder name `inspectors/`. `inspector/` clashes with `Inspector.tsx` on a Mac.
- Memoise on `useEntityKeys`, not on the states object. Home Assistant replaces that object on every
  change, and a large home changes all the time.
