import type { Formats } from '../Formats.ts';
import type { PartKind, SystemReadings, WearingPart } from '../model/House.ts';
import { airflowUnit, valueOf, type Reading } from '../model/Reading.ts';
import type { Activity } from '../model/ZoneReadings.ts';
import type { Finding } from './Findings.ts';

/** What one part is doing, or how much of its life is left. */
export interface PartStatus {
  kind: PartKind;
  name: string;
  says: string;
  state: 'working' | 'resting' | 'unknown' | 'worn' | 'due' | 'fault';
  /** Share of its life that is left, for a part that wears out and reports it. */
  left?: number;
}

/** A part with this share of its life left is due. Most makers only count days, so it is never called dirty or broken. */
export const DUE = 0.1;
/** Below this share of its maximum the fan counts as still. */
const MOVING = 0.05;

const NAME: Record<PartKind, string> = {
  burner: 'Burner', air_conditioner: 'Cooling coil', fan: 'Blower', filter: 'Filter',
  humidifier: 'Humidifier', uv_lamp: 'UV lamp', electrostatic_cell: 'Electrostatic cell',
};

/** Every part the system has. A part that says nothing is never called resting. */
export function partsOf(system: SystemReadings, activity: Activity | undefined, findings: readonly Finding[], formats: Formats): PartStatus[] {
  const faulty = findings.find(({ kind }) => kind === 'fault')?.about;
  return [...system.parts].map((kind): PartStatus => {
    const about = { kind, name: NAME[kind] };
    if (kind === faulty) return { ...about, says: 'Fault', state: 'fault' };
    switch (kind) {
      case 'burner':
        return { ...about, ...source(activity, 'heating', system.effort.heat, system.hasLevels.heat) };
      case 'air_conditioner':
        return { ...about, ...source(activity, 'cooling', system.effort.cool, system.hasLevels.cool) };
      case 'fan':
        return { ...about, ...fan(system, activity, formats) };
      default:
        return wearing(system, kind);
    }
  });
}

type Said = Pick<PartStatus, 'says' | 'state'>;

const SILENT: Said = { says: 'Not reporting', state: 'unknown' };
const RESTING: Said = { says: 'Resting', state: 'resting' };

function source(activity: Activity | undefined, when: Activity, effort: Reading<number>, hasLevels: boolean): Said {
  if (activity === undefined) return SILENT;
  if (activity !== when) return RESTING;
  const share = valueOf(effort);
  if (share === undefined || !hasLevels) return { says: 'Working', state: 'working' };
  return { says: `${effort.mark === 'estimated' ? 'about ' : ''}${Math.round(share * 100)}%`, state: 'working' };
}

function fan({ airflow, maxAirflow }: SystemReadings, activity: Activity | undefined, formats: Formats): Said {
  const flow = valueOf(airflow);
  if (flow !== undefined && maxAirflow)
    return flow > maxAirflow * MOVING ? { says: `${formats.number(flow)} ${airflowUnit(airflow)}`.trim(), state: 'working' } : RESTING;
  if (activity === undefined) return SILENT;
  return activity === 'resting' || activity === 'off' ? RESTING : { says: 'Running', state: 'working' };
}

function wearing({ lives, humidifiers }: SystemReadings, kind: WearingPart): PartStatus {
  const left = valueOf(lives.get(kind) ?? { mark: 'unknown' });
  const name = kind === 'humidifier' && left !== undefined ? 'Humidifier pad' : NAME[kind];
  if (left !== undefined) {
    const due = left <= DUE;
    return { kind, name, says: `${Math.round(left * 100)}% left${due ? ', due' : ''}`, state: due ? 'due' : 'worn', left };
  }
  const running = kind === 'humidifier' ? humidifiers.map(({ running: r }) => valueOf(r)) : [];
  if (running.includes(true)) return { kind, name, says: 'Working', state: 'working' };
  if (running.includes(false)) return { kind, name, ...RESTING };
  return { kind, name, says: 'No reading', state: 'unknown' };
}
