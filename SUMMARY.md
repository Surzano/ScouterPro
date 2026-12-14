# Blue Devils Film Room: project summary

What this tool is, how a coach uses it, and how the code is organized. Read this first; [SPEC.md](SPEC.md) is the original build plan.

_Last updated: December 13, 2026. All five milestones (M1–M5) are built._

**Live app:** https://scouter-pro.vercel.app · **Code:** https://github.com/Surzano/ScouterPro

---

## 1. What it is

Blue Devils Film Room is a film-study and scouting tool for the Greencastle-Antrim Blue Devils basketball staff. A coach opens the opponent's game film (downloaded from Hudl), taps a few big buttons for each possession, and the app builds:

- a **"Watch for" checklist** from the opponent's stats, with live counts from the tags;
- a **"Their tendencies"** screen of "when this happens, they do that" findings, each with how much evidence backs it;
- a **3-page scouting report** that can be edited and printed or saved as a PDF.

It's a web page that runs entirely on the coach's computer. There are no accounts and no server, and nothing is uploaded. It is not a Hudl replacement: the video player only exists so tagging is fast.

**Design rule:** an older coach who isn't comfortable with technology must be able to use it without help. That means big labeled buttons (48 px or taller), text 18 px or larger, plain words, one question at a time, autosave, and an Undo button that is always visible. The layout fits every laptop screen, from a 1024×640 window up to a 1920×1080 monitor.

## 2. How a coach uses it

1. **Home: Scout a game.** Type the opponent and game date.
   - **Step 1, Load their stats** (optional): CSV, Excel `.xlsx`, XML, or a table pasted from a website.
   - **Step 2, Open the game film**: one MP4, the Hudl ZIP of clips (no unzipping), or a folder of clips.
   - **Step 3, Start watching.**
2. **Film screen** (one window). Video sits on the left. On the right are:
   - **Tag this possession**: 2–4 taps, then it saves itself.
   - **Watch for**: the checklist.
   - **Recent tags**: Jump, Edit and Undo.
3. **Their tendencies**: situation cards (Strong, Some or Thin evidence), a game-plan draft (top 5 keys), "Still to check on film", and "Make a cut-up".
4. **Report**: the 3-page scouting report, filled in automatically. Click any section to edit it, then **Print / Save PDF**.
5. **Show me / cut-ups**: plays every matching possession back to back (10 s before the tag to 3 s after).

**Keyboard shortcuts are optional:**

| Key | Action |
|---|---|
| Space | Play / pause |
| ← → | Back / forward 5 seconds |
| ↓ | Slow motion |
| 1–9 | Pick a tagging button |
| S | Skip a question |
| ⌫ or ⌘Z | Undo |
| N | Next clip |
| Enter | OK / Save |
| Esc | Back / cancel |

Shortcuts never fire while you're typing in a text box or while a window is open.

**Saving:** every tap autosaves to the browser's storage (IndexedDB, the last 20 games). **Continue where you left off** on Home reopens a game. Browsers can't reopen a video file on their own, so the app asks the coach to open the same film again and matches it by name and size.

**Files:**
- **Download play log (.csv)**: the exact columns the Scouting Report Builder reads.
- **Save session file / Open session file** (.json): backup, or move a game to another computer.

## 3. Running it

```sh
npm install
npm run dev            # http://localhost:5173
npm test               # unit tests (Vitest)
npm run check          # TypeScript type check
npx playwright test    # browser smoke test in Chrome + WebKit (Safari engine)
npm run build          # static site in dist/ (what Vercel deploys)
npm run build:single   # dist-single/film-room.html: one file, double-click, works offline
npm run sample:film    # makes sample clips in sample/film/ (needs Google Chrome)
```

**Hosting:** Vercel is connected to the GitHub repo, so every push to `main` updates https://scouter-pro.vercel.app automatically. Coaches just bookmark the link. The site is only the app: each coach's film, tags and stats stay in their own browser. To share a game, use **Save session file** and send the file.

For offline use, `dist-single/film-room.html` is the whole app in one file: double-click it and it opens in Chrome or Safari.

## 4. Tech

