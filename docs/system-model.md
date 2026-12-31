# System model

What every picture, chart and finding is built from. Words in bold are defined in [GLOSSARY.md](../GLOSSARY.md).

## The structure

```
House
  Weather        conditions now, forecast
  Outdoor air    index, particles
  Rooms          readings, openings
  Meters         gas, electricity (never divided between parts)
  Systems
    Zones        target, call, the rooms they serve
    Parts        burner, coil, fan, filter, UV lamp, tank ...
    Circuits     closed or open, the parts they pass through
    Heat flows   from, to, size
    Runs         kind of call, steps
```

- Everything is a list.
- A **System** is equipment joined by at least one **Circuit**. A furnace with AC is one system, a separate water heater another, and a combi boiler with floors and taps is one.
- Comfort, **Load** and heat lost outdoors belong to the **House**, because several systems can heat it.
- Shared equipment belongs to the system and is counted once, never once per zone or indoor head.

## Circuits and heat flows

A **Circuit** carries something. A **Heat flow** is heat crossing from one place or circuit to another. They are kept apart, because air going round delivers nothing by itself.

| Circuit | Kind | Unit of flow |
|---|---|---|
| Room air through ducts | closed | cfm |
| Boiler or floor water | closed | gpm |
| Working fluid | closed, can reverse | usually unknown |
| Burner gas: air in, exhaust out | open | none |
| Tap water: cold in, hot out | open (a recirculation loop closes part of it) | gpm |
| Fresh air: ventilator, exhaust fan | open | cfm |

- A circuit may branch: zones behind dampers, floor loops behind valves, a bypass back to the return. Flow at the fan is therefore not always flow to the rooms.
- The working fluid's direction follows the call. Defrost is shown only when it is reported.
- A burner records where its air comes from (outdoors or the room) and how it vents (natural draft, fan-assisted, sealed, unknown).
- An electric furnace has no burner circuit. Its strips give heat straight to the room air.
- A tank or buffer is a part that **stores** heat, like a battery. It is never a source. It has a level when one is reported, and heat it loses while standing is a heat flow.

**Size of a heat flow:** always a share of the system's maximum; real units (kW, BTU/h) only when a rated output or a heat reading exists. Heat lost outdoors starts as an estimate from the indoor-outdoor difference and is matched to delivered heat once a **Baseline** exists. **Load** uses the same scale, so it can be stated as a share of the maximum or as hours of running with nothing entered.

**Fuel** is something a part uses, with an amount when known. Fuel becoming heat is a heat flow. A house meter may be compared with the sum of its parts, never split between them.

## Parts that wear out

A filter, a humidifier pad, a **UV lamp** and an **Electrostatic cell** each have a **Life left**, as a share. It is a reading like any other: without one the part says it has no reading, never that it is fine.

- A part is **due** at 10% or less. Most makers only count days, so a due part is never called dirty or broken.
- A humidifier has two separate facts: whether it is running, and how much of its pad is left.

## Rooms, zones, openings

- A **Room** has readings. A **Zone** has the target and the call, and serves one or more rooms. A room may be served by several zones.
- Each room has one **main zone**, whose target counts for comfort. It starts as the first zone with an air-temperature target and the owner can change it. A floor-temperature target never counts.
- Three separate facts about a zone: it calls, the equipment runs, heat reaches it.
- An **Opening** (window or door) is open, closed or unknown, with an "on purpose" **Owner's note**, never set by a sensor.

## Calls and runs

- A **Call** is what a system is asked for: heat, cooling, fan, hot water, humidity, drying, fresh air.
- A **Run** is the system answering one kind of call. Several zones asking for the same thing share one run, and the run records which zones were calling.
- Ramps, stage changes, backup heat, defrost and waiting are **Steps** inside the run. Starts of single machines stay countable from the steps.
- Different kinds of call have their own runs, which can overlap. If one has to wait (floors during a shower) it keeps its run and gets a waiting step. A call that is never answered has no run and shows as waiting, not as off.
- The fan's short automatic run-on after a call is the tail of that run. A fan set to stay on is a call for fan and starts a new run.
- A short gap in the data does not end a run.
- **Hot water:** the tap makes the call, and a tank discharges to answer it. Use and recharging are always recorded as separate steps. **Where the run ends is a setting for the owner:** when the tank is recharged (proposed default) or when the tap closes. On a tankless heater both are the same moment. Recharging with no known use is a run with only a recharge step.

**Each step holds:** start and end, kind (working, waiting, defrost, recharging, run-on), **Effort**, flow, and whether backup heat is on.

| | Meaning | When not reported |
|---|---|---|
| Kind of call | hue | taken from the reported action |
| Effort | the main machine's share of its own maximum | one speed: full. Two or many speeds: the typical lowest setting, marked estimated ([setup](setup.md#when-something-isnt-known)). Otherwise unknown, drawn plain |
| Backup heat | a separate mark | not drawn |
| Flow | what the delivering circuit moves, as a share of its own maximum | a real amount, then a speed or percentage, then moving or still, then unknown |

**A block's height is work:** effort for heating and cooling, and flow for a call for fan alone, where the fan is the main machine. Airflow has its own small lane in the enlarged chart. A block whose work is unknown gets one fixed height, paler and outlined, so that it can't be taken for a measured one. An estimated height is drawn like a measured one, and the readout says "about".

