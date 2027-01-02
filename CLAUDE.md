# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A small static site of learning games for one kid (early elementary), served from GitHub
Pages. No build step, no dependencies, no tests, no framework. `index.html` at the root is the
menu; each game is a single `games/<name>/index.html` holding its own CSS, SVG/emoji art and JS
in one `<script>` IIFE, on top of four shared files in `shared/`. Two games have extra files:
silly-stories keeps its story DSL in `games/silly-stories/stories.js` and one story per file in
`games/silly-stories/stories/`, and mech-pilot keeps its word list in `games/mech-pilot/words.js`. `games/_template/` is not a game — it is the
skeleton you copy to start one; `docs/adding-a-game.md` is its reference.

**What is shared and what is copied is a deliberate line: share what must stay identical
across games, keep in the game what is allowed to differ.**

Shared (`shared/`, load in this order):

| file | what it owns |
|---|---|
| `storage.js` | `window.storage` — a promise-based `get`/`set`/`delete` over `localStorage`, prefixed `learning-games:`, no-ops safely when storage is blocked — and `window.Family`: whose save it is, and syncing it between devices |
| `kit.js` | `window.Kit` — `store` (JSON + in-memory fallback), `ri`/`pick`/`shuffle`, `debounce`, `audio`/`tone`, `say` (optional 4th arg `{onend, onboundary, onerror}`, returns the utterance) and `hush`, and the `sound`/`speech` enable flags |
| `voice/` | the spoken clips and `clips.js`, which lists them. Generated, so don't edit; only a game that loads `clips.js` (after `kit.js`) uses them |
| `grownups.js` | `window.Grownups` — the math gate and the whole grown-ups panel |
| `kit.css` | the panel's chrome, every class prefixed `gu-`, themed by `--kit-*` vars |

In the game: art, layout, colour theme, all kid-facing copy, and the progression logic. Those
are meant to differ per game — do not push them into `shared/`.

Classic scripts that hang a global off `window`, never ES modules: modules are blocked by CORS
on `file://`, and the games should still run when opened straight off the filesystem.

## Running and checking

No build, lint or test commands exist. To see a change:

```bash
python -m http.server 8777        # from the repo root
# then open http://localhost:8777/games/<name>/
```

Use a server, not `file://` — the Chrome tool refuses `file://` URLs.

