import type { WeekLine } from './analysis/WeekLine.ts';
import { stageOf } from './analysis/Runs.ts';
import type { AirLevels } from './analysis/AirLevels.ts';
import type { Finding } from './analysis/Findings.ts';
import type { Formats } from './Formats.ts';
import type { House, SystemReadings } from './model/House.ts';
import { valueOf } from './model/Reading.ts';
import { gapTo, type Activity } from './model/ZoneReadings.ts';

export type Tone = 'plain' | 'ok' | 'expected' | 'warning' | 'fault' | 'unknown';

const HEADLINE: Record<Activity, string> = {
  heating: 'Heating',
  cooling: 'Cooling',
  defrosting: 'Defrosting',
  drying: 'Drying the air',
  fan: 'Fan only',
  resting: 'Resting',
  off: 'Off',
};

const LEVEL = ['low', 'high', 'flat out'] as const;

/** What the card says before anyone touches it: what it is doing, and whether that is usual for this weather. */
export class FirstRead {
  readonly headline: string;
  readonly verdict: string;
  readonly tone: Tone;

  constructor(
    house: House,
    line: WeekLine | undefined,
    air: AirLevels,
    findings: Finding[],
    formats: Formats,
    justEnded?: 'heating' | 'cooling',
  ) {
    const system = house.systems[0]!;
    this.headline = justEnded && !findings.some(({ kind }) => kind === 'fault') ? `${HEADLINE[justEnded]} just ended` : headlineOf(system, findings);
    [this.tone, this.verdict] = verdictOf(house, system, line, air, findings, formats);
  }
}

/** What the system is doing. A thermostat may call itself idle while its fan is set to stay on. */
export function activityOf({ zones, airflow, maxAirflow }: SystemReadings): Activity | undefined {
  const activity = valueOf(zones[0]!.activity);
  const moving = airflow.mark !== 'unknown' && maxAirflow !== undefined && airflow.value > maxAirflow * 0.05;
  return activity === 'resting' && moving ? 'fan' : activity;
}

function headlineOf(system: SystemReadings, findings: Finding[]): string {
  const activity = activityOf(system);
  if (activity === undefined) return system.zones[0]!.reporting ? 'Activity not reported' : 'No word from the thermostat';
  if (activity !== 'heating' && activity !== 'cooling')
    return findings[0]?.kind === 'fault' && activity !== 'fan' ? 'Stopped by a fault' : HEADLINE[activity];
  const call = activity === 'heating' ? 'heat' : 'cool';
  const effort = valueOf(system.effort[call]);
  if (activity === 'heating' && system.heaters.some(({ backup, running }) => backup && valueOf(running)))
    return valueOf(system.heaters[0]!.running) === false ? 'Heating on backup heat' : 'Heating with backup heat';
  const levels = system.levels[call];
  if (effort === undefined || levels === 'none') return HEADLINE[activity];
  // The lower of two stages is the low one, whatever share is assumed for it.
  return `${HEADLINE[activity]}, ${levels === 'stages' ? LEVEL[effort < 1 ? 0 : 1] : LEVEL[stageOf(effort)]}`;
}

function verdictOf(
  house: House,
  system: SystemReadings,
  line: WeekLine | undefined,
  air: AirLevels,
  findings: Finding[],
  formats: Formats,
): [Tone, string] {
  const zone = system.zones[0]!;
  const outside = valueOf(house.weather.temperature);
  if (findings[0]?.kind === 'fault') {
    const since = system.faults.find(({ present }) => valueOf(present))?.present.changedAt;
    return ['fault', since ? `Since ${formats.time(since.getTime())}` : 'Fault reported'];
  }
  if (!zone.reporting) {
    const seen = zone.activities.points.findLast(({ value }) => value !== undefined)?.value;
    const since = zone.activity.changedAt;
    if (!since) return ['unknown', 'It is not in Home Assistant'];
    const time = formats.time(since.getTime());
    return ['unknown', seen ? `Last seen ${HEADLINE[seen].toLowerCase()}, ${time}` : `Silent since ${time}`];
  }
  if (air.outdoors?.level === 'poor') return ['warning', 'Poor air outside'];
  if (air.openings.open.length)
    return air.openings.onPurpose
      ? ['ok', 'Windows open on purpose']
      : [findings.some(({ about }) => about === 'opening') ? 'warning' : 'plain', 'Windows open'];
  const activity = valueOf(zone.activity);
  // The picture already says how warm it is outside.
  if (outside === undefined || activity === 'off' || activity === undefined) return ['plain', ''];

  const at = formats.degrees(outside);
  const target = valueOf(zone.target);
  const temperature = valueOf(zone.temperature);
  const middle = target && (target.low + target.high) / 2;
  const call = activity === 'heating' || (activity !== 'cooling' && middle !== undefined && outside < middle) ? 'heat' : 'cool';
  switch (line?.verdict(call)) {
    case 'usual':
      return ['ok', `Usual for ${at}`];
    case 'colder than seen':
      return ['expected', `${at}, colder than all week`];
    case 'hotter than seen':
      return ['expected', `${at}, hotter than all week`];
    case 'less':
      return ['ok', `Easier than usual for ${at}`];
    case 'more':
      // Catching up after the target moved is hard work with a known reason.
      return target && temperature !== undefined && gapTo(target, temperature) !== 0
        ? ['expected', `Catching up to ${formats.degrees(temperature < target.low ? target.low : target.high)}`]
        : ['warning', `Harder than usual for ${at}`];
    default:
      return ['plain', ''];
  }
}
