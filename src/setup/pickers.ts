type Helpers = { createCardElement(config: object): Promise<HTMLElement> | HTMLElement };
type EditableCard = { getConfigElement?(): Promise<HTMLElement> };

/**
 * Asks Home Assistant to load its own pickers. They are not promised to cards, so the dialog falls back on a text box
 * when they don't come. Opening the editor of one of Home Assistant's own cards is what loads them.
 */
export async function loadPickers(patience = 4000): Promise<boolean> {
  if (customElements.get('ha-selector')) return true;
  const { loadCardHelpers } = window as unknown as { loadCardHelpers?: () => Promise<Helpers> };
  if (!loadCardHelpers) return false;
  const load = async () => {
    const card = await (await loadCardHelpers()).createCardElement({ type: 'entities', entities: [] });
    await (card.constructor as EditableCard).getConfigElement?.();
    await customElements.whenDefined('ha-selector');
    return true;
  };
  return Promise.race([load(), new Promise<boolean>((done) => setTimeout(() => done(false), patience))]).catch(() => false);
}
