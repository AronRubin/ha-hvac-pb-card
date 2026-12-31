# Setup

How an owner describes the house, and what is saved. The dialog is in `src/setup`, and looking through the home in `src/home-assistant/HomeSearch.ts`.

It asks only for what the card already uses. Still to come with the parts of the card that need them: themes, system size, backup sources, outdoor units shared by several heads, burner air and venting, and where a hot water run ends.

## Finding things

- Setup asks only for one or more thermostats. Likely ones come first, and vehicles are left out: those of known car integrations, and any device that reports its position by satellite.
- **Sure finds** are known by integration (`platform`) and internal name (`translation_key`), which stay the same when the owner renames an entity. They are switched on.
- **Guesses** match only by type. They are suggested and stay off until ticked, because a wrong sensor makes the card say false things with confidence.
- Whatever is accepted is saved as an ordinary entity. Nothing changes later by itself.
- Each known integration has a small table of internal names in `KnownEntities.ts`. A table nobody has tried on real equipment is marked untested, and the dialog says so.
- A thermostat's room sensors are offered as rooms by their own names when they are in no area.
- Weather sources with an hourly forecast come first, because the hours ahead need one.
- Thermostats on one device are **Zones** of one **System**. For separate devices the dialog asks whether they run the same equipment, because nothing in Home Assistant says so.
- Equipment is ticked from small pictures, with the finds already ticked. Which source is backup, which outdoor unit serves which heads, and how a burner takes in air and vents are asked only when they matter.
- A found sensor that is not used is offered again in the dialog, for example one that came with an update. Equipment that is unticked and ticked again gets its found sensors back.
- Choosing another thermostat replaces the equipment that came with the first one, unless the owner has already changed it.

### What known thermostats report

Carrier was tried on real equipment. The others come from reading the integration's source in Home Assistant 2026.12.4.

| Integration | Found by itself | What to know |
|---|---|---|
| Carrier, `ha_carrier` | Burner, electric heater, heat pump, air conditioner, fan, filter, humidifier, UV lamp, lockouts | Reports airflow, and effort in percent for a furnace or outdoor unit that varies its speed (`IDU Var`, `ODU Var`). Any other unit has no percentage, only a status that names its stage (`IDU Status`, `ODU Status`), and that is used instead. The words a two-stage outdoor unit uses have not been seen on real equipment |
| ecobee, `ecobee` | Air conditioner or heat pump, humidifier, room sensors | Lists the stages that run. The highest counts as full, once a second one was seen or the owner says there are two. Its CO₂ is an estimate and its indoor index has no known scale, so neither is suggested. Its weather has no hourly forecast |
| Honeywell Total Connect Comfort, `honeywell` | Air conditioner or heat pump, fan, humidifier | The humidifier says only that it may run. Some models never say whether they heat, and report the fan alone. The card then says that the activity isn't reported |
| Honeywell Home and Resideo, `lyric` | Air conditioner or heat pump, fan, room sensors | On, off and which kind of call, without stages |
| Honeywell evohome, `evohome` | Nothing | Never says whether it heats, so the card shows temperatures only. Rooms come before the controller |
| Trane and American Standard, `nexia` | Air conditioner or heat pump | Compressor speed, for a compressor that varies it |
| Venstar, `venstar` | Air conditioner | One sensor names the active stage, for heating and cooling |

Neither ecobee nor Honeywell says what heats the home, so the dialog asks. Settings that exist only with a heat pump show that there is one. It is then ticked instead of an air conditioner, because one unit outdoors does both.

### What heats the home

| Heater | What it covers | Found by itself |
|---|---|---|
| Furnace burner | Gas, propane or oil | Carrier |
| Electric heater | An electric furnace, or heat strips in an air handler | Carrier, with its stage |
| Heat pump | One unit outdoors that heats and cools | Carrier, ecobee, Honeywell, Trane |

- Beside a heat pump, a burner or electric heater is **Backup heat**, and the first read says when it helps or works alone.
- With one heater, a call that is answered means that it runs. With several, each needs its own evidence: its own sensor, or ecobee's list of running equipment. Where there is none, both show a question mark, because backup heat costs too much to be guessed.
- Boilers, radiators, radiant floors and mini-splits can't be drawn yet.

Any other thermostat works from its standard attributes, including an ecobee or Honeywell connected through HomeKit.

### How hard a source works

An air conditioner's effort is that of its compressor, so it comes from the outdoor unit and never from the blower or furnace. Makers say it in different ways, and `EffortScale.ts` reads them all:

| What the sensor gives | Seen with | How it counts |
|---|---|---|
| Percent | Variable Carrier units, Trane | As it is |
| A stage: "low", "high", "Stage 2", `first_stage` | Two-stage Carrier units, Venstar, ecobee on the thermostat itself | The highest is full. The lower of two is estimated at 65% and called low. "Low" proves that there is more, a first stage alone doesn't |
| An amount: Hz, rpm, W | Daikin, Midea, a power meter on the outdoor unit | A share of the maximum the owner enters. Without it only that it runs. Never suggested, only chosen |
| "On" and "off" | Single-stage units | Nothing about how hard. The number of speeds then decides |

## The dialog

