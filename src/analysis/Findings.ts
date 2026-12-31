import type { Formats } from '../Formats.ts';
import type { House, PartKind, SystemReadings } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import type { ZoneReadings } from '../model/ZoneReadings.ts';
import type { AirLevels } from './AirLevels.ts';
import { MINUTE } from './Runs.ts';

/** Something that comes forward by itself: a fault, missing data or an improvement. */
export interface Finding {
  kind: 'fault' | 'silence' | 'improvement';
  icon: 'flame' | 'snow' | 'thermometer' | 'window-open';
  title: string;
  advice: string;
  evidence: string;
  /** What it is about, so the flow picture can mark it. */
  about?: PartKind | 'opening';
  /** The system it is about, unless it is about the whole house. */
  system?: string;
  /** The openings the owner can say are open on purpose. */
  openings?: string[];
}

/** Shorter silences happen by themselves and end by themselves. The first read still says so at once. */
const LONG_SILENCE = 30 * MINUTE;

/** In the order they come forward. */
export function findingsOf(house: House, air: AirLevels, now: number, formats: Formats): Finding[] {
  const zones = house.systems.flatMap((system) => system.zones.map((zone) => ({ zone, system: system.id })));
  return [...house.systems.flatMap((system) => faults(system, zones.length > 1, formats)), ...silence(zones, now, formats), ...openings(house, air)];
}

function faults({ id, faults: listed, parts, zones }: SystemReadings, several: boolean, formats: Formats): Finding[] {
  const heater = (['burner', 'electric_heater'] as const).find((kind) => parts.has(kind));
  return listed
    .filter(({ present }) => valueOf(present))
    .map(({ name, present }) => {
      const since = present.changedAt ? ` since ${formats.time(present.changedAt.getTime())}` : '';
      const temperature = valueOf(zones[0]!.temperature);
      return {
        kind: 'fault' as const,
        icon: 'flame' as const,
        title: `${name}${since}`,
        advice: 'Read the code on the thermostat or the equipment, then call your technician.',
        evidence: `The equipment reports this itself.${temperature === undefined ? '' : ` ${several ? zones[0]!.name : 'The house'} is at ${formats.degrees(temperature)} now.`}`,
        system: id,
        ...(heater && { about: heater }),
      };
    });
}

/** All of them silent at once have one cause, such as the maker's online service, and get one finding. */
function silence(zones: readonly { zone: ZoneReadings; system: string }[], now: number, formats: Formats): Finding[] {
  const silent = zones.flatMap(({ zone: { name, reporting, activity }, system }) => {
    const since = activity.changedAt?.getTime();
    return reporting || since === undefined || now - since < LONG_SILENCE ? [] : [{ name, system, since }];
  });
  const all = silent.length === zones.length;
  return (all ? silent.slice(0, 1) : silent).map(({ name, system, since }) => ({
    kind: 'silence',
    icon: 'thermometer',
    title: `${!all ? `${name} thermostat` : zones.length > 1 ? 'All thermostats' : 'Thermostat'} silent for ${formats.duration(now - since)}`,
    advice: 'The heating or cooling is probably still working. Check the thermostat’s screen and Wi-Fi, then its integration in Home Assistant.',
    evidence: `Nothing has arrived since ${formats.time(since)}, so the card can’t tell what is running.`,
    system,
  }));
}

function openings(house: House, air: AirLevels): Finding[] {
  const open = house.openings.filter((opening) => valueOf(opening.open) && !opening.onPurpose);
  if (!open.length) return [];
  // Its own zone's equipment first, but air moves through a house, so any that runs counts.
  const own = house.systems.filter(({ zones }) => zones.some(({ id }) => open.some(({ zone }) => zone === id)));
  const activity = [...own, ...house.systems].map((system) => valueOf(system.activity)).find((one) => one === 'heating' || one === 'cooling');
  const names = open.map(({ name }) => name).join(' and ');
  const base = {
    kind: 'improvement' as const,
    icon: 'window-open' as const,
    about: 'opening' as const,
    title: `${names} ${open.length > 1 ? 'are' : 'is'} open`,
    openings: open.map(({ id }) => id),
  };
  if (air.outdoors?.level === 'poor')
    return [
      {
        ...base,
        advice: `Close ${open.length > 1 ? 'them' : 'it'}: the air outside is worse than the filter can keep up with.`,
        evidence: `Its sensor reports it open. ${air.outdoors.scale === 'pm25' ? `Fine particles outside are at ${Math.round(air.outdoors.now)} µg/m³` : `The outdoor index is ${Math.round(air.outdoors.now)}, and above 100 is poor`}.`,
      },
    ];
  if (activity)
    return [
      {
        ...base,
        advice: `Close ${open.length > 1 ? 'them' : 'it'}, or pause the ${activity}: you are ${activity} the outdoors.`,
        evidence: `Its sensor reports it open while the system is ${activity}.`,
      },
    ];
  return [];
}
