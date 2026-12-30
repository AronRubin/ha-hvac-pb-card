import { html, nothing, type TemplateResult } from 'lit';
import type { Finding } from '../analysis/Findings.ts';
import { icon } from './icons.ts';

/** Something that came forward by itself: what it is, one thing to do, and how the card knows. */
export const renderFinding = (finding: Finding, onPurpose: (openings: string[]) => void): TemplateResult => html`
  <section class="finding ${finding.kind}">
    <div class="finding-head">
      ${icon(finding.icon, 26)}
      <div>
        <h3>${finding.title}</h3>
        <p>${finding.advice}</p>
      </div>
    </div>
    <details>
      <summary>How it knows</summary>
      ${finding.evidence}
    </details>
    ${finding.openings ? html`<button class="action" @click=${() => onPurpose(finding.openings!)}>It’s open on purpose</button>` : nothing}
  </section>`;
