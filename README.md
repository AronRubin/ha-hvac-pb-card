# HVAC card for Home Assistant

A dashboard card that explains what your heating and cooling are doing, whether that is normal, and where the heat goes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/heating-dark.png">
  <img src="docs/pictures/heating-light.png" width="430" alt="The card on a cold evening: a house cut open with the furnace at work, a chart of the past 12 hours and the hours ahead, and rows for comfort, humidity and air quality">
</picture>

- **What is it doing?** The house in the picture shows what runs, how hard, and where the air and the heat go. Touch the equipment to see it up close.
- **Is that normal?** The card compares today with the past week, taking the weather into account, and says what the next hours should bring.
- **Is everyone comfortable?** It names the room that stands out, and shows humidity and air quality if you have sensors for them.
- **Does something need me?** Faults, a silent thermostat or a window left open come forward by themselves. The rest stays out of the way.

**Early work.** Furnaces, air conditioners, ducted heat pumps with backup heat, wall units and space heaters are covered, with one zone or many. Only a Carrier furnace has been tried in a real home. The rest was tried on invented ones. Boilers, radiators, radiant floors and water heaters are still to come.

The card explains. It is no substitute for a technician or for smoke and carbon monoxide alarms.

## Install

It needs Home Assistant 2026.11 or later.

1. Open the Marketplace, then the three dots at the top right, and choose **Custom repositories**.
2. Add `https://github.com/AronRubin/ha-hvac-pb-card` with the type **Dashboard**.
3. Open **HVAC card** in the Marketplace and download it. Reload the page when asked.
4. Edit a dashboard, choose **Add card** and pick **HVAC card**.

The card starts with the likeliest thermostat and everything that certainly belongs to it. Its settings suggest what else was found in your home, such as rooms, windows and exhaust fans. A thermostat is all it needs: the rest is optional, and what you leave out is left out of the card.

It works with any thermostat in Home Assistant. ecobee, Honeywell, Trane and Venstar are supported from their integrations' source code, so [please say](https://github.com/AronRubin/ha-hvac-pb-card/issues) what is wrong with yours. [What each one reports](docs/setup.md#what-known-thermostats-report) differs a lot.

The card reads only your own Home Assistant and sends nothing anywhere else.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/pictures/zones-dark.png">
  <img src="docs/pictures/zones-light.png" width="430" alt="The card with four zones drawn as rooms on two storeys, and a bedroom window open">
</picture>

## Try the demo

The demo runs the card in a browser against invented homes, some with trouble. It needs [Node.js](https://nodejs.org) 24 or later.

```sh
npm ci
npm run demo
```

## Install without the Marketplace

1. Download `ha-hvac-pb-card.js` from the [latest release](https://github.com/AronRubin/ha-hvac-pb-card/releases/latest), or make it yourself with `npm ci` and `npm run build`.
2. Copy it into the `www` folder of your Home Assistant configuration.
3. Add `/local/ha-hvac-pb-card.js` as a dashboard resource of type JavaScript module.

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
