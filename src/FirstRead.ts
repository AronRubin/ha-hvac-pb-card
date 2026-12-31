import { stageOf } from './analysis/Runs.ts';
import type { AirLevels } from './analysis/AirLevels.ts';
import type { Finding } from './analysis/Findings.ts';
import type { SystemStory } from './analysis/SystemStory.ts';
import type { Formats } from './Formats.ts';
import type { House, SystemReadings } from './model/House.ts';
import { valueOf } from './model/Reading.ts';
import { gapTo, type Activity } from './model/ZoneReadings.ts';

export type Tone = 'plain' | 'ok' | 'expected' | 'warning' | 'fault' | 'unknown';
type Verdict = [tone: Tone, words: string];

export const HEADLINE: Record<Activity, string> = {
  heating: 'Heating',
  cooling: 'Cooling',
  defrosting: 'Defrosting',
  drying: 'Drying the air',
  fan: 'Fan only',
  resting: 'Resting',
  off: 'Off',
};

const LEVEL = ['low', 'high', 'flat out'] as const;

/** Of several verdicts on the weather, the first of these is worth the place. */
const NOTABLE: readonly Tone[] = ['warning', 'expected', 'ok'];

/**
 * What the card says before anyone touches it: what it is doing, and whether that is usual for this weather. Several
 * systems are named only where they differ, and one that rests only when all do.
 */
export class FirstRead {
  readonly headline: string;
  readonly verdict: string;
  readonly tone: Tone;

  constructor(house: House, systems: readonly SystemStory[], air: AirLevels, findings: Finding[], formats: Formats) {
    this.headline = systems.length > 1 ? headlineOfAll(systems, findings) : headlineOf(systems[0]!, findings);
    [this.tone, this.verdict] = verdictOf(house, systems, air, findings, formats);
  }
}

/** What the system is doing. A thermostat may call itself idle while its fan is set to stay on. */
export function activityOf({ activity: reading, airflow, maxAirflow }: SystemReadings): Activity | undefined {
  const activity = valueOf(reading);
  const moving = airflow.mark !== 'unknown' && maxAirflow !== undefined && airflow.value > maxAirflow * 0.05;
  return activity === 'resting' && moving ? 'fan' : activity;
}

const lower = (words: string): string => words.charAt(0).toLowerCase() + words.slice(1);

/** What one system does, in words that stand alone. */
export function headlineOf({ system, activity, justEnded }: SystemStory, findings: readonly Finding[]): string {
  const faulty = findings.some(({ kind, system: about }) => kind === 'fault' && about === system.id);
  if (justEnded && !faulty) return `${HEADLINE[justEnded]} just ended`;
  if (activity === undefined) return system.zones.every(({ reporting }) => reporting) ? 'Activity not reported' : 'No word from the thermostat';
  if (activity !== 'heating' && activity !== 'cooling') return faulty && activity !== 'fan' ? 'Stopped by a fault' : HEADLINE[activity];
  const call = activity === 'heating' ? 'heat' : 'cool';
  const effort = valueOf(system.effort[call]);
  if (activity === 'heating' && system.heaters.some(({ backup, running }) => backup && valueOf(running)))
    return valueOf(system.heaters[0]!.running) === false ? 'Heating on backup heat' : 'Heating with backup heat';
  const levels = system.levels[call];
  if (effort === undefined || levels === 'none') return HEADLINE[activity];
  // The lower of two stages is the low one, whatever share is assumed for it.
  return `${HEADLINE[activity]}, ${levels === 'stages' ? LEVEL[effort < 1 ? 0 : 1] : LEVEL[stageOf(effort)]}`;
}

function headlineOfAll(systems: readonly SystemStory[], findings: readonly Finding[]): string {
  const said = systems.map((story) => ({ story, name: story.system.name, words: headlineOf(story, findings) }));
  if (new Set(said.map(({ words }) => words)).size === 1 && said[0]!.story.activity !== undefined) return said[0]!.words;
  const about = ({ name, words, story: { activity } }: (typeof said)[number], short = false) =>
    words.startsWith('No word') ? `no word from ${name}` : `${name} ${lower(short && activity && !words.startsWith('Stopped') ? HEADLINE[activity] : words)}`;
  const faulty = said.find(({ words }) => words.startsWith('Stopped'));
  const telling = said.filter(({ story: { activity, justEnded }, words }) => justEnded || words.startsWith('Stopped') || (activity !== 'resting' && activity !== 'off'));
  if (!telling.length) return HEADLINE.resting;
  if (telling.length === 1) return upper(about(telling[0]!));
  if (telling.length === 2) return upper(telling.map((one) => about(one, true)).join(', '));
  if (faulty) return about(faulty);
  const doing = [...new Set(telling.map(({ story: { activity } }) => (activity ? HEADLINE[activity] : 'Not reporting')))];
  return doing.length === 1 ? `${doing[0]} in ${telling.length === said.length ? 'all' : `${telling.length} of`} ${said.length} systems` : upper(doing.map(lower).join(' and '));
}