**Editing a file in `shared/` and not seeing the change is almost always the browser cache**
(a cache-busting query on the HTML doesn't help — the stale copy is the CSS/JS). Force it:

```js
await fetch('/shared/kit.css', {cache:'reload'}); location.reload();
```

Syntax-check a game without a browser:

```bash
python -c "import io;s=io.open('games/coin-shop/index.html',encoding='utf-8').read();io.open('c.js','w',encoding='utf-8').write(s.split('<script>')[-1].rsplit('</script>',1)[0])"
node --check c.js && rm c.js
```

Driving a game from the browser tool is easiest via `javascript_tool` clicking real elements
(`document.querySelector('#payBtn').click()`), since all game state lives in a closure.

Careful when clearing a game's saved progress (on a device with no family code): every game re-saves on `beforeunload`, so
clearing `localStorage` then reloading restores it. Navigate to another page of the same
origin first, clear there, then navigate back.

## Publishing

Pushing to `main` updates both copies of the site: GitHub Pages, and
`learning-games.adamcharlton.dev` through Cloudflare Workers Builds (`wrangler.jsonc`). Only what
`.assetsignore` lets through goes to the second one, so a new top-level folder the games need has
to be added there. The sync Worker in `_sync/` is not part of this; deploy it by hand.

## Persistence

Games talk to `Kit.store` (`get` parses JSON, `set` stringifies, `del`), which falls back to
memory so a game still plays through a session when storage is blocked; `Kit.store.ok` says
whether it's really saving, and the panel tells the parent when it isn't.

One key per game: `deepdive-progress`, `lettertrain:v1`, `coinshop:v1`, `sillystories:v1`,
`robotfactory:v1`, `mathracers:v1`, `wordtrain:v1`, `mechpilot:v1`,
`sightspeedway:v1`.
`storage.js` namespaces those per boy (`kid:<id>:<key>`) once a family code has been entered on
the menu; games never see that. Without a code everything is plain, unsynced `localStorage`.

**Sync.** Saves go to `localStorage` first, then to the Worker in `_sync/` (its README covers
running, deploying and restoring an old copy). The site is served from both
`learning-games.adamcharlton.dev` and GitHub Pages, and both are in the Worker's `ORIGINS`. When
devices disagree, the one he *played* last wins and the other copy goes to `history`. What that
means for a game:

- With a boy picked, saves only count within 5 minutes of a tap or key, so timer and `beforeunload` saves
  from an idle page are ignored. Synthetic `.click()`s count as taps.
- The page reloads itself if a newer save arrives from elsewhere, so a game must resume from
  its saved state.
- A fact about the computer rather than the boy goes under a `device:` key, which is never
  synced (mech-pilot's keyboard test).
- To start over in code, `del` or set fresh state; both reach his other devices.
- Never put the family code or the boys' names in this repo. It's public.

Bump the suffix or migrate defensively (`Object.assign(freshState(), saved)`, backfilling new fields) — kids'
progress should survive a code change.

## The shared idea: the game reads the kid, not a level select

Every game measures ordinary play and moves difficulty itself. The mechanism differs per game
but the contract is the same — no menus of levels, no score to chase, and it can move *down*:

- **deep-dive-math** — depth is the ladder. Right answers add metres, wrong ones subtract, and
  crossing a `ZONES[]` threshold changes both the problem generator and the scenery. Per-fact
  timing (`facts[key].avg`) resurfaces facts that are slow, not just wrong — slow is the signal
  that a fact isn't automatic yet.
- **letter-train** — per-glyph `{streak, right, wrong, mastered}`. Three in a row masters a
  letter and introduces the next one from `INTRO_ORDER`; mastered letters stay in as
  distractors. Lookalike letters are held back until 4-choice rounds.
- **coin-shop** — a rolling window of the last N purchases. Three stages (running total → fewest
  coins → no total); promote on 7-of-8 clean, demote on ≤2-of-6, and a separate price-difficulty
  rung moves on 5-of-6 / 2-of-6. Stage changes clear the window so the next judgement is fresh.
- **silly-stories** — per word *type* (`adjective`, `verbing`, `plural`…), not per word:
  `{right, wrong, own, help, streak, miss, mode}`. Two of his own right-kind answers in a row
  and that type's word list switches off (`mode:"bank"` → `"type"`); two wrong-kind answers and
  it comes back. A separate rung picks which story levels he's offered, on how much of the last
  two stories he typed instead of tapped (≥70% up, ≤34% down). A word the lists don't know is
  neutral — never wrong — so made-up words cost him nothing.

- **robot-factory** — four stages of what the game *asks*: count the array, then the same
  problem with the robots hidden, then a missing factor (`4 × ? = 20`), then both factors his
  to choose. Promote on 7-of-8 clean, demote on ≤2-of-6, with a separate number-size rung on
  5-of-6 / 2-of-6. Per-fact timing keys `4×5` and `5×4` together, since to a kid learning them
  they are one fact — the same grid turned sideways.
- **mech-pilot** — touch typing, keyboard required. Per *key*: the last 20 attempts (hit/miss +
  ms) give a mastery score, 80% first-try accuracy + 20% speed (full at ≤1.5 s median). Weighted
  picks favour low-mastery keys, decayed 2 points per day unpractised. Twelve `SECTIONS` of keys;
  the next unlocks when 85% of unlocked keys are 80+, none under 60, 20 tries each, *and* he beats
  a Sector Boss at 85%. The way down is repair mode: three keys under 60 pauses new keys until
  they recover. Every mission starts by holding the 8 home keys (falls back to F+J+space when the
  keyboard can't register 8 at once — tested on first run, stored as `rollover`).

- **word-train** — letter-train's yard and train, but for reading short-vowel words. Three
  kinds of question, mixed: hear a word and find it, read a word and find its picture, see a
  picture and find its word. Only the hearing kind ever says the answer. The six stages are
  how close the other cars are to the answer: different first letters → same start (cat/cap)
  → only the vowel changes (hat/hot/hut) → one letter anywhere, then the same two ends of
  that for four-letter words. Each stage is an ordered list of distractor rules in `RULES`,
  falling back when a word lacks close neighbours (picture cars need a picture too, so they
  fall back most). Promote on 7-of-8 clean, demote on ≤2-of-6. A wrong pick is filed by where
  it parted from the answer (`misses.start/end/middle`), which is what the panel reads to
  tell the parent whether he's guessing after the first letter.

- **math-racers** — the one deliberate exception to "no level select": he picks a circuit
  before each race (bronze: adding within 10, silver: teen + one, gold: subtracting under 10,
  platinum: teen − one). It's a drag race where speed decays on its own and each right answer
  is a boost, so the race clock *is* the fluency measure. What still moves by itself is the
  rival car's pace, kept per circuit and nudged after every race (a win speeds it up, losing
  by 35%+ slows it) so he wins some and loses some. `TAU`/`BOOST`/`DIST` are tuned by
  simulation so a ~3s-per-answer pace finishes in about 15 answers; `RIVAL_PACE` is the
  answer pace that ties each rival time, from the same simulation — retune both together.

- **sight-speedway** — word-train's three kinds of question, aimed at *speed* instead of
  look-alike letters: he can already sound words out, and this is the step to reading them
  at a glance. Only a small working set is new at once (Auto: 2, dropping to 1 while he's
  missing a lot); new words come round ~60–75% of turns with known ones between. Words come
  in from `MAIN` in order (short-vowel words mixed with common and tricky words), with the
  `PAIRS` list (sh/ch/th/ck, then blends) held back until the parent turns it on. A word is
  known when 4 of its last 5 *test* questions were right and under `fastMs` (default 2.5s).
  The test is reading it to find its picture, or hearing it if it has no picture. Its car then
  goes in the garage. The way down: 2 of the last 3 wrong or slow sends it back to practice
  ("pit stop"), and it takes a working-set slot, so no new words come in until old ones
  recover. On hear questions the clock starts when the voice finishes. A race is 15 answers
  and only moves forward: fast answers go turbo, and nothing crashes.

When adding progression: require a *window* of evidence (not one right answer), include a
demotion path, and celebrate a promotion with an overlay that explains the new rule in the
kid's words.

## The story DSL (silly-stories)

`games/silly-stories/stories.js` owns the word types, the parser and the fill-in; a story is a
single `Stories.add(\`…\`)` in its own file under `stories/`, wired up with a script tag in the
game's `index.html`. The header comment in `stories.js` is the authoring reference — keep it
accurate, it is what makes adding a story a copy-paste job. In short: `key: value` header lines
(title, emoji, about, level 1–3), one blank line, then the story, with `{adjective}`,
`{adjective: your own question}`, `{name #hero}` to name a blank and `{#hero}` to use that same
word again. An unknown type becomes the question and is guessed at, so anything you write works.
`a`/`an` and the capital letter at the start of a sentence are fixed when the word goes in.

The types are shared by the parser, the word lists the kid can tap, and the part-of-speech
check behind the progression — adding a type means adding its `words` list too, since an empty
list means no chips to tap and no way to tell a right-kind answer from a wrong-kind one.

## The grown-ups panel

`shared/grownups.js` owns the shape so every game's panel is the same: a random `a × b` (3–9)
gate, then a sheet. A game supplies only content, through a builder function that is re-run
every time the panel redraws:

```js
Grownups.open(function(){
  return {
    title, intro,
    stats:    [{value, label}],              // a few big plain-language numbers
    sections: [{title, html} | {title, node}],   // node for interactive game-built content
    settings: [{label, hint, value, options:[{value,label}], onPick(v){…}}],
    footer,                                  // e.g. the "not saving in this window" note
    closeLabel, onClose(){…},
    reset: {label, confirm, run(){…}}        // runs INSTEAD of onClose — resume play in run()
  };
});
```

`Grownups.refresh()` redraws after a game-built node changes something; `Grownups.isOpen()` is
what a game's keydown handler and round loop check before reacting.

What the content must carry, in this order and this voice:

1. A one-line framing that this is measured from play — *"nothing here is a test."*
2. The `stats` row.
3. **What the numbers mean for a kid this age** — the most valuable part. Name the actual skill
   and the sticking point (slow-but-correct facts aren't automatic yet; he walks past the
   quarter because counting by 25s is a separate skill), not just percentages.
4. `settings` covering *everything the game auto-adjusts*, with an "Auto" option selected by
   default, plus sound/speech toggles where the game has them.
5. `reset`, always behind its `confirm`.
6. `footer` with the storage warning when `Kit.store.ok` is false.

Settings save immediately — no Save button, no modals inside modals. A game mirrors its own
persisted toggles onto `Kit.sound.enabled` / `Kit.speech.enabled` in an `applySettings()` it
calls at boot and from `onPick`; the game's saved state stays the source of truth.

Copy refers to the child as "he/him" throughout, addresses the parent as "you", and avoids
edu-jargon. Kid-facing text is short, concrete and never scolds ("It was 7. Try the next one.").

## Front-end conventions

- Kid-facing screens are full-viewport `height:100dvh` flex columns that never scroll;
  `overflow:hidden` on body, `touch-action:manipulation`, `-webkit-tap-highlight-color:transparent`.
- Everything is sized with `clamp()` so one layout covers phone → tablet → desktop.
- Art is inline SVG or emoji — no image files, no icon fonts. Favicon is an emoji in an
  SVG data URI in `<link rel="icon">`.
- Fonts: the menu and deep-dive `@import` Fredoka + Nunito; letter-train and coin-shop use a
  system stack. Either is fine, but pick one per game and stay with it.
- Sound effects are `Kit.tone()` (WebAudio oscillators, never audio files) and speech is `Kit.say()`.
- word-train and sight-speedway speak with clips made by `_voice/make.py`; the other games use the
  device's voice. **After changing a word list or anything those two say, run
  `_voice/.cache/venv/Scripts/python _voice/make.py`** (new phrases go in `_voice/phrases.txt`
  first), or that line drops back to the device's voice. `_voice/README.md` covers fixing a word.
  Both fail silently. `AudioContext` needs a user gesture, so call `Kit.audio()` on the first tap.
- Every game ends with `@media (prefers-reduced-motion:reduce){*{animation:none!important;
  transition:none!important;}}` for its own animations; `kit.css` covers the panel.
- Keyboard support alongside touch (digits/Enter/Backspace in deep-dive; coin keys in coin-shop).
- Back link to `../../` in the top-left of every game.

## Adding a game

**Copy `games/_template/` to `games/<name>/`, search it for `REPLACE`, and read
`docs/adding-a-game.md` — between them you should not need to open another game.**
The template is a working game with the whole skeleton wired; the doc has the exact
`Kit` / `Grownups` signatures and the gotchas behind them. The underscore keeps the
template out of the published site, so leave it there.

In outline:

1. `games/<name>/index.html` with, in the head:

   ```html
   <script src="../../shared/storage.js"></script>
   <script src="../../shared/kit.js"></script>
   <script src="../../shared/grownups.js"></script>
   <link rel="stylesheet" href="../../shared/kit.css">
   ```

   `kit.css` must come before the game's own `<style>`, so the game's `.btn` rules win and the
   panel's buttons look like the rest of that game.
2. Theme the panel by setting the thirteen `--kit-*` vars in the game's `:root` (listed in
   `docs/adding-a-game.md`, and already in the template) and wire the grown-ups button to
   `Grownups.open(panelConfig)`. Define `.btn`, `.btn.quiet`, `.btn.ghost` and `.btn.danger` —
   the panel emits those classes on its own buttons so they match the game.
3. Add a card to the root `index.html`: an `<li><a class="card <accent>">` with a 16:9 inline
   SVG `.art`, title, one-sentence description in the same voice, a `.go` link line, and two
   `.tag` chips naming the skills. Add the `.<accent> .art/.go/.tag` colour block next to the
   other per-game accents.
