import { svg, type SVGTemplateResult } from 'lit';

/** Drawn for this card on a 24-unit grid, one stroke weight. */
const SHAPES = {
  flame: svg`<path d="M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-6 1-10z"/>`,
  snow: svg`<path d="M12 3v18M4 7.5l16 9M20 7.5l-16 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5"/>`,
  fan: svg`<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="6.6" rx="2.7" ry="3.8"/><ellipse cx="12" cy="6.6" rx="2.7" ry="3.8" transform="rotate(120 12 12)"/><ellipse cx="12" cy="6.6" rx="2.7" ry="3.8" transform="rotate(240 12 12)"/>`,
  drop: svg`<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>`,
  window: svg`<path d="M5 4h14v16H5zM12 4v16M5 12h14"/>`,
  'window-open': svg`<path d="M9 4h12v16H9zM9 4 4 7v16l5-3M12 12h6"/>`,
  filter: svg`<path d="M7 3h10v18H7zM10 5l4 2-4 2 4 2-4 2 4 2-4 2 4 2"/>`,
  air: svg`<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>`,
  thermometer: svg`<path d="M10 4a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v7"/>`,
  home: svg`<path d="M3 11l9-7 9 7M5 10v10h14V10"/>`,
  clock: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>`,
  cloud: svg`<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 10-1 4.5 4.5 0 0 1 0 9z"/>`,
  fresh: svg`<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l7-7"/>`,
  dial: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 12l3.5-3.5M12 6v1M6 12h1M17 12h1"/>`,
  check: svg`<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  info: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/>`,
  warning: svg`<path d="M12 4l9 16H3zM12 10v5M12 17.3v.2"/>`,
  fault: svg`<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 7.5v5.5M12 16v.2"/>`,
  question: svg`<circle cx="12" cy="12" r="8.5"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7M12 16.3v.2"/>`,
  'zoom-in': svg`<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>`,
  'zoom-out': svg`<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>`,
  add: svg`<path d="M12 5v14M5 12h14"/>`,
  remove: svg`<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 10.5v6M13.5 10.5v6"/>`,
  sun: svg`<circle cx="12" cy="12" r="4"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>`,
  brush: svg`<path d="M20 4c-5 2-9 6-11 9l2 2c3-2 7-6 9-11zM8.5 14.5C5 14.5 6 18 3.5 19.5c3 1.5 8 .5 7-3"/>`,
  more: svg`<path d="M6 9.5l6 6 6-6"/>`,
  less: svg`<path d="M6 14.5l6-6 6 6"/>`,
} as const;

export type IconName = keyof typeof SHAPES;

/** An icon in the colour of the text around it. Words beside it carry the meaning, so it is hidden from readers. */
export const icon = (name: IconName, size = 22): SVGTemplateResult => svg`
  <svg class="icon" viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPES[name]}</svg>`;
