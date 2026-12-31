# ha-hvac-pb-card

A Home Assistant card that explains a home's heating, cooling and hot water. The reader is a curious homeowner: plain language first, measured values one level down.

## Read first

- [GLOSSARY.md](GLOSSARY.md): the words to use in code, tests and text, and the ones to avoid.
- [docs/system-model.md](docs/system-model.md): what every picture, chart and finding is built from.
- [docs/setup.md](docs/setup.md): how an owner describes the house, and what is saved.
- [docs/settings.md](docs/settings.md): every setting, for owners who write YAML. A test fails when one is missing there.
- [docs/adr/](docs/adr/): decisions that look odd without their reasons.

## Never

- **Never put data from a real home here**, in files, tests, pictures, commit messages or issues: no readings, sizes, entity names, addresses or fault history. The whole history becomes public. Scenarios are invented from scratch, not altered copies of real data.
- Never rename the card type `hvac-card` or the file `ha-hvac-pb-card.js`. Users' dashboards store both.
- Never commit with a private or work address. Use the GitHub no-reply address set in this clone.

## Commands

| Command | Does |
|---|---|
| `npm run demo` | The demo page. The invented scenarios are at `/homes.html` |
| `npm run typecheck` | Type check |
| `npm run preview:demo` | Serves the demo already built by `npm run build:demo` |
| `npm test` | Unit tests |
| `npm run test:browser` | Builds, then tests the demo page and the built file in Chromium and Firefox |
| `npm run build` | The one file users install, in `dist/` |
| `npm run pictures` | Takes the README pictures again from the invented homes, into `docs/pictures/` |

## Releases

The Marketplace installs the file attached to the newest release. Raise the version in `package.json`, commit, then push a tag of the same number, such as `v0.1.0`: `release.yml` builds and publishes it. `validate.yml` checks the Marketplace's rules, which include a picture in the README.

## The demo page and the README

- `pages.yml` publishes the demo at https://aronrubin.github.io/ha-hvac-pb-card/ on every push to `main`.
- `demo/index.html` lets a visitor put a house together. A `Blueprint` is what was chosen, `buildHouse` makes a scenario of it, and `HouseBuilder` has the controls. When the card learns a new kind of equipment, add it there too.
- `demo/homes.html` shows every scenario by itself, with the setup dialog. The browser tests use it.
- The Marketplace shows the README of the newest release. It completes the address of a relative picture or link only when it is written in Markdown, and spoils a line that has complete addresses as well. HTML needs complete addresses. A test checks this.

## How it is put together

- Each folder in `src` uses only the ones above it in this list. `HvacCard.ts` wires them together.
  1. `model`: the house, its readings (known, estimated or unknown) and their history as a `Series`.
  2. `home-assistant`: the only code that reads Home Assistant. The rest of the card never sees an entity.
  3. `analysis`: works everything out. `Story` holds all that the card says about one moment.
  4. `view`: the icons, the chart, the rows and the panels.
  5. `picture`: `FlowFacts` is what every theme is given; `CutawayPicture` draws it from the pieces in `cutaway/`. A theme never works anything out.
  6. `setup`: the dialog. Each section is a class that says in one line what is set. `Draft` makes every change and keeps settings it does not know. Ask only for what the card uses.
- What opens by itself, and at which limits, is in [docs/system-model.md](docs/system-model.md#what-comes-forward-by-itself).
- Unknown is never shown as off, closed or fine, and activity is never guessed from the mode.
- Configuration is lists all the way down. The shape, and how setup works, is in [docs/setup.md](docs/setup.md).
- Use Home Assistant's theme variables and `ha-card`. Its other `ha-*` elements can change in any release, so don't rely on them. The dialog's entity picker is the one exception, and has a text box to fall back on.
- `demo/stand-in/StandInHome.ts` imitates Home Assistant for the demo, the tests and the README pictures. It refuses whatever it does not imitate. Before adding a reply, check the real shape in Home Assistant's source.
- Scenarios are in `demo/scenarios`, and the weeks they play in `weeks.ts`. `InventedHouse` plays a week of an invented home from a few options; a scenario is played only when it is opened, because that takes a moment.
- The browser tests run on the built demo with few workers. The dev server and more workers both made Firefox time out.
- The card works without the companion integration.
- Name a file after its main class.