- **TypeScript (strict) and Vite.** No UI framework. UI is built from small typed component functions using the `h()` helper in `src/ui/dom.ts`.
- **State:** one small observable `Store` (`src/state/store.ts`). The session goes through `SessionController`, which records undo history and autosaves on every change.
- **Storage:** IndexedDB via `idb-keyval`.
- **Video:** the native `<video>` element with `URL.createObjectURL`. ZIPs are read in the browser without unzipping: stored entries via `Blob.slice`, compressed ones via `DecompressionStream`. ZIP64 is supported for files over 4 GB.
- **Fonts:** Inter and Barlow Semi Condensed, bundled so the single-file build works offline.
- **Branding:** Greencastle-Antrim Blue Devils. Names are in `src/brand.ts`; colors are the tokens at the top of `src/styles.css` (navy `#0b1f3f` top bar, royal blue `#1e4bb8` main actions, white). The "GA" square is an original monogram, not the school's official logo.

## 5. Code map

```
src/
  main.ts                    App start: creates the stores, switches screens
  brand.ts                   School/team names (Greencastle-Antrim Blue Devils) used in the header and report
  styles.css                 All styles. Fluid sizing tokens (--fs, --btn-h, --gap) at the top; print styles at the end

  model/                     Plain data and rules, no DOM
    types.ts                 Tag, Session, StatLine, StatsData, Settings…
    tag-flow.ts              The guided tagging questions: nextQuestion(), Skip, rewind, edit, points
    session.ts               createSession, normalizeSession (old files), gameLabel, numbering
    describe.ts              "They have the ball · BLOB · Box · #3 Brooks · Made 3"

  film/                      Opening game film
    zip.ts                   Read-only ZIP reader (stored, deflated, ZIP64)
    sources.ts               Files/folders/ZIPs → playlist (natural order: clip 2 before clip 10)
    match.ts                 Re-attach film to a saved game by name + size; find a tag's clip
    drop.ts                  Drag-and-drop, including dropped folders

  data/                      Stats and files
    csv.ts                   CSV/TSV parse + write (quotes, delimiter detection)
    columns.ts               Stat column aliases ("3PA", "3PT Att"…), header-row detection
    stats.ts                 Tables → player lines; per-game math; Last game / Last 3 / Season views; roster
    parse-xlsx.ts            .xlsx without a library (it's a ZIP of XML)
    parse-xml.ts, xml-text.ts  XML stat exports → tables; tiny XML reader
    playlog.ts               Tag ⇄ play-log CSV row (Scouting Report Builder columns)

  analysis/                  The "edge"
    rules.config.ts          ALL thresholds (checklist rules, trends, confidence 15/6, cut-up seconds)
    checklist.ts             Stats → "Watch for" items; tags → live counts; highlighting
    tendencies.ts            Tags → situation cards, confidence, game-plan keys, still-to-check
    report.ts                Everything → 3-page report sections

  state/
    store.ts                 Observable store
    app.ts                   Screen, open film, recent games, pending cut-up
    session-controller.ts    The open game: update() with undo labels, undo(), autosave
    storage.ts               IndexedDB autosave (last 20), session file save/open, downloads

  ui/                        Screens and pieces
    home.ts                  Home: continue, 3 steps, files
    film-screen.ts           Film + side panel + shortcuts + cut-ups
    player.ts                Video player, timeline marks, speed, slow-mo, playlist
    tagger.ts                "Tag this possession" panel (buttons, breadcrumb, number pad, notes, edit/delete)
    taglist.ts               Recent tags, Jump/Edit, Undo
    checklist-panel.ts       "Watch for" panel with verdicts and Show me
    cutup.ts                 Back-to-back playback with Previous/Replay/Next/Exit
    tendencies.ts            "Their tendencies" screen
    report.ts                Editable report + Print / Save PDF
    stats-dialog.ts          Load their stats (files or paste, preview, fix columns, totals vs averages)
    settings-dialog.ts       Auto-pause, cut-up seconds
    help.ts                  "How to download film from Hudl" + shortcuts
    dialog.ts, toast.ts, top-bar.ts, shortcuts.ts, stats-view-toggle.ts, dom.ts, screen.ts

tests/                       Vitest unit tests + tests/e2e (Playwright smoke test)
sample/stats/                Sample season and game-by-game stats for trying the app
scripts/make-sample-film.mjs Generates short sample clips
```

