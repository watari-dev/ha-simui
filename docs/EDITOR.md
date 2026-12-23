# The editor

How people change a dashboard inside simUI. No YAML. The code is in `src/editor/`; the types are in
`src/editor/types.ts`. (Code comments that say `SPEC_EDITOR.md` mean the design this page replaced.)

## Flow

1. **Edit** on Home, a room or a category starts the editor. Home and categories are drawn live from a
   preset until then; the first edit saves a copy (an *override*). **Reset** drops the copy and goes back
   to the preset. All three surfaces share this through `src/dashboard/useEditableSurface.ts`.
2. **Add card** opens the gallery: about 23 kinds, each with a live preview made from the user's own
   entities. Picking one adds it, selects it and opens the Inspector.
3. **Inspector** changes the selected block (title, width, grouping, chart, members, when it is visible)
   or one tile (name, icon, accent, size, state line, controls, tap actions).
4. **Templates** lay out a whole page: six of them, also with live previews.
5. Drag to reorder. Drag the edge to resize; it snaps to 1, 2 or full width. Undo and redo.

## Parts

| Part | File |
|---|---|
| Working copy, selection, clipboard, undo | `store.tsx`, `history.ts`, `clipboard.ts` |
| Panels over the surface | `EditorOverlay.tsx` |
| Gallery and its list of kinds | `CardGallery.tsx`, `registry.ts`, `cardKinds.ts`, `kinds/` |
| Inspector and its forms | `Inspector.tsx`, `inspectors/` |
| Entity picker: search, area and domain filters | `EntityPicker.tsx`, `picker/`, `entityIndex.ts` |
| Top bar, hint, empty state | `chrome/` |
| Page templates | `templates/` |

The editor holds a working copy of the blocks and writes it back through the dashboard store's
`mutateBlocks`. The Inspector never touches the store; it only sends patches.

## What is saved

- The config is `version: 3`, saved per user with Home Assistant's `frontend/set_user_data` under the key
  `simui:dashboard:v2`, with a copy in the browser's local storage (`src/dashboard/storage.ts`). The key
  says v2 on purpose: renaming it would lose everyone's saved dashboards.
- Version 2 configs are upgraded when read. Any other version is ignored and a new dashboard is made, so
  accept a new number in `loadDashboard` before writing it.
- Settings for one tile sit on the block in `tiles[entityId]`. Every new field is optional, so old saved
  dashboards keep working. Do not save a value that is just the default.

## Watch out

- Keep the folder name `inspectors/`. `inspector/` clashes with `Inspector.tsx` on a Mac.
- Gallery and template cards are `div`s with `role="button"`. Their previews hold real buttons, and a
  button inside a button is not valid.
- Memoise on `useEntityKeys`, not on the states object. Home Assistant replaces that object on every
  change, and a large home changes all the time.