One page of closed sections, each with a one-line summary: Heating and cooling, Rooms, Air, Weather, House, Look. The first setup and later changes use the same page.

It is our own editor (`getConfigElement`). Home Assistant's ready-made form can't search the home, and its lists show the same fields for every kind of part. Home Assistant's entity picker is used inside it. Cards are not promised that picker: opening the editor of one of Home Assistant's own cards is what loads it, and where that fails the dialog shows a text box that suggests what fits.

Everything the dialog saves goes through one method, so that the companion integration can take the house over.

## Rooms and sensors

- Rooms are offered from Home Assistant's areas with the sensors assigned to them, then copied. The kind of room is guessed from its name and picks the furniture.
- A reading can have several sensors and is always saved as a list. In one room, temperature and humidity are averaged; particles and CO₂ use the highest.
- An **Extra** can be attached to a system, a room or the house. A system's show when the equipment is seen up close, the others in the details of the comfort row.
- Only fans that blow air outdoors count as exhaust fans, and the dialog says so instead of asking for each.
- The weather entity supplies the past, the forecast and the temperature that work is judged against. An outdoor sensor may show the temperature now. One on the equipment is only suggested, because it may sit in the sun.
- An air index has its scale and direction saved per entity, because one integration can offer two that run in opposite directions. Without them the number is shown without a verdict.
- The US index stands for the air outside in the sky, the closed row, the first read and the advice about windows, because it sums up all pollutants. Other outdoor sensors show when the air row is open: fine particles with a verdict, any other pollutant by name without one. Fine particles stand in for the index only while none reports.

## Several thermostats

These are asked only when there is more than one, because with one thermostat they change nothing:

- **The main thermostat** of a room, which is the first in the room's `zones`. Others that serve the room stay listed after it. Until the owner says, it is the first thermostat with a target.
- **What kind of room** it is, where the name doesn't say. It only picks the furniture.
- **Where a zone is in the picture**, upstairs or downstairs, where the name doesn't say or says it wrong.
- **In whose rooms a window or door is.** Without an answer the card looks for a room or zone that its name mentions. While one is open that can't be placed, the picture draws no windows and says so in words.
- **An abbreviation**, up to four letters and numbers. The card suggests one from the name, unlike any other in the house: LR for the living room, B1 for bedroom 1. An owner's own is never changed, and the dialog says so when two are the same.
- **The name of a system**, when there are several and it has more than one zone. Otherwise a system is called by its zones.
- **A room for each zone, or a list.** More than four are always a list.

## Equipment in a room

Each system is asked what kind it is, because no thermostat says it:

- **A furnace or air handler with ducts**, unless the owner says otherwise.
- **A heater standing in a room.**
- **A unit on a room's wall.** Several on one system, each with a thermostat, are in a room each.

For the last two it matters **which room**. In a room that other equipment serves too, it is drawn there and the zone stays one room. Otherwise it has a room of its own. Only the parts such a unit can have are offered.

## When something isn't known

| Missing | What happens |
|---|---|
| How hard equipment works | One speed counts as full. Two speeds count as 65% and many as 40% when no number is given. "I don't know" gives plain blocks |
| The maximum of a real amount, such as airflow | A typical or entered value, raised once a higher one has been seen more than once |
| House volume | 2,000 ft² at 8 ft, or 120 m² at 2.5 m, marked as assumed |
| System size | Everything is said in shares, and no amounts of heat are shown |
| A chosen sensor no longer exists | That part turns unknown and says why when touched. The dialog offers a replacement |

The 65%, the 40% and the typical house are round figures, not from a source.

An entered volume is used before floor area and ceiling height. When both are there, the dialog says so beside the ones that are not used.

An assumed value may describe, but no **Improvement** rests on one. The empty field says what filling it in would unlock.

## What is saved

A draft. Names can still change until the first public release, and after that they are only added ([ADR 0006](adr/0006-house-description-in-its-own-block.md)).

```yaml
type: custom:hvac-card
pattern_fill: true # left out when off
zones_as: list # left out for rooms
house:
  version: 1
  weather: weather.home
  floor_area: 2000 # or volume
  ceiling_height: 8
  rooms:
    - name: Bedroom
      temperature: [sensor.bedroom_temperature]
      zones: [climate.upstairs] # the first is its main zone
      kind: bedroom # living, bedroom, study, kitchen or other; left out when the name says it
  outdoor_temperature: sensor.garden_temperature
  outdoor_air:
    - entity: sensor.outdoor_index
      scale: us_aqi
  openings:
    - entity: binary_sensor.bedroom_window
      zone: climate.upstairs
  exhaust_fans:
    - entity: fan.bathroom
  systems:
    - name: Main furnace # left out for the names of its zones
      zones:
        - entity: climate.downstairs
          name: Downstairs
          floor: lower # or upper; left out when the name says it
          abbreviation: DN # left out for the one the card makes up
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
    - kind: space_heater # or wall_unit; left out for equipment with ducts
      zone: climate.downstairs # whose room it stands in; left out for a room of its own
      zones:
        - entity: climate.study_heater
```

The dialog keeps settings it doesn't recognise. An unknown kind of part never stops the card: it is named below the picture when the equipment is seen up close.

A room's reading may be a single sensor in YAML. The dialog always saves a list.
