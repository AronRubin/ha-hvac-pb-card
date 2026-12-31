import { HvacCard } from './HvacCard.ts';
import { HvacCardEditor } from './setup/HvacCardEditor.ts';

// Stored in every user's dashboard as `type: custom:hvac-card`. Never rename it.
const CARD_TYPE = 'hvac-card';

declare global {
  interface Window {
    customCards?: { type: string; name: string; description: string; preview?: boolean; documentationURL?: string }[];
  }
}

if (!customElements.get(CARD_TYPE)) {
  customElements.define(CARD_TYPE, HvacCard);
  customElements.define(`${CARD_TYPE}-editor`, HvacCardEditor);
  (window.customCards ??= []).push({
    type: CARD_TYPE,
    name: 'HVAC card',
    description: 'What your heating and cooling are doing, and whether that is normal',
    preview: true,
    documentationURL: 'https://github.com/AronRubin/ha-hvac-pb-card',
  });
}
