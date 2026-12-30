# HVAC card for Home Assistant

A dashboard card that explains what your heating and cooling are doing, whether that is normal, and where the heat goes.

**Early work.** So far it shows one sentence about one thermostat. The configuration will still change.

## Try the demo

The demo runs the card in a browser against an invented home. It needs [Node.js](https://nodejs.org) 24 or later.

```sh
npm ci
npm run demo
```

## Try it in Home Assistant

It needs Home Assistant 2026.11 or later.

1. Run `npm ci` and `npm run build`.
2. Copy `dist/ha-hvac-pb-card.js` into the `www` folder of your Home Assistant configuration.
3. Add `/local/ha-hvac-pb-card.js` as a dashboard resource of type JavaScript module.
4. Add a card:

```yaml
type: custom:hvac-card
weather: weather.home
systems:
  - zones:
      - entity: climate.living_room
```

## Licence

[MIT](LICENSE). The fonts planned for some themes have [their own licences](docs/fonts.md).
