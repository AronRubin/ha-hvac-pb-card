# ha-hvac-pb-card

A Home Assistant card that explains a home's heating, cooling and hot water. The reader is a curious homeowner: plain language first, measured values one level down.

## Read first

- [GLOSSARY.md](GLOSSARY.md): the words to use in code, tests and text, and the ones to avoid.
- [docs/system-model.md](docs/system-model.md): what every picture, chart and finding is built from.
- [docs/adr/](docs/adr/): decisions that look odd without their reasons.

## Never

- **Never put data from a real home here**, in files, tests, pictures, commit messages or issues: no readings, sizes, entity names, addresses or fault history. The whole history becomes public. Scenarios are invented from scratch, not altered copies of real data.
- Never rename the card type `hvac-card` or the file `ha-hvac-pb-card.js`. Users' dashboards store both.
- Never commit with a private or work address. Use the GitHub no-reply address set in this clone.

## Commands

| Command | Does |
|---|---|
| `npm run demo` | Demo page with the invented scenarios |
| `npm run typecheck` | Type check |
| `npm test` | Unit tests |
| `npm run test:browser` | Builds, then tests the demo page and the built file in Chromium and Firefox |
| `npm run build` | The one file users install, in `dist/` |

## How it is put together

- `src/home-assistant/HomeReader.ts` is the only code that reads Home Assistant. It returns readings marked known, estimated or unknown; the rest of the card never sees an entity.
- Unknown is never shown as off, closed or fine, and activity is never guessed from the mode.
- Configuration is lists all the way down, even while only the first entry is used. Its shape is provisional until setup is designed.
- Use Home Assistant's theme variables and `ha-card`. Its other `ha-*` elements can change in any release, so don't rely on them.
- `demo/stand-in/StandInHome.ts` imitates Home Assistant for the demo, the tests and the README pictures. It refuses whatever it does not imitate. Before adding a reply, check the real shape in Home Assistant's source.
- The card works without the companion integration.
- Name a file after its main class.
