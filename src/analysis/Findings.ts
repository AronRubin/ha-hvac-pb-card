import type { Formats } from '../Formats.ts';
import type { House, PartKind, SystemReadings } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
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
  /** The openings the owner can say are open on purpose. */
  openings?: string[];
}

/** Shorter silences happen by themselves and end by themselves. The first read still says so at once. */
const LONG_SILENCE = 30 * MINUTE;

/** In the order they come forward. */
export function findingsOf(house: House, air: AirLevels, now: number, formats: Formats): Finding[] {
  const system = house.systems[0]!;
  return [...faults(system, formats), ...silence(system, now, formats), ...openings(house, system, air)];
}

function faults({ faults: listed, parts, zones }: SystemReadings, formats: Formats): Finding[] {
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
        evidence: `The equipment reports this itself.${temperature === undefined ? '' : ` The house is at ${formats.degrees(temperature)} now.`}`,
        ...(heater && { about: heater }),
      };
    });
}

function silence({ zones }: SystemReadings, now: number, formats: Formats): Finding[] {
  const { activity, reporting } = zones[0]!;
  const since = activity.changedAt?.getTime();
  if (reporting || since === undefined || now - since < LONG_SILENCE) return [];
  return [
    {
      kind: 'silence',
      icon: 'thermometer',
      title: `Thermostat silent for ${formats.duration(now - since)}`,
      advice: 'The heating or cooling is probably still working. Check the thermostat’s screen and Wi-Fi, then its integration in Home Assistant.',
      evidence: `Nothing has arrived since ${formats.time(since)}, so the card can’t tell what is running.`,
    },
  ];
}

function openings(house: House, { zones }: SystemReadings, air: AirLevels): Finding[] {
  const open = house.openings.filter((opening) => valueOf(opening.open) && !opening.onPurpose);
  if (!open.length) return [];
  const activity = valueOf(zones[0]!.activity);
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
  if (activity === 'heating' || activity === 'cooling')
    return [
      {
        ...base,
        advice: `Close ${open.length > 1 ? 'them' : 'it'}, or pause the ${activity}: you are ${activity} the outdoors.`,
        evidence: `Its sensor reports it open while the system is ${activity}.`,
      },
    ];
  return [];
}
