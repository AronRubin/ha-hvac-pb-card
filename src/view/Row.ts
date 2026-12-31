import { html, nothing, type SVGTemplateResult, type TemplateResult } from 'lit';
import { icon, type IconName } from './icons.ts';

export interface Row {
  icon: IconName;
  /** What the row is about. Read out before its words. */
  name: string;
  /** The colour of its icon and its good range. */
  tint: 'comfort' | 'water' | 'air';
  /** The one thing to know, in a few words. */
  title: string;
  note: string;
  /** Set when the words are worth noticing. */
  warning: boolean;
  /** Where things are now on a scale with a good range. Nothing without a reading. */
  scale: (width: number) => SVGTemplateResult | typeof nothing;
  detail: (width: number) => TemplateResult;
}

/** Below this width of the card, scales are smaller so that the words beside them keep to one line. */
const NARROW = 390;
const PADDING = 16;

/** One line of the card that opens on touch. */
export const renderRow = (row: Row, width: number, open: boolean, toggle: () => void): TemplateResult => html`
  <section class="row ${row.warning ? 'warn' : row.tint}">
    <button aria-expanded=${open ? 'true' : 'false'} @click=${toggle}>
      <span class="disc">${icon(row.icon, 21)}</span>
      <span class="unseen">${row.name}: </span>
      <span class="words"><b>${row.title}</b><small>${row.note}</small></span>
      ${row.scale(width < NARROW ? 116 : Math.min(200, Math.round(width * 0.4)))}
    </button>
    ${open ? html`<div class="detail">${row.detail(width - 2 * PADDING)}</div>` : nothing}
  </section>`;

/** One measured value a level down: what it is, how much, and whether that is worth noticing. */
export const renderFact = (name: IconName, label: string, value: string, warning = false): TemplateResult => html`
  <div class="fact ${warning ? 'warning' : ''}">${icon(name, 20)}<span>${label}</span><span>${value}</span></div>`;
