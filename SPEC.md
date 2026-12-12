# Film Room — Build Spec (v1)

A film-study app for high school basketball coaches. Open the opponent's exported game film, watch it in the app, tap a few big buttons for each possession, and see a live "what to look for" checklist built from their stats. When you're done, it fills in the scouting report.

Working name: **Film Room** (rename any time).

---

## 1. Who it's for and the #1 design rule

The first user is the head coach, running it on his MacBook. After it's proven on a game or two, the rest of the staff will use it, **including older coaches who aren't comfortable with technology.**

**Design rule: if a coach who struggles with technology can't use it without help, it's wrong.** Every decision below follows from that.

**Product rule: this is not another Hudl.** The goal is a faster scouting report and a real edge from knowing the opponent's tendencies. The video player exists only so tagging is fast; build the minimum player that does that well. Don't build drawing tools, camera angles, clip editing, sharing with players, uploads or accounts. Every hour goes to: the "Watch for" checklist (§5), the **Their tendencies** screen (§5b) and the scouting report (§8).

- **One window.** Film, buttons and checklist are all on one screen. No switching apps, no tabs to hunt for.
- **Big, labeled buttons for everything.** Keyboard shortcuts are an optional speed-up, never the only way. Show each shortcut on its button (e.g. `Play ␣`).
- **One question at a time.** Tagging a possession walks the coach through 2–4 taps, then saves itself. "Skip" is always there.
- **Nothing to save, nothing to lose.** Autosave after every tap. A big **Undo** button is always visible.
- **Nothing to install for staff.** It's a web page. Staff open a bookmark (GitHub Pages) or double-click one file. Film and data never leave the computer.
- **Plain words.** "They have the ball" not "O/D". "Turnover" not "TO" on buttons. Numbers on screen get labels.
- **Readable.** Body text ≥ 18px, buttons ≥ 48px tall, high contrast, no hover-only or right-click features, no required drag-and-drop (drag is a bonus).
- **Fits every laptop screen**, from a small 11–13" laptop (about 1280×720 usable) up to large 16–17" and external monitors (1920×1080+), without scrolling on the film screen. The layout scales fluidly: video, side panel and text grow on big screens and tighten on small ones, and nothing gets cut off or overlaps. Also works when the browser window is not full screen (down to about 1024×640).

---

## 2. How a coach uses it (the whole workflow)

**Home screen has three big numbered steps:**

1. **Load their stats** (optional but recommended): import box scores (CSV/Excel from Hudl, MaxPreps, or a stat sheet). Builds the "Watch for" checklist.
2. **Open the game film**: the file downloaded from Hudl, either one MP4 or a ZIP of clips (open the ZIP directly; read its entries in the browser, no unzipping), or a folder of clips.
3. **Watch and tap**: goes to the film screen.

Plus: opponent name and game date at the top, and **Continue where you left off** if there's a saved session.

**Getting film out of Hudl (one-time step per game):** coaches and admins can download video from Hudl. A download is either a single MP4 of the game or a ZIP of individual clips. The app opens either one directly. For a ZIP, read the clip entries in the browser (stored entries via `File.slice`, deflated ones via `DecompressionStream`) so nobody has to unzip anything. Ship a one-page "How to download film from Hudl" help screen in the app (step 6 below).

---

## 3. The film screen

```
┌──────────────────────────────────────────┬─────────────────────────┐
│                                          │  TAG THIS POSSESSION    │
│                                          │  (one question at a     │
│               VIDEO                      │   time, big buttons)    │
│                                          │                         │
│                                          ├─────────────────────────┤
│                                          │  WATCH FOR  (checklist) │
├──────────────────────────────────────────┤  live counts, confirm   │
│ ⏪ 5s   ▶ Play ␣   5s ⏩   Speed 1x   🐢   ├─────────────────────────┤
│ ───●──────|──|────|───── timeline + tags │  LAST 5 TAGS   [UNDO]   │
└──────────────────────────────────────────┴─────────────────────────┘
```

