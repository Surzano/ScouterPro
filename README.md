# Blue Devils Film Room

For the Greencastle-Antrim Blue Devils (Greencastle, PA) basketball staff.

Film study and scouting for basketball coaches. Open the opponent's game film from Hudl, tag each possession with a few big buttons, and build the scouting report. Everything stays on your computer.

**Use it:** https://scouter-pro.vercel.app (works in Chrome or Safari; film and tags stay on your computer).

See [SPEC.md](SPEC.md) for the full plan.

## Run it

```sh
npm install
npm run dev          # open http://localhost:5173
```

## Other commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npx playwright test` | Browser smoke test (Chrome + Safari engine) |
| `npm run check` | Type check |
| `npm run build` | Website in `dist/` (deployed to Vercel on every push to `main`) |
| `npm run build:single` | One file, `dist-single/film-room.html`, that opens by double-click |
| `npm run sample:film` | Makes short sample clips in `sample/film/` (needs Google Chrome) |

## Status

- [x] M1: Home screen, film player, playlists, ZIP and folder support
- [x] M2: Tagging and autosave
- [x] M3: Stats and "Watch for" checklist
- [x] M4: Their tendencies, cut-ups, trends
- [x] M5: Scouting report in the app, help screen, single-file build

See [SUMMARY.md](SUMMARY.md) for how the tool and the code work.
