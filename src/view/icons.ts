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
  sun: svg`<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>`,
  moon: svg`<path d="M19 14A8 8 0 1 1 10 5a6.5 6.5 0 0 0 9 9z"/>`,
  cloud: svg`<path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 10-1 4.5 4.5 0 0 1 0 9z"/>`,
  rain: svg`<path d="M7 15a4 4 0 0 1 0-8 5 5 0 0 1 10-1 4.5 4.5 0 0 1 0 9zM8 18l-1 3M12.5 18l-1 3M17 18l-1 3"/>`,
  haze: svg`<path d="M4 7h12M8 11h12M3 15h14M9 19h10"/>`,
  wind: svg`<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>`,
  fresh: svg`<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l7-7"/>`,
  dial: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 12l3.5-3.5M12 6v1M6 12h1M17 12h1"/>`,
  check: svg`<path d="M5 12.5l4.5 4.5L19 7.5"/>`,
  info: svg`<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8v.2"/>`,
  warning: svg`<path d="M12 4l9 16H3zM12 10v5M12 17.3v.2"/>`,
  fault: svg`<path d="M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 7.5v5.500M12 16v.2"/>`,
  question: svg`<circle cx="12" cy="12" r="8.500"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.3-1 .8-1 1.700M12 16.300v.2"/>`,
  more: svg`<path d="M6 9.500l6 6 6-6"/>`,
  less: svg`<path d="M6 14.500l6-6 6 6"/>`,
} as const;

export type IconName = keyof typeof SHAPES;

/** An icon in the colour of the text around it. Words beside it carry the meaning, so it is hidden from readers. */
export const icon = (name: IconName, size = 22): SVGTemplateResult => svg`
  <svg class="icon" viewBox="0 0 24 24" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SHAPES[name]}</svg>`;
