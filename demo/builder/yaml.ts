/** Settings as Home Assistant's YAML editor shows them. Knows only what settings are made of: lists, blocks and plain values. */
export function toYaml(value: unknown, depth = 0): string {
  const pad = '  '.repeat(depth);
  if (Array.isArray(value))
    return value.map((item) => `${pad}- ${isBlock(item) ? toYaml(item, depth + 1).trimStart() : scalar(item)}`).join('\n');
  return Object.entries(value as Record<string, unknown>)
    .filter(([, inner]) => inner !== undefined && !(Array.isArray(inner) && !inner.length))
    .map(([key, inner]) => (isBlock(inner) ? `${pad}${key}:\n${toYaml(inner, depth + 1)}` : `${pad}${key}: ${scalar(inner)}`))
    .join('\n');
}

const isBlock = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** Quoted only where YAML would read it as something else. */
const scalar = (value: unknown): string =>
  typeof value === 'string' && !(/^[A-Za-z][\w .:/-]*$/.test(value) && !/: |^(true|false|yes|no|on|off|null)$/i.test(value) && !value.endsWith(':')) ? JSON.stringify(value) : String(value);
