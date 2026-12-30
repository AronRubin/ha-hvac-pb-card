import { css } from 'lit';

/**
 * Text, lines and surfaces follow the Home Assistant theme. The shades for heating and cooling are the card's
 * own, because no theme has three of each: every one keeps 3:1 or better with a white or near-black card, and
 * harder work is darker on light cards and brighter on dark ones.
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
    --wall: #4b5157;
    --soil: #dcd7cf;
    --faint: #c3c8cd;
    --metal: #e9ecee;
    --return-air: #a9b0b7;
    --glow: #f08a3c;
    --glass: #bfe0f5;
    --furniture: #e3e6e9;
    --copper: #b87333;
    --flame-core: #ffc23d;
    --cold-coil: color-mix(in srgb, var(--cool) 45%, var(--card));
    --level-0: var(--line);
    --level-1: color-mix(in srgb, var(--ink-2) 35%, var(--card));
    --level-2: color-mix(in srgb, var(--ink-2) 65%, var(--card));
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
    --wall: #9aa1a8;
    --soil: #2f2b26;
    --faint: #4d5359;
    --metal: #2b2f33;
    --return-air: #70777e;
    --glow: #e0702a;
    --glass: #345469;
    --furniture: #2a2d30;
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

  header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 2px 12px;
    padding: 13px 16px 7px;
  }
  h2 {
    font-size: 20px;
    font-weight: 500;
    line-height: 1.2;
  }
  .verdict {
    display: inline-flex;
    align-items: baseline;
    gap: 5px;
  }
  .verdict .icon {
    align-self: center;
  }
  .verdict.plain {
    color: var(--ink-2);
  }
  .verdict.fault {
    color: var(--fault);
  }
  .picture {
    width: 100%;
    max-width: 620px;
    height: auto;
    margin-inline: auto;
  }
  .schedule {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 2px 12px;
    padding: 10px 16px;
  }
  .schedule b {
    font-weight: 600;
  }

  .finding {
    margin: 2px 16px 12px;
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
    position: relative;
    display: block;
    width: 100%;
    cursor: zoom-in;
  }
  div.chart {
    cursor: auto;
  }
  .corner {
    position: absolute;
    inset-inline-end: 4px;
    top: 0;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    color: var(--ink-2);
  }
  button.corner {
    width: 44px;
    height: 36px;
  }
  .scrub {
    cursor: crosshair;
    touch-action: pan-y;
  }
  .readout {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 14px;
    min-height: 32px;
    padding: 2px 52px 4px 14px;
    font-size: 14px;
  }
  .readout > :first-child {
    min-width: 62px;
  }
  .readout b {
    font-weight: 600;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 16px;
    padding: 4px 16px 12px;
    font-size: 13px;
  }
  .legend i {
    width: 14px;
    height: 12px;
    border-radius: 2px;
  }

  .row {
    border-top: 1px solid var(--line);
  }
  .row > button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 46px;
    padding: 7px 14px 7px 16px;
  }
  .row > button:hover {
    background: var(--soft);
  }
  .strip {
    flex: 0 1 150px;
    min-width: 90px;
  }
  .strip svg {
    max-width: 100%;
  }
  .words {
    flex: 1;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0 10px;
    text-align: end;
  }
  .words:is(.strong, .warning),
  .words .warning {
    font-weight: 600;
  }
  .detail {
    padding: 2px 16px 14px;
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
  .note.padded {
    padding: 0 16px 14px;
  }
  .rooms {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 6px 14px;
    margin-top: 6px;
  }
  .rooms svg {
    width: 100%;
  }
  .rooms b {
    font-weight: 600;
    text-align: end;
  }
  footer {
    border-top: 1px solid var(--line);
    padding: 10px 16px;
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