const upper = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

function verdictOf(house: House, systems: readonly SystemStory[], air: AirLevels, findings: Finding[], formats: Formats): Verdict {
  if (findings[0]?.kind === 'fault') {
    const since = systems.flatMap(({ system }) => system.faults).find(({ present }) => valueOf(present))?.present.changedAt;
    return ['fault', since ? `Since ${formats.time(since.getTime())}` : 'Fault reported'];
  }
  const zones = systems.flatMap(({ system }) => system.zones);
  const silent = zones.find(({ reporting }) => !reporting);
  if (silent) {
    // The others still say what runs, so only the one that is missing needs a word.
    if (systems.every(({ activity }) => activity !== undefined)) return ['unknown', `No word from ${silent.name}`];
    const seen = silent.activities.points.findLast(({ value }) => value !== undefined)?.value;
    const since = silent.activity.changedAt;
    if (!since) return ['unknown', zones.length > 1 ? `${silent.name} is not in Home Assistant` : 'It is not in Home Assistant'];
    const time = formats.time(since.getTime());
    return ['unknown', seen ? `Last seen ${HEADLINE[seen].toLowerCase()}, ${time}` : `Silent since ${time}`];
  }
  if (air.outdoors?.level === 'poor') return ['warning', 'Poor air outside'];
  if (air.openings.open.length)
    return air.openings.onPurpose
      ? ['ok', 'Windows open on purpose']
      : [findings.some(({ about }) => about === 'opening') ? 'warning' : 'plain', 'Windows open'];

  const outside = valueOf(house.weather.temperature);
  // The picture already says how warm it is outside.
  if (outside === undefined) return ['plain', ''];
  const each = systems.filter(({ activity }, _, { length }) => length === 1 || activity !== 'off').map((story) => ({ name: story.system.name, verdict: againstTheWeather(story, outside, formats) }));
  const tone = NOTABLE.find((one) => each.some(({ verdict }) => verdict[0] === one));
  if (!tone) return ['plain', ''];
  const chosen = each.filter(({ verdict }) => verdict[0] === tone);
  // "Usual" says less than "easier", so it is the one that is true of all.
  const { name, verdict } = chosen.find(({ verdict: [, words] }) => words.startsWith('Usual')) ?? chosen[0]!;
  if (chosen.length === each.length) return verdict;
  // That a part of the house is as usual is not worth a word.
  return tone === 'ok' ? ['plain', ''] : [tone, `${name}: ${lower(verdict[1])}`];
}

/** How hard one system works for the weather, against its own past week. */
function againstTheWeather({ system: { zones, activity: reading }, line }: SystemStory, outside: number, formats: Formats): Verdict {
  const activity = valueOf(reading);
  if (activity === 'off' || activity === undefined) return ['plain', ''];
  const at = formats.degrees(outside);
  const targets = zones.flatMap(({ target }) => valueOf(target) ?? []);
  const middle = targets.length ? targets.reduce((sum, { low, high }) => sum + (low + high) / 2, 0) / targets.length : undefined;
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
    case 'more': {
      // Catching up after the target moved is hard work with a known reason.
      const behind = zones.flatMap(({ target, temperature }) => {
        const [held, now] = [valueOf(target), valueOf(temperature)];
        const gap = held && now !== undefined ? gapTo(held, now) : 0;
        return gap ? [{ gap, to: gap < 0 ? held!.low : held!.high }] : [];
      }).sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap))[0];
      return behind ? ['expected', `Catching up to ${formats.degrees(behind.to)}`] : ['warning', `Harder than usual for ${at}`];
    }
    default:
      return ['plain', ''];
  }
}
