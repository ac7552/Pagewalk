# Pagewalk

Read a book, click a paragraph, and step into the scene it describes.

You answer a few questions about a book first: are there dinosaurs, magic folk, talking animals, when is it set, and what is the land like. Then, while you read, any paragraph can open into a 3D place built from its words. The page lifts off, the camera comes down, and you're standing in the clearing, the firelit kitchen or the river bank. You can see why everything is there: the words that set the place, the time and the weather are named, each thing links to the sentence it came from, and the words that were left out are marked with the reason (only said aloud, only a comparison, denied, imagined).

It runs entirely in the browser: no account, no server code, no AI model, and nothing you add leaves your browser. The reading is done by hand-written rules, so the same paragraph and the same answers always build the same scene.

## Running it

The app is plain static files. Browsers won't load its modules from a `file://` address, so serve the folder over http:

```sh
npm run serve          # http://localhost:8080
```

Any static host works the same way (for example GitHub Pages from the repository root). The small server in `tools/serve.mjs` only hands out files. Node is needed for the server and the tests, not for the app itself.

## Using it

- **Library:** three public-domain books, plus anything you add.
- **Reading:** hover over a paragraph (or tap it on a phone) and press **Step in**, or double-click the paragraph. The button also gives a hint of where it leads, such as "forest · night".
- **Inside:** drag to look; **W A S D** or the arrow keys to walk (Shift to run); scroll or pinch to zoom; **Esc** or **← Back** to return to the page. **[** and **]** step to the previous or next paragraph without leaving. Click a thing to see the sentence it came from, or double-click it to walk over.
- **Answers:** asked the first time you step into a book, and changeable at any time from the reader or the scene (**Q**). Changing them rebuilds the scene: with dinosaurs switched on, "a great beast" becomes one.
- **Your own text:** **Add text** in the library takes a pasted passage or a `.txt` file (a Project Gutenberg file works, and its licence text is cut off). It's kept in this browser's storage.
- **F** shows the frame rate, resolution, triangles and how long the scene took to build.

## How it works

| Step | Code | What it does |
| --- | --- | --- |
| Text | `src/text.js` | Splits sentences and words, finds base forms, and marks what's inside speech marks |
| Words | `src/lexicon.js` | About 170 kinds of thing (`oak`, `canoe`, `iguanodon`, `fairy`…) with the words for each and the places they suggest |
| One paragraph | `src/read.js` | Finds the things and decides which are really there. Leaves out what is only said aloud, compared ("eyes the colour of a glacier lake"), denied ("there was no boat"), imagined, possible, looked for, or describing another word ("stone wall"). Reads counts, sizes, colours, where things are ("behind us", "on the table"), the time of day and the weather |
| The story so far | `src/story.js` | Carries the place, time, weather, people and things from paragraph to paragraph, and decides when the place has changed |
| Answers | `src/profile.js` | The opening questions and what they change |
| Layout | `src/layout.js` | Turns a scene into a world: the lie of the land, water, a room if indoors, and a place, size and facing for everything. The same scene always gives the same world |
| Drawing | `web/render/` | Models built from simple smooth shapes, the sky, the light and the weather. Light is worked out once per corner of each triangle instead of once per pixel, which is what keeps it smooth without a graphics card |
| The app | `web/app.js`, `web/view/` | The library, the reader, the opening animation, the controls and the panels |

## Where it stands

| Goal | Now |
| --- | --- |
| Reads 200 hand-labeled passages with 80% fully right | 53 labeled so far. On the 38 the rules were tuned on: 92% fully right. **On 15 held-out passages it has never been tuned on: 47% fully right**, with the place right 71% of the time, things that are there found 88% of the time, and things that aren't there left out 53% of the time. The held-out number is the honest one |
| Same paragraph and answers, same scene | Tested: the scene, the layout and the built world |
| Scene ready in under 1 second | Worst 423 ms in Chrome with software drawing (`npm run check:browser`) |
| 30 fps with no graphics card | Measured on a 2-core 2.1 GHz cloud machine drawing in software: 26 to 42 fps across five scenes and two runs. To get there it lowered its resolution to 40–53%, so the picture looks soft. Badger's firelit kitchen (26 and 28 fps) missed 30 in both runs. A machine with more cores should do better, but I haven't measured one |

## Tests

```sh
npm test                 # 34 tests: the reader on tricky sentences, scenes, layout, models, build time
npm run eval             # accuracy on the 38 tuned passages, with every miss
npm run eval:heldout     # accuracy on the 15 held-out passages
npm run check:browser    # opens the app in headless Chrome with software drawing: frame rate, errors, screenshots in check/
```

`check:browser` needs Chrome or Chromium installed (set `CHROME=/path/to/chrome` if it isn't on your PATH) and Node 22 or later. It installs nothing.

The held-out passages were drawn at random by `tools/pick-heldout.mjs` and labeled from the text before the reader was run on them. Don't tune on them: label new ones instead.

## Adding a book

```sh
node tools/import-book.mjs book.txt <id> "<title>" "<author>" <year> "<source>" "no,yes,no,old,green" "<one-line blurb>"
```

The answers are, in order: dinosaurs, magic folk, talking animals, era (`old`, `victorian` or `modern`) and land (`jungle`, `green`, `cold` or `dry`). The book is added to `books/index.json`.

## Not done yet

- **Reading:** the held-out score shows the rules are over-fitted to the passages they were built on. Common misses: metaphors ("the only idle dog" is the Mole), flashbacks setting the wrong time of day, and places that were only remembered. Only about 170 kinds of thing are known; anything else is skipped.
- **Labels:** 53 of the 200 passages planned.
- **People and animals** are simple figures: they walk, turn and look about, but they have no faces and don't act out the paragraph.
- **Without a graphics card** the resolution drops to keep the frame rate, so edges look soft and jagged.
- **Phones:** dragging to look, pinching to zoom and tapping a thing to turn to it all work, but there are no on-screen walking buttons yet.
- **Your own text** is limited by the browser's storage (about 5 MB). A bigger book can still be read, but it's gone when you close the tab.
- **No sound.**

## Licence

MIT, in `LICENSE`. three.js is MIT. The books are public domain. See `CREDITS.md`.
