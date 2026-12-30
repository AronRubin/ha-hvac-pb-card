import { html, nothing, type TemplateResult } from 'lit';
import { icon, type IconName } from './icons.ts';

export interface Row {
  icon: IconName;
  /** Read out in place of the icon. */
  name: string;
  /** The picture in the middle. */
  strip: TemplateResult;
  /** The words at the end: as few as the picture allows. */
  words: string | TemplateResult;
  /** Set when the words are worth noticing. */
  emphasis?: 'strong' | 'warning';
  detail: () => TemplateResult;
}

/** One line of the card that opens on touch. */
export const renderRow = (row: Row, open: boolean, toggle: () => void): TemplateResult => html`
  <section class="row">
    <button aria-expanded=${open ? 'true' : 'false'} @click=${toggle}>
      <span class=${row.emphasis === 'warning' ? 'warning' : ''}>${icon(row.icon, 24)}</span>
      <span class="unseen">${row.name}</span>
      <span class="strip">${row.strip}</span>
      <span class="words ${row.emphasis ?? 'quiet'}">${row.words}</span>
      <span class="quiet">${icon(open ? 'less' : 'more', 18)}</span>
    </button>
    ${open ? html`<div class="detail">${row.detail()}</div>` : nothing}
  </section>`;

/** One measured value a level down: what it is, how much, and whether that is worth noticing. */
export const renderFact = (name: IconName, label: string, value: string, warning = false): TemplateResult => html`
  <div class="fact ${warning ? 'warning' : ''}">${icon(name, 20)}<span>${label}</span><span>${value}</span></div>`;