## 6. How the important parts work

**Tagging (`model/tag-flow.ts`).** The questions are data. `nextQuestion(answers)` returns the next question, or `null` when the possession is complete. That's what makes the flow branch:
- out of bounds asks for the inbounder;
- half court asks which defense they faced;
- half-court man asks about ball-screen coverage;
- "Fouled" asks how many free throws were made;
- points scored on defense asks who got beat.

The tag is time-stamped at the first tap. With auto-pause on, the film pauses then and resumes when the possession saves.

**Tag fields = play-log columns:** `num, film, t, GAME, O/D, SITUATION, DEFENSE, PLAY, INBOUNDER, PLAYER, RESULT, PTS, SHOT ZONE, COVERAGE, DEFENDER, NOTE`. RESULT values are `Make 2`, `Make 3`, `Miss 2`, `Miss 3`, `Miss`, `TO` and `FT x/y`.

**"Watch for" rules (`analysis/checklist.ts` + `rules.config.ts`).** Player rules only apply to players averaging 8 or more minutes, or the top 8 if there are no minutes:
- **Top scorer:** the top scorer, or anyone with 20%+ of team points.
- **Thresholds:** 3+ threes a game, 4+ free throws, 2.5+ turnovers, 3.5+ assists, 2+ offensive rebounds, 3+ fouls, 1.5+ blocks.

Team rules:
- threes make up 38%+ of shots;
- 9+ offensive rebounds;
- 15+ turnovers;
- 8+ steals;
- assists on fewer than 45% of baskets.

With game-by-game stats, trend rules flag:
- minutes up or down by 50% or more;
- points 8 or more away from average;
- a starter who didn't play;
- team turnovers or threes far from average.

Seven "always check" items appear every time. The live count says "Looks confirmed" at 3 matching possessions, but only the coach marks an item confirmed.

**Confidence.** Strong is 15+ possessions, Some is 6–14, and Thin is under 6. Thin findings are shown in grey and are **never** used for game-plan keys (there's a test for this).

**Stats import.** The importer:
- finds the header row, even under a title row;
- matches column names through aliases;
- splits combined columns like "5-11";
- skips Team/Totals rows;
- guesses season totals vs per-game averages (the coach can switch it);
- treats several files without a date column as one file per game.

A "Fix the columns" panel lets the coach correct a column that was matched wrong.

## 7. Testing

- **92 unit tests** (Vitest) cover the ZIP reader (including ZIP64), playlists, CSV, play log, stats parsing (CSV, `.xlsx`, XML), checklist rules, live counts, trends, tendencies, game-plan keys, the report, undo, session files and film matching.
- **Browser smoke test** (Playwright, Chrome and WebKit): open film, tag 3 possessions (mouse, number pad, new play name, keyboard only), undo one, export the CSV and check every column, reload, and continue the saved game.
- **Layout check:** checked by hand in Chrome and WebKit at 1280×720, 1440×900, 1920×1080 and 1024×640. The film screen has no page scrolling and nothing is cut off at any of them.

## 8. Known gaps and next steps

- **Scouting Report Builder file:** the spec said to port parsers and the report from `reference/scouting-report-builder.html`, but that file was never in the folder. The stats importer and report were written from scratch to match the spec. If you add the file, compare the report layout and column names against it.
- **Older formats:** `.xls` and Apple Numbers files aren't read directly. The app tells the coach to save as CSV.
- **Hudl help page:** the steps describe Hudl in general terms, because Hudl changes its menus. Check them against your account.
- **Shot zone (tap on the court)** is planned for v2. The `SHOT ZONE` column is in the CSV but left empty.
- **Hosting:** Vercel is used. GitHub Pages deploy is also wired in `.github/workflows/ci.yml` but stays off unless the repo variable `PAGES_ENABLED` is set to `true`; leave it off so coaches have one link.
- **Later ideas from the spec:** typing a box score into the app, scout-team cards, merging several coaches' session files, and an iPad layout.