- "Backup" is a role a heat source has in its system. If it carries the call alone, effort is its own, still marked as backup.
- The closed rows below the chart draw their last 12 hours on the chart's own time axis, so that a reading can be matched with the runs above it. A moment read in the enlarged chart is marked in the rows too.
- The 24 h chart shows heating, cooling and fan runs. Humidity and fresh-air runs show in their own rows, hot water in its row.

## Readings

Every reading carries its value, unit, age, and one of three marks:

- **Known:** measured, or reported by the maker's equipment.
- **Estimated:** calculated, entered by the owner, or typical for this equipment. Only the last is an **Assumed value**, and no **Improvement** may rest on it.
- **Unknown:** never drawn as off, closed or fine.

The exact source is kept for "How it knows". **Amounts may be estimated; activity may not.** The one allowed conclusion: if a system has a single possible source, a call being answered means that source runs. Activity from an integration known to guess (heating whenever the mode is heat) is marked estimated, and the first read softens its wording.

**Air readings** also carry what they measure, a room or outdoors, the averaging time, and for an index its scale and direction, because some run backwards. Where there is room for one outdoor reading, the index is it; single pollutants belong in the details. Good, fair and poor are worked out from a named standard and never stored as a reading.

**Findings and faults** point at what they are about: a part, room, opening, system or the house.

## What comes forward by itself

At most two things are open at once. In order: a fault, a thermostat that has gone silent, an open window or door that matters, urgent air quality, comfort, the hours ahead. The limits are first guesses, except the air and humidity levels, which come from the sources named in the code.

| What | Limit | Where |
|---|---|---|
| Thermostat silent | nothing reported for 30 minutes | `Findings.ts` |
| Comfort | a room 3 °F or more from the target | `Comfort.ts` |
| Hours ahead | for any system, expected work of 85% of the maximum, or 50% when that is 1.5 times what is expected now | `SystemStory.ts` |
| Air | particles 9 and 35 µg/m³, CO₂ 1,000 and 2,000 ppm, US index 50 and 100 | `AirLevels.ts` |
| Part due | 10% of its life left. Marked on the part; it opens nothing | `PartStatus.ts` |
| Humidity | 30 to 50%, less when severe cold is coming | `HumidityBand.ts` |

## Several zones and systems

- **Zones on shared equipment** are one system. It does what any of its zones asks for, and nothing is counted twice. While one zone is silent and the others rest, what the equipment does is unknown.
- **The first read** is one line when all systems do the same. Otherwise it names the ones that run: "Downstairs heating, low", or two that differ, "Downstairs heating, Upstairs cooling". With three or more at work it counts them. "Resting" means that all rest.
- **The verdict** is the most pressing one, with the system's name in front unless it is true of all. That only a part of the house is as usual is not said.
- **The equipment in the picture** is that of the system a fault is about, or else of the first in the list that is working. It goes by order and not by effort, so that it doesn't change over whenever one works a little harder. Seen up close, there is a button for each system. Stepping back lets the card choose again.
- **Air** is drawn into the zones that call. When the fan runs and none calls, it goes to all. A zone of another system gets its air in that system's colour, without a duct.
- **Comfort** compares each room with what its main zone holds. A zone without room sensors is known by its thermostat.
- **The chart** has a lane for each system. The indoor line is the average of the zones, on a band from the coldest to the warmest.
- **Equipment in a room** (a heater on the floor, a unit on the wall) is a system of its own, and a thermostat is enough. It is drawn in its room, and its air starts there and not at a vent. In a room that another zone heats it is a guest: the picture adds no room for it, and the room shows what that zone's thermostat measures. Each has a magnifier. Up close it shows what it does, its parts, what it measures and what it holds. A house with nothing but such units has no furnace or ducts in the picture. The outdoor part of a wall unit isn't drawn.
- **Abbreviations** stand in for the names of zones and systems only where a name doesn't fit: in the rooms and the list of the picture, over the lanes of the chart and in its readout. The list of what is held then shows the abbreviation beside the full name. A system without a name of its own is shortened to its zones: "LR, B". Readers of the screen always get full names.

## Checked against the eight cases

| Case | How it is described |
|---|---|
| 1. Furnace + 2-stage AC, tankless beside it | Two systems, one gas meter on the house. Furnace and AC share the room-air circuit |
| 2. Heat pump in defrost, strips on | One heat run with a defrost step and the backup mark. Two heat flows at once: room air to outdoors, strips to room air |
| 3. Dual fuel, compressor locked out | One heat run. The furnace carries it alone: its own effort, marked as backup |
| 4. Combi, shower on, floors waiting | A hot water run working, a heat run with a waiting step |
| 5. Boiler, mixed floors, radiators, indirect tank | One system, one water circuit with three branches, each with its own temperature; the tank stores heat |
| 6. Three heads, one refused | One outdoor part, three zones. The refused call waits, but only if the integration reports it; otherwise that head's state is unknown |
| 7. Four zones, two open, bypass open | One heat run listing the calling zones. The bypass is a branch, so flow to the rooms is unknown unless reported |
| 8. A Nest and nothing else | One zone, one system. Heat run from the action; effort and flow unknown. The source is drawn running only if it is the only one entered |

These were checked on paper only.
