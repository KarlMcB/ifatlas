# IF Atlas

An app for mapping areas and tracking objects while playing interactive fiction (text adventure) games.

**Try it online:** https://karlmcb.github.io/ifatlas/

**User manual:** https://karlmcb.github.io/ifatlas/manual.html (also in the app: Menu → User manual). The sample map used in the manual is `public/manual/sample-adventure.json`.

## Features

- **Rooms** – place named boxes on the map; drag to move, drag the corner to resize, delete them
- **Edit room window** – click a room, then pick any of its text fields (or press D, I, U, P, W). One window shows the description beside Items, Danger, Use here and Puzzle, with one entry per line; hover the room's icons to read them
  - highlight words in the description and press Control+Shift (Mac) or Alt (Windows/Linux) with I, D, U or P (or use the buttons under it) to copy them into Items, Danger, Use here or Puzzle; they are tidied, never duplicated, and shaded in the description
- **Lines** – connect any side or corner of one room to any side or corner of another
  - several lines can share a side and fan out
  - a new line is labelled from the two box points it joins (east of one room to west of the next is "E/W"); press E to rename it, or pick Up/Down or In/Out there to relabel it and make it dashed
  - click a line to toggle solid/dashed; add arrows for one-way passages; add short labels ("up", "in", …)
- **Tidy** – snaps rooms to a grid and separates overlapping rooms
- **Zoom and scroll** – an infinite canvas
- **New map** – the New Map button clears the canvas; Undo brings the old map back
- **Map title** – type it in the box at the top left of the map; it names the saved file and the exported PDF, and heads the PDF
- **Save / Load** – maps are stored as JSON files (one file per game); the current map is also autosaved in the browser
- **Compass points** – flag exits that still need a line with white points on a room's edge; drawing a line to a flagged point switches it off
- **Regions** – the colour legend in the lower left lists them; click one to rename it or change its colour (swatches or a colour wheel). The Region window (G) also lists the existing regions as buttons, so you can click one instead of typing it
- **Undo / redo**

## Shortcuts

Press **M** (or click Menu) to open a dropdown listing every command with its key; click an item to run it.

| Key | Action |
|---|---|
| M | Open / close the menu |
| V | Full info (toggle): boxes show their items, use here, puzzle and danger entries as comma-separated text instead of icons (long rows cut short, extras as "+N more"); hovering a box pops up all of them in full |
| N | New room (then click an empty spot) |
| A | Auto room: type or paste text (first line = name, the rest = description), then click an empty spot. With a line selected, A cycles its arrow instead |
| L | Draw line (click a handle on each room) |
| T | Tidy |
| D / I / U / P / W | Edit room window, with the cursor in Description / Items / Use here / Puzzle / Danger |
| Ctrl+Shift (Mac) or Alt + I / D / U / P | In the Edit room window: copy the highlighted description text to Items / Danger / Use here / Puzzle |
| C | Compass points: show the room's 8 points, click one (or press Q W E / A D / Z X C for nw n ne / w e / sw s se) to mark it white (a line still needs adding there) or clear it. Esc, Enter or a click outside the box hides the empty points; marked ones stay |
| E | Rename the selected room, or label the selected line |
| A | Cycle the selected line's arrow: none → toward 2nd room → toward 1st room |
| Delete | Delete the selected room or line |
| Esc | Cancel the current mode / clear selection |
| Arrow keys | Nudge the selected room one grid step, or pan the map |
| Wheel / two-finger scroll | Scroll the map |
| Ctrl/Cmd + wheel, pinch, + / − | Zoom |
| 0 / F | Reset zoom / fit all rooms |
| Space + drag, middle-drag | Pan |
| Shift + click rooms | Highlight any number of rooms; drag one (or use the arrow keys) to move them all together, keeping their spacing. Click a region in the legend to put them all in it. Del deletes them, Esc clears |
| Option+Command + Up / Down | Increase / decrease the grid size (rooms snap to it when placed, moved, resized or tidied) |
| Ctrl/Cmd + S / O | Save / Load |
| Ctrl/Cmd + Z, Shift+Z | Undo / redo |

## Development

```bash
npm install
npm run dev
```

Other scripts: `npm run build`, `npm run lint`, `npm run preview`.

## License

MIT
