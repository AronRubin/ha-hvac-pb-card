# Settings

Everything the card can be told, for those who write YAML. The settings dialog in Home Assistant writes the same, and finds most of it by itself.

Only a thermostat is required. Leave out whatever you don't have or don't know. The [live demo](https://aronrubin.github.io/ha-hvac-pb-card/) writes the YAML of any house you put together.

## How it fits together

```
card
└─ house
   ├─ rooms, weather, outdoor air, windows and doors, exhaust fans
   └─ systems           equipment that works together
      ├─ zones          a thermostat each
      ├─ parts          furnace, air conditioner, fan, filter …
      └─ faults
```

A furnace with an air conditioner is one system, however many thermostats it has. A second furnace, a wall unit or a space heater is another system. Add as many as the house has.

## The card

| Setting | What it is |
|---|---|
| `type` | Always `custom:hvac-card` |
| `house` | The house, as below. Required |
| `zones_as` | `rooms` or `list`: how the picture shows several zones. Without it they are rooms. More than four are always a list |
| `pattern_fill` | `true` draws lines over the runs in the chart, so that heating, cooling and fan can be told apart without colour |

## `house`

| Setting | What it is |
|---|---|
| `version` | `1`. It lets later versions of the card read your settings |
| `systems` | A list of [systems](#systems). Required |
| `weather` | A weather entity, such as `weather.home`. It should have an hourly forecast, because the hours ahead need one |
| `outdoor_temperature` | Your own sensor outdoors. It shows the temperature now. The work is still judged against `weather` |
| `floor_area` | In ft² or m², as your Home Assistant is set. Count every floor that is heated or cooled |
| `ceiling_height` | In ft or m |
| `volume` | In ft³ or m³. Used instead of floor area and ceiling height |
| `rooms` | A list of [rooms](#rooms) with sensors of their own |
| `outdoor_air` | A list of sensors for the air outdoors. Each has an `entity`, and a `scale`: `us_aqi` or `pm25`. Without a scale the number is shown but not judged |
| `openings` | A list of windows and doors that lead outdoors. Each has an `entity`, and may have a `name` and the `zone` whose rooms it is in |
| `exhaust_fans` | A list of fans that blow air outdoors, each with an `entity` and perhaps a `name` |
| `extras` | A list of [other sensors](#extras) |

The size tells how often the filter has cleaned the house's air. Without it the card assumes a typical house and says "about".

## `rooms`

A thermostat already stands for its own room. Add a room here when it has other sensors.

| Setting | What it is |
|---|---|
| `name` | Required |
| `temperature`, `humidity` | A sensor, or a list of them. Several are averaged |
| `particles`, `co2` | A sensor for PM2.5 or CO₂, or a list of them. The highest of several counts |
| `zones` | The thermostats that serve the room. The first is its main one, and its target is what the room is compared with |
| `kind` | `living`, `bedroom`, `study`, `kitchen` or `other`. It picks the furniture. Without it the name decides |
| `extras` | A list of [other sensors](#extras) |

## `systems`

| Setting | What it is |
|---|---|
| `zones` | A list of [zones](#zones), at least one. Required |
| `parts` | A list of [parts](#parts) |
| `kind` | `space_heater` or `wall_unit`. Leave it out for equipment with ducts |
| `zone` | For a space heater or wall unit: the thermostat of another system that serves the same room. It is then drawn in that room. Without it, it gets a room of its own |
| `name` | What to call it. Without it, it goes by the names of its zones |
| `abbreviation` | Up to four letters and numbers, for where the name doesn't fit. Without it the card makes one up |
| `faults` | A list of sensors that turn on when something is wrong, each with an `entity` and perhaps a `name`. The card puts a fault first |
| `extras` | A list of [other sensors](#extras) |

## `zones`

| Setting | What it is |
|---|---|
| `entity` | The thermostat, such as `climate.living_room`. Required |
| `name` | What to call it. Without it, it has the name it has in Home Assistant |
| `floor` | `upper` or `lower`: where the picture puts it. Without it the name decides |
| `abbreviation` | Up to four letters and numbers |

## `parts`

Each part has a `type`:

| `type` | What it is | Its settings |
|---|---|---|
| `burner` | A gas, propane or oil furnace | [How hard it works](#how-hard-it-works) |
| `electric_heater` | An electric furnace, or the heat strips in an air handler | [How hard it works](#how-hard-it-works) |
| `heat_pump` | One unit outdoors that heats and cools. A burner or electric heater beside it is its backup heat | [How hard it works](#how-hard-it-works) |
| `air_conditioner` | A unit outdoors that only cools | [How hard it works](#how-hard-it-works) |
| `fan` | The fan that moves the air through the ducts | `airflow`: a sensor. `max_airflow`: the most it moves |
| `filter` | The air filter | `remaining` |
| `humidifier` | A humidifier in the ducts | `entity`: what says whether it runs. `remaining`: of its pad |
| `uv_lamp` | A UV lamp in the ducts | `remaining` |
| `electrostatic_cell` | An electrostatic air cleaner | `remaining` |

`remaining` is a sensor that gives the life left, in percent. The card says when a part is due.

### How hard it works

| Setting | What it is |
|---|---|
| `speeds` | `one`, `two` or `many`. The label or manual says single-stage, two-stage, or modulating or variable |
| `effort` | A sensor that says how hard it works: in percent, with words such as "low" and "high", or in any unit together with `max_effort` |
| `max_effort` | What that sensor shows at its hardest, unless it is in percent |
| `effort_when_unreported` | Percent to count while it runs without giving a number. Without it, one speed counts as 100, two as 65 and many as 40 |

## `extras`

Any other sensor you would like to see, each with an `entity` and perhaps a `name`. It is shown as it is and never judged. One on a system appears when you look at the equipment up close. One on a room or the house appears in the details of the comfort row.

## Examples

### A heat pump with backup heat, upstairs and downstairs

```yaml
type: custom:hvac-card
house:
  version: 1
  weather: weather.home
  systems:
    - zones:
        - entity: climate.downstairs
        - entity: climate.upstairs
      parts:
        - type: heat_pump
          speeds: many
          effort: sensor.heat_pump_speed
        - type: electric_heater
        - type: fan
        - type: filter
```

### A furnace, and a space heater in a room it also heats

```yaml
type: custom:hvac-card
house:
  version: 1
  weather: weather.home
  systems:
    - zones:
        - entity: climate.living_room
        - entity: climate.study
      parts:
        - type: burner
        - type: air_conditioner
    - kind: space_heater
      zone: climate.study
      zones:
        - entity: climate.study_heater
```

### No ducts

```yaml
type: custom:hvac-card
house:
  version: 1
  systems:
    - kind: wall_unit
      zones:
        - entity: climate.bedroom
        - entity: climate.living_room
      parts:
        - type: heat_pump
```

### Rooms, air and windows

```yaml
type: custom:hvac-card
house:
  version: 1
  weather: weather.home
  floor_area: 2000
  ceiling_height: 8
  rooms:
    - name: Bedroom
      temperature: sensor.bedroom_temperature
      humidity: sensor.bedroom_humidity
      particles: sensor.bedroom_pm25
      co2: sensor.bedroom_co2
  outdoor_air:
    - entity: sensor.outdoor_index
      scale: us_aqi
  openings:
    - entity: binary_sensor.bedroom_window
      zone: climate.living_room
  exhaust_fans:
    - entity: fan.bathroom
  systems:
    - zones:
        - entity: climate.living_room
      parts:
        - type: burner
          speeds: many
          effort: sensor.furnace_output
        - type: air_conditioner
        - type: fan
          airflow: sensor.furnace_airflow
        - type: filter
          remaining: sensor.filter_remaining
        - type: humidifier
          entity: binary_sensor.humidifier
          remaining: sensor.humidifier_pad_remaining
      faults:
        - entity: binary_sensor.furnace_lockout
          name: Furnace lockout
```

## Good to know

- Names of settings are only added from now on, never changed or reused. Your card keeps working after an update.
- A part or setting this version doesn't know is kept, and never stops the card.
- How setup finds things, and what each thermostat reports, is in [setup.md](setup.md).