- Video ≈ 65% of the width, side panel ≈ 35%.
- Under the video: **Back 5s**, **Play/Pause**, **Forward 5s**, **Speed** (0.5× / 1× / 1.5× / 2×), **Slow-mo** toggle (0.5×).
- Timeline shows a small mark for every tagged possession. Click a mark → jump there.
- Folder of clips = playlist in natural filename order (clip 2 before clip 10). Show "Clip 14 of 112". Auto-advance to the next clip.
- **Auto-pause** (on by default, toggle in settings): the film pauses when the coach taps the first tagging button and resumes when the possession is saved.

### Keyboard shortcuts (optional extras)

| Key | Action |
|---|---|
| Space | Play / pause |
| ← / → | Back / forward 5 seconds |
| ↓ | Slow-mo on/off |
| 1–9 | Pick the matching button in the current tagging question (buttons are numbered) |
| S | Skip this question |
| Backspace / ⌘Z | Undo last tag |
| N | Next clip (playlist) |

Shortcuts must not fire while typing in a text box.

---

## 4. Tagging a possession (guided flow)

Every possession is saved as one row with the **same columns the Scouting Report Builder already reads** (see §7), so tags feed the scouting report with no conversion.

The tag is time-stamped at the **first tap** (`t` = current video time, plus which clip). The flow then asks one question at a time. Each answer jumps straight to the next question. The last answer saves the possession.

**Question 1: Who has the ball?** → `They have the ball` · `We're watching their defense`

**If they have the ball (O row):**

