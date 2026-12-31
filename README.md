# HVAC card for Home Assistant

A dashboard card that explains what your heating and cooling are doing, whether that is normal, and where the heat goes.

**Early work.** It covers one ducted furnace and air conditioner so far, and the settings can still change.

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
4. Edit a dashboard, choose **Add card** and pick **HVAC card**.

The card starts with the likeliest thermostat and everything that certainly belongs to it. Its settings suggest what else was found in your home, such as rooms, windows and exhaust fans. A thermostat is all it needs: the rest is optional, and what you leave out is left out of the card.

It works with any thermostat in Home Assistant. Carrier is the one tried on real equipment. ecobee, Honeywell and Trane are supported from their integrations' source code, so [please say](https://github.com/AronRubin/ha-hvac-pb-card/issues) what is wrong with yours. [What each one reports](docs/setup.md#what-known-thermostats-report) differs a lot.

## Settings in YAML

The dialog writes these for you. [docs/setup.md](docs/setup.md) explains them.

```yaml
type: custom:hvac-card
house:
  version: 1
  weather: weather.home
  floor_area: 2000 # in ft² or m²
  ceiling_height: 8 # in ft or m, or give the volume instead
  rooms:
    - name: Bedroom
      temperature: sensor.bedroom_temperature
      humidity: sensor.bedroom_humidity
      particles: sensor.bedroom_pm25
      co2: sensor.bedroom_co2
  outdoor_air:
    - entity: sensor.outdoor_index
      scale: us_aqi # or pm25
  openings:
    - entity: binary_sensor.bedroom_window
  exhaust_fans:
    - entity: fan.bathroom
  systems:
    - zones:
        - entity: climate.living_room
      parts:
        - type: burner
          speeds: many # one, two or many
          effort: sensor.furnace_output # percent
        - type: air_conditioner
        - type: fan
          airflow: sensor.furnace_airflow
        - type: filter
          remaining: sensor.filter_remaining # percent
        - type: humidifier
          entity: binary_sensor.humidifier
          remaining: sensor.humidifier_pad_remaining # percent
        - type: uv_lamp
          remaining: sensor.uv_lamp_remaining # percent
        - type: electrostatic_cell
          remaining: sensor.electrostatic_cell_remaining # percent
      faults:
        - entity: binary_sensor.furnace_lockout
          name: Furnace lockout
```

## Licence

[MIT](LICENSE). The fonts planned for some themes have [their own licences](docs/fonts.md).
