type Attributes = Record<string, unknown>;

const STAGE = { heating: /auxHeat(\d)/g, 'heat pump': /heatPump(\d?)/g, cooling: /compCool(\d)/g } as const;

/**
 * The highest stage the thermostat runs, where it lists its equipment. ecobee does, in `equipment_running`:
 * "auxHeat2,fan". It calls an ordinary furnace auxiliary heat too, so the word alone does not mean backup.
 * 0 when it lists its equipment and this is not in it, and nothing when it has no list.
 */
export function stageIn({ equipment_running: running }: Attributes, call: keyof typeof STAGE): number | undefined {
  if (typeof running !== 'string') return undefined;
  const stages = [...running.matchAll(STAGE[call])].map(([, stage]) => Number(stage || 1));
  return Math.max(0, ...stages);
}

/** How integrations say that a target was set by hand or follows no named setting. ecobee, both Honeywells and evohome. */
const UNNAMED: ReadonlySet<string> = new Set([
  'none', 'temp', 'hold', 'nohold', 'holduntil', 'temporaryhold', 'permanenthold', 'temporary', 'permanent', 'nexttransition', 'indefinite',
]);

/** The named setting in force, such as "sleep". The words for a plain hold are not one. */
export function presetIn({ preset_mode: preset }: Attributes): string | undefined {
  if (typeof preset !== 'string') return undefined;
  const plain = preset.toLowerCase().replace(/[^a-z]/g, '');
  if (UNNAMED.has(plain)) return undefined;
  return plain === 'vacationhold' ? 'vacation' : preset;
}
