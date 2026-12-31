import { nothing, svg, type SVGTemplateResult } from 'lit';

export type Drawing = SVGTemplateResult | typeof nothing;

export interface StrokeOptions {
  opacity?: number;
  dash?: string;
  /** Straight ends instead of round ones. */
  cut?: boolean;
}

export const path = (d: string, colour: string, width: number, { opacity = 1, dash = 'none', cut = false }: StrokeOptions = {}) =>
  svg`<path d=${d} fill="none" stroke=${colour} stroke-width=${width} stroke-linejoin="round" stroke-linecap=${cut ? 'butt' : 'round'}
    stroke-dasharray=${dash} opacity=${opacity} />`;

/** Dashes that travel along a path, in picture units a second: towards its end, or its start when the speed is negative. */
export const drift = (d: string, colour: string, width: number, [dash, space]: [number, number], speed: number, opacity = 1) => {
  const period = dash + space;
  const style = `--travel:${speed > 0 ? -period : period}px;--every:${(period / Math.abs(speed)).toFixed(2)}s`;
  return svg`<path class="drift" style=${style} d=${d} fill="none" stroke=${colour} stroke-width=${width}
    stroke-dasharray="${dash} ${space}" stroke-linecap="round" opacity=${opacity} />`;
};

/** On a light and on a dark dashboard. An image can't see the card's colour variables, so `--glow` and `--cool` are repeated here. */
const GLOW = { warm: { light: '#f08a3c', dark: '#e0702a' }, cool: { light: '#2388e0', dark: '#4fa6f2' } };

export interface GlowOptions {
  colour: keyof typeof GLOW;
  width: number;
  opacity: number;
  /** The part of the picture that the glow stays within. */
  box: readonly [x: number, y: number, width: number, height: number];
}

/**
 * A blurred line. It is an image, so that the browser blurs it once. As part of the picture it would be blurred again
 * for everything that moves over it, which halves the frame rate on a wall screen.
 */
export const glow = (d: string, { colour, width, opacity, box }: GlowOptions): SVGTemplateResult => {
  const [x, y, across, down] = box;
  const place = `x="${x}" y="${y}" width="${across}" height="${down}"`;
  const image = (stroke: string) => `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${across}" height="${down}" viewBox="${box.join(' ')}"><filter id="soft" filterUnits="userSpaceOnUse" ${place}><feGaussianBlur stdDeviation="6"/></filter><path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width.toFixed(2)}" stroke-linejoin="round" stroke-linecap="round" opacity="${opacity.toFixed(3)}" filter="url(#soft)"/></svg>`)}`;
  return svg`${(['light', 'dark'] as const).map((theme) => svg`<image class="on-${theme}" x=${x} y=${y} width=${across} height=${down} href=${image(GLOW[colour][theme])} />`)}`;
};

/** A round glow, from a gradient that `softGradient` defines. */
export const halo = (id: string, x: number, y: number, rx: number, ry = rx, opacity = 1) =>
  svg`<ellipse cx=${x} cy=${y} rx=${rx} ry=${ry} fill="url(#${id})" opacity=${opacity} />`;

export const softGradient = (id: string, colour: string) => svg`<radialGradient id=${id}>
  ${[[0, 1], [0.25, 0.86], [0.5, 0.5], [0.75, 0.16], [1, 0]].map(
    ([offset, opacity]) => svg`<stop offset=${offset} stop-color=${colour} stop-opacity=${opacity} />`,
  )}</radialGradient>`;

export const downward = (id: string, stops: readonly (readonly [offset: number, colour: string, opacity?: number])[]) =>
  svg`<linearGradient id=${id} x1="0" x2="0" y1="0" y2="1">${stops.map(
    ([offset, colour, opacity = 1]) => svg`<stop offset=${offset} stop-color=${colour} stop-opacity=${opacity} />`,
  )}</linearGradient>`;
