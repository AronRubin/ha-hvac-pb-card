# Setup

How an owner describes the house, and what is saved. The dialog is in `src/setup`, and looking through the home in `src/home-assistant/HomeSearch.ts`.

It asks only for what the card already uses. Still to come with the parts of the card that need them: which rooms a zone serves and each room's main zone, the kind of room, zones as rooms or list, themes, system size, backup sources, outdoor units shared by several heads, burner air and venting, and where a hot water run ends.

## Finding things

- Setup asks only for one or more thermostats. Likely ones come first, and vehicles are left out: those of known car integrations, and any device that reports its position by satellite.
- **Sure finds** are known by integration (`platform`) and internal name (`translation_key`), which stay the same when the owner renames an entity. They are switched on.
- **Guesses** match only by type. They are suggested and stay off until ticked, because a wrong sensor makes the card say false things with confidence.
- Whatever is accepted is saved as an ordinary entity. Nothing changes later by itself.
- Each known integration has a small table of internal names in `KnownEntities.ts`. A table nobody has tried on real equipment is marked untested, and the dialog says so.
- Thermostats on one device are **Zones** of one **System**. For separate devices the dialog asks whether they run the same equipment, because nothing in Home Assistant says so.
- Equipment is ticked from small pictures, with the finds already ticked. Which source is backup, which outdoor unit serves which heads, and how a burner takes in air and vents are asked only when they matter.
- A found sensor that is not used is offered again in the dialog, for example one that came with an update. Equipment that is unticked and ticked again gets its found sensors back.
- Choosing another thermostat replaces the equipment that came with the first one, unless the owner has already changed it.

## The dialog

One page of closed sections, each with a one-line summary: Heating and cooling, Rooms, Air, Weather, House, Look. The first setup and later changes use the same page.

It is our own editor (`getConfigElement`). Home Assistant's ready-made form can't search the home, and its lists show the same fields for every kind of part. Home Assistant's entity picker is used inside it. Cards are not promised that picker: opening the editor of one of Home Assistant's own cards is what loads it, and where that fails the dialog shows a text box that suggests what fits.

Everything the dialog saves goes through one method, so that the companion integration can take the house over.

## Rooms and sensors

- Rooms are offered from Home Assistant's areas with the sensors assigned to them, then copied. The kind of room is guessed from its name and will pick the furniture.
- A reading can have several sensors and is always saved as a list. In one room, temperature and humidity are averaged; particles and CO₂ use the highest.
- An **Extra** can be attached to a system, a room or the house. A system's show when the equipment is seen up close, the others in the details of the comfort row.
- Only fans that blow air outdoors count as exhaust fans, and the dialog says so instead of asking for each.
- The weather entity supplies the past, the forecast and the temperature that work is judged against. An outdoor sensor may show the temperature now. One on the equipment is only suggested, because it may sit in the sun.
- An air index has its scale and direction saved per entity, because one integration can offer two that run in opposite directions. Without them the number is shown without a verdict.

## When something isn't known

| Missing | What happens |
|---|---|
| How hard equipment works | One speed counts as full. Two speeds count as 65% and many as 40% when no number is given. "I don't know" gives plain blocks |
| The maximum of a real amount, such as airflow | A typical or entered value, raised once a higher one has been seen more than once |
| House volume | 2,000 ft² at 8 ft, or 120 m² at 2.5 m, marked as assumed |
| System size | Everything is said in shares, and no amounts of heat are shown |
| A chosen sensor no longer exists | That part turns unknown and says why when touched. The dialog offers a replacement |

The 65%, the 40% and the typical house are round figures, not from a source.

An assumed value may describe, but no **Improvement** rests on one. The empty field says what filling it in would unlock.

## What is saved

A draft. Names can still change until the first public release, and after that they are only added ([ADR 0006](adr/0006-house-description-in-its-own-block.md)).

```yaml
type: custom:hvac-card
pattern_fill: true # left out when off
house:
  version: 1
  weather: weather.home
  floor_area: 2000 # or volume
  ceiling_height: 8
  rooms:
    - name: Bedroom
      temperature: [sensor.bedroom_temperature]
  outdoor_temperature: sensor.garden_temperature
  outdoor_air:
    - entity: sensor.outdoor_index
      scale: us_aqi
  openings:
    - entity: binary_sensor.bedroom_window
  exhaust_fans:
    - entity: fan.bathroom
  systems:
    - zones:
        - entity: climate.downstairs
          name: Downstairs
      parts:
        - type: burner
          speeds: many # one, two or many
          effort: sensor.furnace_output
          effort_when_unreported: 35 # instead of what the speeds suggest
        - type: fan
          airflow: sensor.furnace_airflow
          max_airflow: 1100
        - type: filter
          remaining: sensor.filter_remaining
        - type: humidifier
          remaining: sensor.humidifier_pad_remaining
        - type: uv_lamp
        - type: electrostatic_cell
      faults:
        - entity: binary_sensor.furnace_lockout
      extras:
        - entity: sensor.furnace_line_voltage
```

The dialog keeps settings it doesn't recognise. An unknown kind of part never stops the card: it is named below the picture when the equipment is seen up close.

A room's reading may be a single sensor in YAML. The dialog always saves a list.
