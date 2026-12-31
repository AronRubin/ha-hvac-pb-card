import { css } from 'lit';

/** Follows Home Assistant's theme throughout, because the dialog around it is Home Assistant's own. */
export const setupStyles = css`
  :host {
    display: grid;
    gap: 8px;
    --card: var(--ha-card-background, var(--card-background-color, #fff));
    --ink: var(--primary-text-color, #141414);
    --ink-2: var(--secondary-text-color, #5e5e5e);
    --line: var(--divider-color, #e0e0e0);
    --act: var(--primary-color, #0398cf);
    /* The theme's own colour is made for surfaces. Leaning towards the text colour, it can be read as text. */
    --act-ink: color-mix(in srgb, var(--act) 68%, var(--ink));
    --box: var(--ha-color-form-background, color-mix(in srgb, var(--ink) 6%, var(--card)));
    --radius: var(--ha-border-radius-lg, 12px);
    color: var(--ink);
    font-size: 14px;
    line-height: 1.45;
  }
  .unseen {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .icon,
  .picture {
    flex: none;
    display: block;
  }
  p {
    margin: 0;
  }
  small {
    display: block;
    font-size: 12.5px;
    color: var(--ink-2);
    text-wrap: pretty;
  }
  .warning {
    color: var(--warning-color, #b06a00);
  }

  summary {
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary > span:first-of-type {
    flex: 1;
    min-width: 0;
  }
  summary b {
    display: block;
    font-weight: 500;
  }
  summary::after {
    content: '';
    flex: none;
    width: 8px;
    height: 8px;
    margin: -4px 5px 0 0;
    border: solid var(--ink-2);
    border-width: 0 2px 2px 0;
    transform: rotate(45deg);
    transition: transform 0.18s ease-out;
  }
  details[open] > summary::after {
    margin-top: 4px;
    transform: rotate(225deg);
  }
  .section {
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .section > summary {
    min-height: 60px;
    box-sizing: border-box;
    padding: 8px 16px;
    border-radius: var(--radius);
  }
  .section > summary > .icon {
    color: var(--ink-2);
  }
  .section > summary b {
    font-size: 16px;
  }
  .section > summary small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .section > .inside {
    padding: 4px 16px 20px;
  }
  .look {
    color: var(--warning-color, #b06a00);
  }
  .inside,
  .system {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .system + .system {
    padding-top: 20px;
    border-top: 1px solid var(--line);
  }
  h4 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .tip {
    color: var(--ink-2);
    text-wrap: pretty;
  }
  .parts > .tip {
    padding: 12px 2px;
    border-bottom: 1px solid var(--line);
  }

  fieldset {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    min-width: 0;
    margin: 8px 0 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 4px;
    font-size: 15px;
    font-weight: 500;
  }
  legend + small {
    margin-top: -8px;
  }
  .titled > fieldset {
    margin: 0;
  }
  .titled legend {
    position: absolute;
    clip-path: inset(50%);
  }
  .titled legend + small {
    margin: 0;
  }

  /* Labels and boxes measure the same as Home Assistant's own pickers, which stand beside them. */
  .field {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 4px;
    min-width: 0;
  }
  .field > label {
    display: grid;
    gap: 8px;
  }
  .field > small {
    padding-inline: 2px;
  }
  ha-selector {
    display: block;
  }
  input:not([type='checkbox']),
  select {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    height: 56px;
    padding: 0 16px;
    font: inherit;
    color: var(--ink);
    background: var(--box);
    border: 1px solid transparent;
    border-bottom-color: var(--ink-2);
    border-radius: 6px 6px 0 0;
    caret-color: var(--act);
  }
  input::placeholder {
    color: var(--ink-2);
    opacity: 1;
  }
  input[type='number'] {
    appearance: textfield;
    font-variant-numeric: tabular-nums;
  }
  input::-webkit-inner-spin-button {
    display: none;
  }
  .entry {
    position: relative;
  }
  .entry input {
    padding-inline-end: 52px;
  }
  .entry i {
    position: absolute;
    inset: 0 12px 0 auto;
    display: grid;
    place-items: center;
    font-style: normal;
    color: var(--ink-2);
    pointer-events: none;
  }
  :is(input, select, button, summary):focus-visible {
    outline: 2px solid var(--act);
    outline-offset: -1px;
  }
  .pair {
    align-items: start;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
  }
  .unused {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 12px;
  }
  .unused > p {
    flex: 1 1 180px;
  }
  .pair + small {
    margin-top: -10px;
  }

  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 40px;
    padding: 0 12px;
    font: inherit;
    font-weight: 500;
    color: var(--act-ink);
    background: none;
    border: 0;
    border-radius: 8px;
    cursor: pointer;
  }
  .add {
    justify-self: start;
    background: color-mix(in srgb, var(--act) 12%, transparent);
  }
  .add:hover {
    background: color-mix(in srgb, var(--act) 20%, transparent);
  }
  .plain {
    justify-self: start;
    color: var(--ink-2);
  }
  :is(.plain, .remove):hover {
    background: color-mix(in srgb, var(--ink) 7%, transparent);
  }
  .remove {
    justify-content: center;
    width: 40px;
    padding: 0;
    color: var(--ink-2);
  }

  .zone {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 40px;
    gap: 4px;
  }
  .zone > .remove {
    margin-top: 37px;
  }
  .item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 40px;
    gap: 2px 4px;
    align-items: center;
  }
  .zone > .pair:not(:first-child) {
    margin-top: 8px;
    grid-column: 1;
  }
  .item > .field {
    grid-column: 1;
    margin-bottom: 8px;
  }
  .item > :is(small, .gone) {
    grid-column: 1 / -1;
    padding-inline: 2px;
    overflow-wrap: anywhere;
  }

  .offers {
    display: grid;
    gap: 2px;
    padding: 10px 6px 6px 14px;
    background: color-mix(in srgb, var(--act) 6%, transparent);
    border-radius: 10px;
  }
  .offers > p {
    font-size: 12.5px;
    color: var(--ink-2);
  }
  .offer {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 46px;
  }
  .offer > span {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .offer b {
    font-weight: 500;
  }
  .offer .add {
    background: none;
  }
  .offers summary {
    min-height: 40px;
    padding-inline-end: 8px;
    font-weight: 500;
    color: var(--act-ink);
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 8px;
  }
  .tile {
    position: relative;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 4px;
    padding: 12px 6px 8px;
    font-size: 13px;
    line-height: 1.25;
    text-align: center;
    border: 1px solid var(--line);
    border-radius: 10px;
    cursor: pointer;
  }
  .tile:hover {
    background: color-mix(in srgb, var(--ink) 4%, transparent);
  }
  .tile:has(:checked) {
    background: color-mix(in srgb, var(--act) 10%, transparent);
    border-color: var(--act);
  }
  .tile:has(:focus-visible) {
    outline: 2px solid var(--act);
    outline-offset: 1px;
  }
  .tile input {
    position: absolute;
    /* A dimmed picture is painted above what has no level of its own. */
    z-index: 1;
    top: 6px;
    inset-inline-end: 6px;
    width: 18px;
    height: 18px;
    margin: 0;
    outline: none;
  }
  input[type='checkbox'] {
    accent-color: var(--act);
  }
  .tile:not(:has(:checked)) .picture {
    opacity: 0.55;
  }
  .picture {
    --metal: color-mix(in srgb, var(--ink) 26%, var(--card));
    --edge: color-mix(in srgb, var(--ink) 55%, var(--card));
    --hollow: color-mix(in srgb, var(--ink) 74%, #26333d);
  }
  :host([dark]) .picture {
    --metal: #7d868c;
    --edge: #b9c1c6;
    --hollow: #20272c;
  }
  .picture :is(.metal, .card-frame) {
    fill: var(--metal);
    stroke: var(--edge);
  }
  .picture .dark {
    fill: var(--hollow);
  }
  .picture :is(.slot, .vane, .fold, .mesh, .water, .plate) {
    fill: none;
    stroke: var(--edge);
    stroke-width: 1.6;
    stroke-linecap: round;
  }
  .picture .vane {
    stroke: #c9d2d8;
    stroke-width: 2;
  }
  .picture .blade {
    fill: #a9b6bf;
  }
  .picture .flame {
    fill: #f58a2c;
  }
  .picture :is(.wire, .turn) {
    fill: none;
    stroke: #f58a2c;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .picture .turn-tip {
    fill: #f58a2c;
  }
  .picture .card-frame {
    fill: #c79a62;
    stroke: #94703f;
  }
  .picture .paper {
    fill: #f1efe8;
  }
  .picture .fold {
    stroke: #b9b5a8;
  }
  .picture .pad {
    fill: #dcae6b;
  }
  .picture .mesh {
    stroke: #94652f;
    stroke-width: 1.1;
  }
  .picture .water {
    stroke: #3f97d6;
    stroke-width: 2.4;
  }
  .picture .drop {
    fill: #3f97d6;
  }
  .picture .shine {
    fill: #a77bff;
    opacity: 0.3;
  }
  .picture .tube {
    fill: #b795ff;
  }
  .picture .plate {
    stroke: #dfe6ea;
    stroke-width: 2;
  }
  .picture .charged {
    stroke: #6fb1dd;
  }

  .part {
    border-bottom: 1px solid var(--line);
  }
  .part > summary {
    min-height: 52px;
    padding: 4px 2px;
  }
  .part > summary small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .part > .inside {
    padding: 4px 2px 20px;
  }
  .gone {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    font-size: 13px;
    color: var(--warning-color, #8a5a00);
    overflow-wrap: anywhere;
  }
  .gone > span {
    flex: 1 1 180px;
    color: var(--ink);
  }
  .question {
    display: grid;
    gap: 12px;
    padding: 14px;
    border: 1px solid var(--act);
    border-radius: 10px;
  }
  .answers {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .check {
    display: flex;
    gap: 12px;
    cursor: pointer;
  }
  .check input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 1px 0 0;
  }
  @media (prefers-reduced-motion: reduce) {
    summary::after {
      transition: none;
    }
  }
`;
