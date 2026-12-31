import { css } from 'lit';

/**
 * Text, lines and surfaces follow the Home Assistant theme. The colours for heating, cooling and the two temperature
 * lines are the card's own, because no theme has them; each keeps 3:1 or better with a white or near-black card, and
 * the pairs that share a drawing stay apart for colour-blind readers. In the chart hue only tells the kinds of call
 * apart; the numbered shades are for the flow picture, where harder work is stronger.
 */
export const styles = css`
  :host {
    display: block;
    --card: var(--ha-card-background, var(--card-background-color, #fff));
    --ink: var(--primary-text-color, #141414);
    --ink-2: var(--secondary-text-color, #5e5e5e);
    --line: var(--divider-color, #e2e2e2);
    --soft: color-mix(in srgb, var(--ink) 5%, var(--card));
    --quiet: #8b9095;
    --heat: #e06a18;
    --heat-0: #e06a18;
    --heat-1: #b3420a;
    --heat-2: #7d2706;
    --cool: #2388e0;
    --cool-0: #2388e0;
    --cool-1: #1663b3;
    --cool-2: #0d4584;
    --warning: #8a5a00;
    --warning-soft: #fff3d6;
    --fault: #b3261e;
    --fault-soft: #fdeaea;
    --indoors: #b8551a;
    --outdoors: #3f86bf;
    --tint-comfort: #b8551a;
    --tint-water: #1f78c4;
    --tint-air: #2c8268;
    --track: color-mix(in srgb, var(--ink) 13%, var(--card));
  }
  :host([dark]) {
    --quiet: #7d8287;
    --heat: #f07f35;
    --heat-0: #b8581c;
    --heat-1: #f08038;
    --heat-2: #ffb27a;
    --cool: #4fa6f2;
    --cool-0: #2f74b5;
    --cool-1: #4a9fee;
    --cool-2: #8ccbff;
    --warning: #fbc555;
    --warning-soft: #3a2e10;
    --fault: #ff8f88;
    --fault-soft: #3f1c1b;
    --indoors: #cf7b3c;
    --outdoors: #4d93cc;
    --tint-comfort: #f4a066;
    --tint-water: #71b8f5;
    --tint-air: #6fcbab;
  }
  ha-card {
    overflow: hidden;
    color: var(--ink);
    font-size: 15px;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
  }
  h2, h3, p {
    margin: 0;
  }
  svg {
    display: block;
  }
  svg text {
    fill: currentColor;
    font-family: inherit;
  }
  .icon {
    flex: none;
  }
  .quiet {
    color: var(--ink-2);
  }
  .warning {
    color: var(--warning);
  }
  .halo text,
  text.halo {
    paint-order: stroke;
    stroke: var(--card);
    stroke-width: 6px;
    stroke-linejoin: round;
  }
  .pair {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  button {
    font: inherit;
    color: inherit;
    text-align: start;
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
  }
  :is(button, summary, .scrub):focus-visible {
    outline: 2px solid var(--cool);
    outline-offset: -2px;
    border-radius: 6px;
  }
  .action {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 0 16px;
    border-radius: 10px;
    background: var(--soft);
  }
  .action:hover {
    background: color-mix(in srgb, var(--ink) 9%, var(--card));
  }

  small {
    font-size: 13px;
    color: var(--ink-2);
  }

  header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 2px 12px;
    padding: 13px 16px 0;
  }
  h2 {
    font-size: 22px;
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.01em;
  }
  .verdict {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  /* What needs attention keeps its own colour, on a surface where that colour can be read. */
  .verdict:is(.fault, .warning, .unknown) {
    padding: 2px 10px 2px 7px;
    border-radius: 99px;
    color: var(--ink);
    background: var(--card);
  }
  .verdict.warning {
    color: var(--warning);
  }
  .verdict.fault {
    color: var(--fault);
  }

  .hold {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 9px;
    width: 100%;
    min-height: 48px;
    padding: 6px 16px;
  }
  b {
    font-weight: 600;
  }
  .soon {
    margin-inline-start: auto;
  }
  :is(.hold, button.chart, .chart-head):hover {
    background: color-mix(in srgb, var(--ink) 4%, transparent);
  }

  /* Two to a line; an odd one, and what is coming, takes a line of its own. */
  .holds {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 10px 6px 2px;
  }
  .holds small {
    grid-column: 1 / -1;
    padding: 0 10px;
    line-height: 1;
  }
  .holds button {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
    min-height: 44px;
    padding: 0 10px;
    border-radius: 10px;
  }
  /* A line of space between the two columns, so that a value is not read with the name after it. */
  .holds button:nth-of-type(odd) {
    margin-inline-end: 8px;
  }
  .holds button:hover {
    background: color-mix(in srgb, var(--ink) 4%, transparent);
  }
  /* Tells which letters in the picture and the chart stand for this name. */
  .holds .short {
    flex: none;
    min-width: 20px;
    box-sizing: border-box;
    padding: 1px 4px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--ink) 9%, var(--card));
    font-size: 12.5px;
    font-style: normal;
    font-weight: 600;
    line-height: 1.3;
    text-align: center;
  }
  .holds .name {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .holds b {
    white-space: nowrap;
  }
  .holds.tight button {
    flex-wrap: wrap;
    align-content: center;
    gap: 0 7px;
    padding-block: 5px;
    line-height: 1.3;
  }
  .holds.tight .name {
    flex: 1 1 60%;
  }
  .holds.tight button > :last-child {
    flex-basis: 100%;
  }
  .holds .soon {
    grid-column: 1 / -1;
    margin: 0;
    padding: 2px 10px 6px;
    white-space: normal;
  }
  .which {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding: 12px 16px 4px;
  }
  .which button {
    min-height: 44px;
    padding: 0 16px;
    border-radius: 10px;
    background: var(--soft);
  }
  .which [aria-pressed='true'] {
    font-weight: 600;
    background: color-mix(in srgb, var(--ink) 16%, var(--card));
  }

  .finding {
    margin: 14px 16px 4px;
    padding: 12px;
    border-radius: 12px;
    background: var(--warning-soft);
  }
  .finding .icon,
  .finding h3 {
    color: var(--warning);
  }
  .finding.fault {
    background: var(--fault-soft);
  }
  .finding.fault :is(.icon, h3) {
    color: var(--fault);
  }
  .finding.silence {
    background: var(--soft);
  }
  .finding.silence :is(.icon, h3) {
    color: var(--ink);
  }
  .finding-head {
    display: flex;
    gap: 10px;
  }
  h3 {
    font-size: 16px;
    font-weight: 600;
  }
  .finding p {
    margin-top: 2px;
  }
  details {
    margin-top: 6px;
    font-size: 14px;
  }
  summary {
    cursor: pointer;
    padding: 6px 0;
  }
  .finding .action {
    margin-top: 8px;
    background: var(--card);
  }

  .chart {
    display: block;
    width: 100%;
    padding: 4px 0 10px;
  }
  button.chart {
    cursor: zoom-in;
  }
  .chart-head {
    display: grid;
    position: relative;
    /* The second starts just past the line for now, where the words of the rows start too. */
    grid-template-columns: calc(50% + 12px) 1fr;
    align-items: start;
    box-sizing: border-box;
    width: 100%;
    padding: 2px 16px 0;
  }
  .chart-head > span:not(.unseen) {
    display: grid;
    line-height: 1.35;
    white-space: nowrap;
  }
  /* In the corner, beside the short line of the two, so that it takes no width from the long one. */
  .chart-head > :last-child {
    position: absolute;
    top: 3px;
    right: 14px;
  }
  .scrub {
    cursor: crosshair;
    touch-action: pan-y;
  }
  .readout {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    align-content: center;
    gap: 4px 10px;
    height: 62px;
    box-sizing: border-box;
    margin: 8px 12px 2px;
    padding: 7px 12px;
    border-radius: 10px;
    background: var(--soft);
    font-size: 14px;
    white-space: nowrap;
  }
  .readout > :nth-child(2) {
    grid-column: span 2;
  }
  .readout .pair {
    min-width: 0;
  }
  .readout.several {
    height: auto;
  }
  .readout.several > :nth-child(2) {
    grid-column: auto;
  }
  .readout.several .system {
    grid-column: 1 / -1;
  }
  .readout.several .asked {
    grid-column: 1 / -1;
  }
  .readout.shared .system {
    grid-column: span 2;
  }
  .says {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .readout .pair b {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 16px;
    padding: 6px 16px 8px;
    font-size: 13px;
  }
  .legend i {
    flex: none;
    width: 14px;
    height: 12px;
    border-radius: 2px;
  }

  .rows {
    padding-bottom: 8px;
  }
  .row {
    --tint: var(--tint-comfort);
  }
  .row.water {
    --tint: var(--tint-water);
  }
  .row.air {
    --tint: var(--tint-air);
  }
  .row.warn {
    --tint: var(--warning);
  }
  .row > button {
    display: flex;
    align-items: center;
    width: 100%;
    padding: 0 12px 0 0;
  }
  .row > button:hover {
    background: color-mix(in srgb, var(--tint) 9%, transparent);
  }
  .recent {
    flex: none;
    overflow: visible;
  }
  .mark {
    flex: none;
    align-self: start;
    margin: 13px 6px 0 11px;
    color: var(--tint);
  }
  .words {
    flex: 1;
    min-width: 0;
    display: grid;
    line-height: 1.25;
  }
  .words b {
    font-size: 15.5px;
  }
  .levels {
    margin-top: 12px;
  }
  .level {
    fill: #3fa36b;
    opacity: 0.28;
  }
  .level.fair {
    fill: #e0a526;
  }
  .level.poor {
    fill: #e0562c;
  }
  .level.here {
    opacity: 1;
  }
  .detail {
    padding: 4px 16px 14px;
  }
  .detail > small {
    display: block;
  }
  .fact {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 5px 0;
  }
  .fact > :nth-child(2) {
    flex: 1;
  }
  .fact > :last-child {
    text-align: end;
  }
  .fact.warning {
    font-weight: 600;
  }
  .note {
    margin-top: 8px;
    font-size: 14px;
    color: var(--ink-2);
  }
  .empty {
    display: grid;
    justify-items: center;
    gap: 10px;
    padding: 36px 24px;
    text-align: center;
    text-wrap: balance;
    color: var(--ink-2);
  }
  .beside {
    padding: 8px 16px;
  }
  .note.padded {
    padding: 0 16px 14px;
  }
  .rooms {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 6px 14px;
    margin-top: 10px;
  }
  .rooms b {
    text-align: end;
  }

  /* Motion shows what runs, and how fast. Nothing moves for decoration. */
  @keyframes drift { to { stroke-dashoffset: var(--travel); } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @keyframes flicker { 30% { transform: scale(0.94, 1.07); } 62% { transform: scale(1.05, 0.93); } }
  @keyframes away {
    0% { opacity: 0; transform: none; }
    30% { opacity: 1; }
    100% { opacity: 0; transform: translate(var(--dx), var(--dy)); }
  }
  .drift { animation: drift var(--every) linear infinite; }
  .spin { transform-box: fill-box; transform-origin: center; animation: spin var(--every) linear infinite; }
  .flicker { transform-box: fill-box; transform-origin: 50% 100%; animation: flicker 0.9s ease-in-out infinite; }
  .away { animation: away var(--every) ease-out var(--late, 0s) infinite; }
  :host([unseen]) .picture * { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) {
    .picture * { animation: none !important; }
  }
`;
