/** Home Assistant's card frame, reduced to what a card can rely on: a box that follows the theme. */
class StandInHaCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = `
      <style>
        :host {
          display: block;
          box-sizing: border-box;
          color: var(--primary-text-color);
          background: var(--card-background-color);
          border: 1px solid var(--divider-color);
          border-radius: var(--ha-card-border-radius, 12px);
        }
      </style>
      <slot></slot>`;
  }
}

customElements.define('ha-card', StandInHaCard);
