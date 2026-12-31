import { html, nothing, type TemplateResult } from 'lit';
import type { Extra } from '../model/House.ts';
import { valueOf } from '../model/Reading.ts';
import { icon, type IconName } from './icons.ts';
import { TimeAxis } from './TimeAxis.ts';
import { renderRecent, type TrendOptions } from './Trend.ts';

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
  /** Its last twelve hours, if anything records them. */
  trend?: TrendOptions;
  detail: (width: number) => TemplateResult;
}

const PADDING = 16;

export interface RowOptions {
  now: number;
  width: number;
  open: boolean;
  /** The moment being read in the chart. */
  reading: number | undefined;
  toggle: () => void;
}

/** One line of the card that opens on touch: its past under the chart's past, its words under the hours ahead. */
export const renderRow = (row: Row, { now, width, open, reading, toggle }: RowOptions): TemplateResult => html`
  <section class="row ${row.warning ? 'warn' : row.tint}">
    <button aria-expanded=${open ? 'true' : 'false'} @click=${toggle}>
      ${renderRecent(row.trend, TimeAxis.day(now, width), now, reading)}
      <span class="unseen">${row.name}: </span>
      <span class="mark">${icon(row.icon, 19)}</span>
      <span class="words"><b>${row.title}</b><small>${row.note}</small></span>
    </button>
    ${open ? html`<div class="detail">${row.detail(width - 2 * PADDING)}</div>` : nothing}
  </section>`;

/** One measured value a level down: what it is, how much, and whether that is worth noticing. */
export const renderFact = (name: IconName, label: string, value: string, warning = false): TemplateResult => html`
  <div class="fact ${warning ? 'warning' : ''}">${icon(name, 20)}<span>${label}</span><span>${value}</span></div>`;

/** Sensors the owner added that the card has no explanation for: their name and what they say. */
export const renderExtras = (extras: readonly Extra[]): TemplateResult[] =>
  extras.map(({ name, says }) => renderFact('info', name, valueOf(says) ?? 'not reporting'));