1. **Situation:** Half court (default, highlighted) · Fast break · Baseline out of bounds · Sideline out of bounds · Breaking a press
2. **Defense they faced** (half court only): Man · Zone · Skip
3. **Inbounder** (out-of-bounds only): jersey buttons (from the stats roster; otherwise a number pad)
4. **Play:** buttons for plays already named this game, plus `+ New play name…` (type once, then it's a button) · Skip
5. **Who finished it:** jersey buttons · Skip
6. **Result:** Made 2 · Made 3 · Missed 2 · Missed 3 · Turnover · Fouled → *(if fouled)* FTs made: 0 · 1 · 2 · 3 → **saved**

**If it's their defense (D row):**

1. **Situation:** Half court (default) · Full-court press · Baseline out of bounds · Sideline out of bounds · Fast break against them
2. **Their defense:** Man · 2-3 Zone · 1-3-1 Zone · Other zone… · Full-court man · 1-2-1-1 press · 2-2-1 press · Other… (custom names become buttons)
3. **Ball screen defense** (half-court man only, optional): Hedge · Switch · Go under · Drop · No ball screen/skip
4. **Result:** Scored 2 · Scored 3 · Missed · Forced turnover · Fouled (+ FTs made)
5. **Who got beat** (only if points scored, optional): their jersey buttons · Skip → **saved**

Rules:
- Show a breadcrumb of answers so far ("They have the ball › Half court › Man › Horns") with each step tappable to change it.
- After saving: brief green "Saved ✓ #23" toast, panel resets to Question 1, film resumes.
- **Optional note** button on every possession (free text).
- Possession numbers count up (#1, #2, …) and show in the tag list.
- Tag list (last 5, expandable to all): `#14 · 2:31 · They have the ball · BLOB · Box · #3 · Made 3` with **Jump** and **Edit** buttons. **Undo** removes the most recent tag.
- When a checklist item relates to the situation just chosen (e.g. BLOB), highlight it in the Watch For panel. This is the "what to look for while I'm watching" prompt.

---

## 5. The "Watch for" checklist (stats → what to look for)

Built from the opponent's stats, shown beside the film, updated live as possessions are tagged.

Each item has:
- **Why it's on the list** (the stat): "#3 Brooks takes 6.8 threes a game, makes 39%"
- **What to look for** (1–3 questions): "Catch-and-shoot or off the dribble? Which spots? Who screens for him?"
- **Live count from tags**, if tags can measure it: "Seen so far: 5 three-point attempts, 4 from the corner"
- **Coach's verdict buttons:** `Confirmed` · `Not really` · `Not sure yet`, plus an optional note
- **Show me** button: plays every tagged possession that matches, back to back (cut-up, §6)

Order: by priority (below), then "always check" items. Confirmed items get a check mark and move into the scouting report draft.

The app suggests "Looks confirmed: 3+ matching possessions" once a live count reaches 3, but only the coach marks it confirmed.

### Rules (v1)

All thresholds live in one config file so they're easy to tune. `g` = per game. Player rules only apply to players with meaningful minutes (≥ 8 mpg or top 8 in minutes if minutes aren't available).

| Trigger (stat) | Watch for | Live count from tags |
|---|---|---|
| Player is top scorer or ≥ 20% of team points | How do they get him the ball? Is he the first option out of timeouts and to start halves? | Possessions he finished, by play |
| Player 3PA ≥ 3/g | Catch-and-shoot or off the dribble? Which spots? Who screens for him? | His 3PA by play |
| Player FTA ≥ 4/g | How does he get fouled: drives, post-ups, offensive boards? | His "Fouled" results |
| Player TO ≥ 2.5/g | How does he turn it over: pressure, bad passes, charges? Which hand? | His turnovers |
| Player AST ≥ 3.5/g, or team assist leader | What does he look for first? Does he drive to pass or to score? | Possessions he finished |
| Player OREB ≥ 2/g | Does he crash every shot? From where? Who boxes him out? | (manual verdict) |
| Player PF ≥ 3/g | What gets him in foul trouble? Who should we attack him with? | D rows where he got beat |
| Player BLK ≥ 1.5/g | Does he leave his man to block? Pump-fake chances? | (manual) |
| Team 3PA ≥ 38% of shots | Which sets create their threes? Kick-outs or screens? | All 3PA by play |
| Team OREB ≥ 9/g | Who crashes: bigs only or guards too? | (manual) |
| Team TO ≥ 15/g | Live-ball (steals) or dead-ball turnovers? Against which defense? | All turnovers by defense faced |
| Team STL ≥ 8/g | When do they press or trap? After made baskets? Which press? | D rows with full-court press |
| Team assists on < 45% of baskets | Isolation-heavy? Who creates? | Possessions by finisher |

**Trend rules (needs game-by-game stats):** compare the selected game ("Last game" by default) to the season average:
- Minutes up or down ≥ 50% → "Role change? Injury? New starter?"
- Points ≥ 8 above or below his average → "Hot night or how was he defended?"
- Starter who didn't play → "Injury? Who replaced him?"
- Team turnovers or 3PA far from average → "What changed: the defense they faced?"

**Always-check items** (shown every time, no stats needed):
- First possession of each half (scripted plays?)
- After timeouts
- Baseline and sideline out of bounds: who inbounds, first look
- Do they press after made baskets?
- How do they guard ball screens?
- End of quarters and late-game sets
- Who guards their best player's matchup on our team?

**Stats view toggle:** `Last game` · `Last 3 games` · `Season` (only when game-by-game stats are loaded; season totals alone = Season only, no trend items).

---

## 5b. "Their tendencies" screen (the edge)

A screen that turns tags + stats into plain-English "when this happens, they do that" findings, each with how much evidence backs it.

- **Cards in a 2-column grid**, one per situation: Baseline out of bounds, Sideline out of bounds, Half court vs man, Half court vs zone, Fast break, Breaking a press, Their half-court defense, Their full-court press, Their BLOB defense, Who to attack, plus a card per top player.
- Each card: situation label · **one-sentence headline** ("Box to #3 Brooks for a corner 3") · 1–2 sentences with the numbers in plain words (counts, "points per possession") · **confidence** · `Show me the clips` (cut-up, §6).
- **Confidence** from the number of possessions behind it: **Strong** 15+, **Some** 6–14, **Thin** under 6 (thresholds in `rules.config.ts`). Thin findings are shown but grey, never used for the game plan.
- Headlines are generated from the play log the same way the Scouting Report Builder does (top play by frequency, main option = most common finisher + shot zone, points per possession, turnover rate, inbounder share, defense mix and points allowed by defense, defender who gave up the most).
- **Game plan draft** panel: top 5 keys ranked by priority (same insight logic as the Builder's "Keys" / "What must we do to win"), then **Make scouting report**.
- **Still to check on film**: always-check items with zero or Thin evidence ("After timeouts: none tagged yet").
- Reached from the film screen's top bar (`Their tendencies`) at any time; updates live.

---

## 6. Cut-ups ("Show me")

- From a checklist item or a filter (player, situation, play, result), build a list of matching possessions.
- Play each one from **10 seconds before** to **3 seconds after** its tag time (both adjustable in settings), back to back.
- Big buttons: Previous · Replay · Next · Exit cut-up. Shows "3 of 9".
- This is also how a coach shows players a set in film session.

---

## 7. Data

### Session (one per opponent game watched), autosaved

```json
{
  "id": "uuid",
  "opponent": "Riverside Hawks",
  "gameLabel": "vs Central 12/5",
  "createdAt": "ISO date",
  "films": [{ "name": "clip_001.mp4", "size": 123456, "duration": 9.4 }],
  "roster": [{ "num": "3", "name": "Jaylen Brooks", "pos": "SG" }],
  "stats": { "players": [], "games": [] },
  "tags": [ { "...": "see tag" } ],
  "checklist": { "itemId": { "verdict": "confirmed", "note": "" } },
  "settings": { "autoPause": true, "cutBefore": 10, "cutAfter": 3 }
}
```

### Tag = one possession (same columns as the Scouting Report Builder play log, plus time and film)

| Field | Values |
|---|---|
| `num` | 1, 2, 3… (possession number) |
| `film`, `t` | clip/file name, seconds into it |
| `GAME` | session gameLabel |
| `O/D` | `O` (they have the ball) / `D` (their defense) |
| `SITUATION` | Half Court, Transition, BLOB, SLOB, Press Break (O) · Half Court, Full Court, BLOB, SLOB, Transition (D) |
| `DEFENSE` | Man, 2-3 Zone, 1-3-1 Zone, 1-2-1-1 Press, Full Court Man, custom… |
| `PLAY` | set name |
| `INBOUNDER` | jersey # |
| `PLAYER` | jersey # who finished |
| `RESULT` | Make 2, Make 3, Miss 2, Miss 3, TO, FT x/y |
| `PTS` | points on the possession |
| `SHOT ZONE` | (v2: tap-on-court) |
| `COVERAGE` | Hedge, Switch, Under, Drop |
| `DEFENDER` | jersey # who got beat |
| `NOTE` | free text |

### Storage
- Autosave the session to **IndexedDB** after every change (use `idb-keyval`). Keep the last 20 sessions; Home lists them.
- Browsers can't reopen a video file on their own. On **Continue**, say: *"Open 'Riverside vs Central.mp4' again to keep watching"*, match by name + size, and re-attach tags. If the name matches but the size doesn't, warn but allow it.
- **Export:**
  - `Download play log (.csv)`: exact columns above. Loads straight into the Scouting Report Builder.
  - `Save session file (.json)`: backup / move to another computer / share with staff later.
  - `Open session file`: import.

### Stats import
Reuse the parsing and stats code from `reference/scouting-report-builder.html` (CSV, tab-separated, .xlsx with no library, Hudl/Sportscode XML, header-row detection, column auto-matching with aliases, per-game averages toggle, combined "5-11" columns, totals-row skipping). Port it into modules; don't rewrite from scratch.

Game-by-game stats: one row per player per game with a `GAME` or `DATE` column, **or** one file per game (use the file name as the game). Season totals: one row per player.

---

## 8. Scouting report hookup

- **v1:** "Download play log (.csv)" → load it in the existing Scouting Report Builder with the stats.
- **v1.1:** port the report into this app: **Make scouting report** fills the 3-page template from stats + tags + confirmed checklist items + notes, editable, Print / Save PDF. Confirmed checklist items and their notes go into the matching sections (player items → starters/subs lines, press items → Full Court Defense, etc.).

---

## 9. Tech

- **TypeScript (strict) + Vite.** The code can be as thorough and well-engineered as needed: typed data model, a single store with undo, clear module boundaries, full tests. The *interface* is what stays simple. No UI framework (keeps the single-file build small and fast); UI is built from small typed component modules.
- `npm run dev` → local dev server. `npm run build` → static site in `dist/` (deploy to GitHub Pages later). `npm run build:single` → one self-contained `film-room.html` (via `vite-plugin-singlefile`) that opens by double-click, offline.
- Video: native `<video>` + `URL.createObjectURL(file)`. **Nothing is uploaded anywhere.** Open a folder with `<input type="file" webkitdirectory>`, plus a multi-file picker as a fallback. Accept `.mp4 .mov .m4v`. If a file won't play, show a plain-English message ("This video format won't play in the browser. Try Chrome, or download the MP4 version from Hudl.").
- Must work in current **Safari and Chrome on macOS**.
- **Vitest** unit tests for parsers, stats math, result parsing, checklist rules, CSV export. One Playwright smoke test (open sample video, tag 3 possessions, undo one, export CSV) once the UI exists.
- Accessibility: real `<button>`s, visible focus ring, labels on everything.

### Suggested layout
```
film-room/
  SPEC.md
  reference/scouting-report-builder.html   ← existing tool, source of parsers/report
  index.html
  src/
    main.ts
    state/store.ts        (session state, undo stack, subscribe/notify)
    state/storage.ts      (IndexedDB autosave, export/import)
    data/parse-delimited.ts  data/parse-xlsx.ts  data/parse-xml.ts
    data/columns.ts       (field aliases + auto-matching)
    data/stats.ts         (players, per-game, last game / last 3 / season)
    data/playlog.ts       (tag ⇄ CSV row)
    analysis/rules.config.ts   (all thresholds)
    analysis/checklist.ts      (stats → items; tags → live counts)
    ui/home.ts  ui/player.ts  ui/tagger.ts  ui/checklist.ts  ui/taglist.ts  ui/cutup.ts  ui/help.ts
    styles.css
  sample/  (sample stats + play log CSVs; tests generate a short test video with ffmpeg if available)
  tests/
```

---

## 10. Build order (milestones)

Build one milestone at a time. Stop after each, run tests, and explain how to try it.

**M1: Skeleton + film player** *(tonight)*
- Vite project, Home screen with 3 steps, opponent/date fields
- Open one video or a folder of clips; playlist; controls (buttons + shortcuts); speed; slow-mo
- ✅ Done when: open an MP4 → play/pause with button and Space, ±5s, speed works, clip-to-clip works, looks right at 1280×720, 1440×900 and 1920×1080

**M2: Tagging + autosave** *(tonight if time)*
- Guided tagging flow (§4) with breadcrumb, Skip, auto-pause, toast
- Tag list, Jump, Edit, Undo; timeline marks
- IndexedDB autosave; Continue where you left off (re-open film prompt)
- Download play log CSV
- ✅ Done when: tag 10 possessions in under 2 minutes with mouse only; reload the page and they're still there; CSV loads in the Scouting Report Builder

**M3: Stats + Watch for checklist**
- Port stats import; roster → jersey buttons
- Checklist rules, live counts, verdict buttons, situation highlighting
- ✅ Done when: sample stats produce the expected items; tagging a #3 corner three updates his item live

**M4: Their tendencies + cut-ups + trends**
- "Their tendencies" screen (§5b) with confidence levels and game plan draft
- "Show me" cut-ups; filters
- Game-by-game stats: Last game / Last 3 / Season toggle and trend items

**M5: Scouting report in-app + polish**
- Port the report (§8), help screen with "download film from Hudl" steps, single-file build, GitHub Pages deploy

**Later ideas (not v1):** tap-on-court shot location; type a box score into the app; scout-team cards ("You're #3: …"); combine several coaches' session files and flag disagreements; iPad layout.

---

## 11. Decisions already made (don't relitigate)

- Film plays **inside the app** (not side-by-side with Hudl). One window, one set of shortcuts, timestamps on every tag. Coaches download the film from Hudl first; the app opens the MP4, or the ZIP of clips directly (no unzipping needed).
- Not another Hudl: minimal player; the value is the checklist, tendencies and report.
- Visual reference: the "Film Room app mockup" design (Watch and tag, Their tendencies, Start screen). Match its layout, button sizes and colors (navy #101826 bar, orange #C2410C main actions, Inter + Barlow Semi Condensed).
- Opponent film only for v1 (no self-scout).
- Local-first: no accounts, no server, no uploads.
- Built for the head coach first; staff get it after it's proven.
