import { svg, type SVGTemplateResult } from 'lit';
import type { PartKind } from '../model/House.ts';

/** What each part is called where its owner looks for it. */
export const PART_NAME: Record<PartKind, string> = {
  burner: 'Furnace burner', electric_heater: 'Electric heater', heat_pump: 'Heat pump', air_conditioner: 'Air conditioner', fan: 'Blower', filter: 'Filter',
  humidifier: 'Humidifier', uv_lamp: 'UV lamp', electrostatic_cell: 'Electrostatic cell',
};

/** Each part as it looks when you stand in front of it, 60 wide and 44 tall, in the dialog's own few colours. */
const PICTURE: Record<PartKind, SVGTemplateResult> = {
  burner: svg`<rect x="14" y="2" width="32" height="40" rx="3" class="metal" /><path d="M20 10H40M20 14H40" class="slot" />
    <rect x="19" y="20" width="22" height="17" rx="2" class="dark" />
    ${[25, 35].map((x) => svg`<path d="M${x} 23c1 3 4 4 4 7.5a4 4 0 0 1-8 0c0-2 1-2.5 1.5-3.5 0 1.5 1 2 1.5 2 1-2-.5-4 1-6z" class="flame" />`)}`,
  electric_heater: svg`<rect x="10" y="4" width="40" height="36" rx="3" class="metal" /><rect x="14" y="8" width="32" height="28" rx="1.500" class="dark" />
    ${[15, 22, 29].map((y) => svg`<path d="M17 ${y}l2 3 3-6 3 6 3-6 3 6 3-6 3 6 3-6 2 3" class="wire" />`)}`,
  heat_pump: svg`<rect x="9" y="5" width="42" height="34" rx="3" class="metal" /><path d="M8 40.500H52" class="slot" />
    <circle cx="25" cy="22" r="12.500" class="dark" /><path d="M18.500 20a7 7 0 0 1 12.500-2.500M31.500 24a7 7 0 0 1-12.500 2.500" class="turn" /><path d="M32.500 13.500v5h-5zM17.500 30.500v-5h5z" class="turn-tip" />
    <path d="M42 13H47M42 18H47M42 23H47M42 28H47" class="slot" />`,
  air_conditioner: svg`<rect x="9" y="5" width="42" height="34" rx="3" class="metal" /><path d="M8 40.5H52" class="slot" />
    <circle cx="25" cy="22" r="12.5" class="dark" />${[0, 120, 240].map((turn) => svg`<path transform="translate(25 22) rotate(${turn})" d="M0 0C8-1 8-9 1-11-2-8 0-4 0 0Z" class="blade" />`)}
    <circle cx="25" cy="22" r="2.5" class="metal" /><path d="M42 13H47M42 18H47M42 23H47M42 28H47" class="slot" />`,
  fan: svg`<path d="M30 5A17 17 0 1 0 47 22V5Z" class="metal" /><circle cx="30" cy="22" r="12" class="dark" />
    ${Array.from({ length: 10 }, (_, n) => svg`<path transform="translate(30 22) rotate(${n * 36})" d="M-1-6Q2.5-8 1-11" class="vane" />`)}<circle cx="30" cy="22" r="4" class="metal" />`,
  filter: svg`<rect x="8" y="6" width="44" height="32" rx="2" class="card-frame" /><rect x="12" y="10" width="36" height="24" class="paper" />
    <path d="M15 10V34M19 10V34M23 10V34M27 10V34M31 10V34M35 10V34M39 10V34M43 10V34" class="fold" />`,
  humidifier: svg`<rect x="13" y="4" width="34" height="36" rx="3" class="metal" /><rect x="18" y="10" width="24" height="21" rx="1.5" class="pad" />
    <path d="M18 16l6-6M18 23l13-13M20 29l19-19M27 31l15-15M34 31l8-8" class="mesh" /><path d="M18 8.5H42" class="water" />
    <path d="M30 32.5c1.5 2 2.200 2.800 2.200 4a2.200 2.200 0 0 1-4.400 0c0-1.200.7-2 2.200-4z" class="drop" />`,
  uv_lamp: svg`<rect x="6" y="14" width="48" height="16" rx="8" class="shine" /><rect x="14" y="18" width="34" height="8" rx="4" class="tube" />
    <rect x="8" y="16" width="9" height="12" rx="2" class="metal" /><path d="M10 28C10 36 18 38 26 38" class="slot" />`,
  electrostatic_cell: svg`<rect x="9" y="5" width="42" height="34" rx="2" class="metal" /><rect x="13" y="9" width="34" height="26" class="dark" />
    ${[17, 22, 27, 32, 37, 42].map((x, n) => svg`<path d="M${x} 10.5V33.5" class=${n % 2 ? 'plate charged' : 'plate'} />`)}`,
};

export const partPicture = (kind: PartKind): SVGTemplateResult => svg`<svg class="picture" viewBox="0 0 60 44" width="60" height="44" aria-hidden="true">${PICTURE[kind]}</svg>`;
