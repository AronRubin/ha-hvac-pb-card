# HVAC card for Home Assistant

One dashboard card that draws whatever heats and cools your home, and says whether what it is doing is normal.

**[Put your own house together in the live demo](https://aronrubin.github.io/ha-hvac-pb-card/)**. It runs the real card in your browser, on invented homes.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/AronRubin/ha-hvac-pb-card/main/docs/pictures/growing-still.webp">
  <img src="https://raw.githubusercontent.com/AronRubin/ha-hvac-pb-card/main/docs/pictures/growing.webp" width="430" alt="A house cut open, growing step by step: a furnace, then air conditioning, two zones, four zones, a heater in the study and an open window. Then a house with a heat pump, and one without ducts.">
</picture>

## Your house, from parts

You don't pick a layout that comes close. You say what the house has, and the card composes one picture, one chart and one explanation from it.

| Put together | From |
|---|---|
| What heats and cools | Gas, propane or oil furnace, electric furnace, heat pump with or without backup heat, air conditioner, wall units, space heaters |
| What treats the air | Filter, humidifier, UV lamp, electrostatic cell |
| How the house is divided | One zone or many, on one system or several. Up to four zones are drawn as rooms, more become a list |
| What you can measure | Temperature, humidity, fine particles and CO₂ in each room, air quality outdoors, open windows and doors, exhaust fans |

- **A thermostat is enough to start.** Everything else is optional. What you leave out is left out of the card, not shown as empty.
- **The parts know about each other.** Backup heat is marked when it helps the heat pump. A space heater appears in the room it stands in. An open window comes forward while you are heating the outdoors.
- **It grows with the house.** Add a zone, a sensor or a second furnace later, and the same card takes it in.
- **It finds most of it for you.** The settings dialog looks through your Home Assistant, turns on what certainly belongs to your thermostat and suggests the rest.

### Six houses, one card

| One furnace, with sensors | Heat pump with backup heat |
|---|---|
| ![One large room, heated by a furnace with an air conditioner outside](docs/pictures/one-furnace.webp) | ![Two storeys in the snow, heated by a heat pump that works flat out](docs/pictures/heat-pump-with-backup.webp) |
| [Open this house](https://aronrubin.github.io/ha-hvac-pb-card/?humidifier=yes&sensors=yes) | [Open this house](https://aronrubin.github.io/ha-hvac-pb-card/?heating=heat_pump&zones=2&weather=freezing) |

| Four zones and an open window | Two furnaces and a space heater |
|---|---|
| ![Four rooms on two storeys. The bedrooms are 3 degrees below their target because a window is open](docs/pictures/four-zones.webp) | ![Three rooms, one of them warmed by a small heater on the floor](docs/pictures/two-furnaces-and-a-heater.webp) |
| [Open this house](https://aronrubin.github.io/ha-hvac-pb-card/?zones=4&humidifier=yes&uvLamp=yes&trouble=window) | [Open this house](https://aronrubin.github.io/ha-hvac-pb-card/?addition=yes&spaceHeater=yes) |

| No ducts at all | Smoke outside |
|---|---|
| ![Three rooms with wall units and a space heater, and no furnace or ducts](docs/pictures/no-ducts-at-all.webp) | ![A house under a brown sky with the fan running and a warning about poor air outside](docs/pictures/smoke-outside.webp) |
| [Open this house](https://aronrubin.github.io/ha-hvac-pb-card/?heating=none&spaceHeater=yes&wallUnit=yes) | [Open this house](https://aronrubin.github.io/ha-hvac-pb-card/?electrostaticCell=yes&sensors=yes&weather=smoke&trouble=window) |

## What it tells you

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/AronRubin/ha-hvac-pb-card/main/docs/pictures/card-dark.png">
  <img src="https://raw.githubusercontent.com/AronRubin/ha-hvac-pb-card/main/docs/pictures/card-light.png" width="430" alt="The whole card on a cold evening. Under the picture of the house are what the thermostat holds, a chart of the past 12 hours and the hours ahead, and rows for comfort, humidity and air">
</picture>

- **What is it doing?** The picture shows what runs, how hard, and where the air and the heat go. Touch the magnifier to see the equipment up close.
- **Is that normal?** It compares today with the past week, taking the weather into account.
- **What comes next?** The chart covers the past 12 hours, and estimates the work ahead from the forecast. Touch it to read out any moment.
- **Is everyone comfortable?** It names the room that stands out from its target.
- **Is the air good?** Humidity, fine particles and CO₂ are judged. When the air outside is poor, it says so and names the window to close.
- **Does something need me?** Faults, a silent thermostat or a window left open come forward by themselves. The rest stays closed until you touch it.

It follows your Home Assistant theme, light or dark, works by keyboard, and describes its picture in words for screen readers. An unknown reading is shown as unknown, never as off or fine. It reads only your own Home Assistant and sends nothing anywhere else.

## Install

It needs Home Assistant 2026.11 or later.

1. Open the Marketplace, then the three dots at the top right, and choose **Custom repositories**.
2. Add `https://github.com/AronRubin/ha-hvac-pb-card` with the type **Dashboard**.
3. Open **HVAC card** in the Marketplace and download it. Reload the page when asked.
4. Edit a dashboard, choose **Add card** and pick **HVAC card**.

The card starts with the likeliest thermostat and what certainly belongs to it. Open its settings to add the rest.

<details>
<summary>Install without the Marketplace</summary>

1. Download `ha-hvac-pb-card.js` from the [latest release](https://github.com/AronRubin/ha-hvac-pb-card/releases/latest).
2. Copy it into the `www` folder of your Home Assistant configuration.
3. Add `/local/ha-hvac-pb-card.js` as a dashboard resource of type JavaScript module.

</details>

## Thermostats

Any thermostat in Home Assistant works. For these, the card also knows which sensors belong to the equipment:

| Thermostat | What the card finds by itself |
|---|---|
| Carrier | Furnace, electric heater, heat pump, air conditioner, fan, filter, humidifier, UV lamp and lockouts, with airflow and effort where the equipment reports them |
| ecobee | Air conditioner or heat pump, humidifier, room sensors |
| Honeywell Total Connect Comfort | Air conditioner or heat pump, fan, humidifier |
| Honeywell Home and Resideo | Air conditioner or heat pump, fan, room sensors |
| Trane and American Standard | Air conditioner or heat pump |
| Venstar | Air conditioner, with its stage |

Only Carrier, with a furnace, has been tried in a real home. The others come from reading their integrations' source code, so [please say](https://github.com/AronRubin/ha-hvac-pb-card/issues) what is wrong with yours.

[What each one reports](docs/setup.md#what-known-thermostats-report) differs a lot.

## Settings

The dialog writes them for you. In YAML, a small card is:

```yaml
type: custom:hvac-card
house:
  version: 1
  systems:
    - zones:
        - entity: climate.living_room
      parts:
        - type: burner
```

A bigger house is more of the same: another zone in the list, another part, another system. The demo writes the YAML of any house you put together.

**[Every setting, with examples](docs/settings.md)**

## Not there yet

This is early work. Boilers, radiators, radiant floors and water heaters are still to come. So are changing the thermostat from the card, and other styles for the picture.

The card explains. It is no substitute for a technician or for smoke and carbon monoxide alarms.

## Work on it

The demo and the tests need [Node.js](https://nodejs.org) 24 or later.

```sh
npm ci
npm run demo # the demo page
npm test
npm run build # the card, in dist/
```

[AGENTS.md](AGENTS.md) says how the code is put together, for people as well as for coding agents.

## Licence

[MIT](LICENSE). The fonts planned for some themes have [their own licences](docs/fonts.md).
