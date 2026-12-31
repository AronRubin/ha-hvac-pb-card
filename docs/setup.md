# Setup

How an owner describes the house, and what is saved. Decided, **not built yet**: today's card still uses the flat settings shown in the [README](../README.md).

## Finding things

- Setup asks only for one or more thermostats. Likely ones come first, and vehicles are left out.
- **Sure finds** are known by integration (`platform`) and internal name (`translation_key`), which stay the same when the owner renames an entity. They are switched on.
- **Guesses** match only by type. They are suggested and stay off until ticked, because a wrong sensor makes the card say false things with confidence.
- Whatever is accepted is saved as an ordinary entity. Nothing changes later by itself.
- Each known integration has a small table of internal names. A table nobody has tried on real equipment is marked untested.
- Thermostats on one device are **Zones** of one **System**. For separate devices the dialog asks whether they run the same equipment, because nothing in Home Assistant says so.
- Equipment is ticked from small pictures, with the finds already ticked. Which source is backup, which outdoor unit serves which heads, and how a burner takes in air and vents are asked only when they matter.

## The dialog

One page of closed sections, each with a one-line summary: Heating and cooling, Rooms, Air, Weather, House, Look. The first setup and later changes use the same page.

It is our own editor (`getConfigElement`). Home Assistant's ready-made form can't search the home, and its lists show the same fields for every kind of part. Home Assistant's pickers are used inside it, with a text box where one is missing.

## Rooms and sensors

- Rooms are offered from Home Assistant's areas with the sensors assigned to them, then copied. The kind of room is guessed from its name and picks the furniture.
- A reading can have several sensors and is always saved as a list. In one room, temperature and humidity are averaged; particles and CO₂ use the highest.
- An **Extra** can be attached to a part, a room or the house.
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
theme: cutaway
zones_as: rooms # or list
house:
  version: 1
  weather: weather.home
  floor_area: 2000 # or volume
  ceiling_height: 8
  rooms:
    - name: Bedroom
      kind: bedroom
      temperature: [sensor.bedroom_temperature]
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
          rooms: [Bedroom]
      parts:
        - type: burner
          speeds: many # one, two or many
          effort: sensor.furnace_output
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

The dialog keeps settings it doesn't recognise. An unknown kind of part is drawn generically and never stops the card.
