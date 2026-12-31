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

  .look {
    position: absolute;
    left: 23.2%;
    top: 47%;
    width: 16%;
    height: 40%;
    cursor: zoom-in;
    border-radius: 6px;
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
  .on-sky {
    transition: opacity 0.3s;
  }
  .close :is(.indoors, .still, .on-sky) {
    opacity: 0 !important;
  }
  .close .only-close {
    opacity: 1;
  }
  .close .look {
    inset: 0;
    width: auto;
    height: auto;
    cursor: zoom-out;
  }
  .close .look:focus-visible {
    outline-offset: -4px;
    box-shadow: none;
  }
  .close .hint {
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
