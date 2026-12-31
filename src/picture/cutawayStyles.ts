import { css } from 'lit';

/** The Cutaway theme's own colours. Metal and masonry are darker on a dark dashboard; the sky and the room are not. */
export const cutawayStyles = css`
  :host {
    --steel-hi: #f7f9fa;
    --steel: #dce1e5;
    --steel-lo: #a9b2ba;
    --cavity: #56606a;
    --cavity-lo: #3c454d;
    --part-hi: #dfe5ea;
    --part: #b4bec7;
    --part-lo: #7a868f;
    --duct: #cfd6db;
    --duct-edge: #8d989f;
    --copper: #b87333;
    --copper-lo: #7c451c;
    --pvc: #fbfbf8;
    --puff: #fff;
    --cut: #38414a;
    --attic: #8b7863;
    --insulation: #f0b8b4;
    --closet: #c9cfd2;
    --crawl: #a79d90;
    --roof-hi: #6c5a58;
    --roof-lo: #4c4147;
    --earth-hi: #9a8a73;
    --earth-lo: #75674f;
    --grass: #7d9a62;
    --room-hi: #fff5e2;
    --room-lo: #f3e1c4;
    --return-air: #a9b0b7;
    --glow: #f08a3c;
    --fault-mark: #d6352b;
  }
  :host([dark]) {
    --steel-hi: #8a959f;
    --steel: #5d6872;
    --steel-lo: #39424a;
    --cavity: #1f262c;
    --cavity-lo: #12171b;
    --part-hi: #9aa6b0;
    --part: #6c7882;
    --part-lo: #414c55;
    --duct: #3a444c;
    --duct-edge: #6a767f;
    --pvc: #dcdfe0;
    --cut: #0c0f12;
    --attic: #41352c;
    --insulation: #7c5452;
    --closet: #2d343a;
    --crawl: #2c2824;
    --roof-hi: #4d4247;
    --roof-lo: #2f292f;
    --earth-hi: #3d352b;
    --earth-lo: #221e19;
    --grass: #42553c;
    --return-air: #70777e;
    --glow: #e0702a;
    --fault-mark: #ff6a5e;
  }
  :host([dark]) .on-light,
  :host(:not([dark])) .on-dark {
    display: none;
  }
  .lamp-lit {
    --room-hi: #ffe9bf;
    --room-lo: #f0c98d;
  }
  .dark-sky {
    --puff: #c5d0dd;
  }

  /* The words and the picture share one cell. When the words need more room than the sky has, the cell grows and
     more sky shows above the house. */
  .scene {
    position: relative;
    display: grid;
    overflow: hidden;
    container-type: inline-size;
  }
  .scene > * {
    grid-area: 1 / 1;
  }
  .frame {
    position: relative;
    align-self: end;
  }
  .picture {
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .on-sky {
    position: relative;
    z-index: 1;
    margin-bottom: 47%;
    pointer-events: none;
  }
  .dark-sky .on-sky {
    color: #fff;
  }
  .light-sky .on-sky {
    color: #142536;
  }
  .outside {
    display: grid;
    justify-items: start;
    padding: 2.6cqw 16px 0;
    line-height: 1.2;
  }
  .outside b {
    font-size: 25px;
    font-weight: 600;
  }
  .outside > span {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    font-weight: 600;
  }
  .outside i {
    width: 9px;
    height: 9px;
    border: 1.5px solid #fff;
    border-radius: 50%;
    background: #3fa36b;
  }
  .outside i.fair {
    background: #e0a526;
  }
  .outside i.poor {
    background: #e0562c;
  }

  .indoors text {
    fill: #33261b;
  }
  .indoors .small {
    font-size: 14.5px;
  }
  .indoors .cold {
    fill: #0d4d8f;
  }
  .indoors .warm {
    fill: #923004;
  }
  .still {
    fill: #b49d78;
    opacity: 0.5;
  }
  .lamp-lit .still {
    fill: #c08f4e;
    opacity: 0.42;
  }
  .lamp-lit .still:has(.lit) {
    opacity: 0.75;
  }
  .still .line {
    fill: none;
    stroke: #b49d78;
    stroke-width: 2.4;
    stroke-linecap: round;
  }
  .lamp-lit .still .line {
    stroke: #c08f4e;
  }
  .still .lit {
    fill: #fffbe6;
  }

  /* The rooms are as light at night as by day, so words in them are always dark. */
  .zones p {
    position: absolute;
    margin: 0;
    line-height: 1.12;
    color: #33261b;
    pointer-events: none;
  }
  .zones :is(b, span) {
    display: block;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .zones b {
    font-size: 5.7cqw;
    letter-spacing: -0.02em;
  }
  .zones .wide b {
    font-size: 6.5cqw;
  }
  .zones i {
    margin-inline-start: 0.7cqw;
    font-size: max(12px, 3.2cqw);
    font-style: normal;
    letter-spacing: 0;
    /* Air may fall right behind it. */
    text-shadow: 0 0 3px #bcd9f2, 0 0 3px #bcd9f2, 0 0 5px #bcd9f2;
  }
  .zones .warm {
    text-shadow: 0 0 3px #f7bd98, 0 0 3px #f7bd98, 0 0 5px #f7bd98;
  }
  .zones span {
    font-size: max(12.5px, 2.9cqw);
  }
  .cold {
    color: #0d4d8f;
  }
  .warm {
    color: #923004;
  }
  .zone-list {
    position: absolute;
    left: 42%;
    top: 48.4%;
    width: 36%;
    height: 36.2%;
    display: grid;
    align-content: center;
    gap: 0.35cqw;
    color: #33261b;
    font-size: clamp(13px, 3.7cqw, 21px);
    line-height: 1.3;
    pointer-events: none;
  }
  .zone-list p {
    display: flex;
    align-items: center;
    gap: 1.6cqw;
    min-width: 0;
  }
  .zone-list span {
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .zone-list b {
    white-space: nowrap;
  }
  .zone-list small {
    margin-inline-end: 1.2cqw;
    font-size: 0.82em;
    font-weight: 400;
    color: inherit;
  }
  .zone-list .lamp {
    flex: none;
    box-sizing: border-box;
    width: 0.62em;
    height: 0.62em;
    border: 1.5px solid #33261b66;
    border-radius: 50%;
  }
  .zone-list .more {
    font-size: 0.86em;
  }

  .look {
    position: absolute;
    left: 23.2%;
    top: 47%;
    width: 16%;
    height: 40%;
    cursor: zoom-in;
    border-radius: 6px;
  }
  .tall .look {
    top: 51.1%;
    height: 36.8%;
  }
  .tall .on-sky {
    margin-bottom: 53.4%;
  }
  .hint {
    position: absolute;
    right: -3px;
    top: -3px;
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    color: var(--ink);
    background: var(--card);
    box-shadow: 0 1px 3px #0006;
  }
  .look:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 0;
    box-shadow: 0 0 0 5px #142536;
  }
  .camera {
    transform-origin: 0 0;
    transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .only-close {
    opacity: 0;
    transition: opacity 0.3s;
  }
  .indoors,
  .still,
  .zones,
  .zone-list,
  .on-sky {
    transition: opacity 0.3s;
  }
  .close :is(.indoors, .still, .zones, .zone-list, .on-sky) {
    opacity: 0 !important;
  }
  .close .only-close {
    opacity: 1;
  }
  /* Around the unit itself, and never smaller than a finger. */
  .look.unit {
    min-width: 40px;
    min-height: 40px;
    transform: translate(-50%, -50%);
  }
  /* Lower than the heater, where there is only floor, to stay clear of a unit on the wall above. */
  .look.space_heater {
    transform: translate(-50%, -40%);
  }
  .unit .hint {
    width: 20px;
    height: 20px;
  }
  .space_heater .hint {
    left: calc(50% + 7px);
    right: auto;
    top: auto;
    bottom: calc(10% + 1px);
  }
  .wall_unit .hint {
    right: 3px;
    top: calc(50% + 3px);
  }
  .zone-list button {
    flex: none;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin-block: -4px;
    border-radius: 50%;
    pointer-events: auto;
    cursor: zoom-in;
    color: var(--ink);
    background: var(--card);
    box-shadow: 0 1px 3px #0006;
  }
  .close .zone-list button {
    visibility: hidden;
  }
  .look.back {
    inset: 0;
    width: auto;
    height: auto;
    cursor: zoom-out;
  }
  .look.back:focus-visible {
    outline-offset: -4px;
    box-shadow: none;
  }
  .back .hint {
    right: auto;
    left: 10px;
    top: 10px;
    width: 32px;
    height: 32px;
  }
  .parts {
    position: absolute;
    box-sizing: border-box;
    display: grid;
    grid-auto-rows: 1fr;
    margin: 0;
    padding: 2.5% 14px;
    list-style: none;
    border-radius: 12px;
    color: var(--ink);
    background: var(--card);
    font-size: 14.5px;
    line-height: 1.12;
    pointer-events: none;
  }
  .parts,
  .lines {
    animation: appear 0.45s 0.25s both;
  }
  @keyframes appear { from { opacity: 0; } }
  .parts li {
    display: grid;
    grid-template-columns: 1fr auto;
    align-content: center;
    align-items: baseline;
    gap: 4px 6px;
  }
  .parts b {
    font-weight: 600;
    white-space: nowrap;
  }
  .parts :is(.resting, .unknown) b {
    font-weight: 400;
    color: var(--ink-2);
  }
  .parts .due b {
    color: var(--warning);
  }
  .parts .fault b {
    color: var(--fault);
  }
  .parts li > i {
    grid-column: 1 / -1;
    height: 5px;
    border-radius: 3px;
    background: color-mix(in srgb, var(--ink) 15%, transparent);
  }
  .parts i i {
    display: block;
    height: 100%;
    border-radius: 3px;
    background: var(--ink-2);
  }
  .parts .due i i {
    background: var(--warning);
  }

  @container (max-width: 390px) {
    .indoors .small {
      font-size: 17px;
    }
    .outside b {
      font-size: 22px;
    }
    .outside > span {
      font-size: 13px;
    }
    .parts {
      padding-inline: 9px;
      font-size: 13px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .camera,
    .only-close {
      transition: none;
    }
    .parts,
    .lines {
      animation: none;
    }
  }
`;
