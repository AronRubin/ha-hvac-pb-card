/** What a room is for. It only picks the furniture in the picture. */
export type RoomKind = 'living' | 'bedroom' | 'study' | 'kitchen' | 'other';

export const ROOM_KINDS: readonly RoomKind[] = ['living', 'bedroom', 'study', 'kitchen', 'other'];

export type Floor = 'upper' | 'lower';

const KINDS: [RoomKind, RegExp][] = [
  ['other', /bath|toilet|hall|basement|cellar|garage|laundry|utility|attic|closet|keller|flur|bad\b/i],
  ['bedroom', /bed|nursery|guest|upstairs|sleep|schlaf|kinder|chambre|dormitorio|slaap/i],
  ['kitchen', /kitchen|dining|pantry|küche|kueche|cuisine|cocina|keuken/i],
  ['study', /study|office|\bden\b|library|büro|arbeits|bureau|estudio|werkkamer/i],
  ['living', /living|family|lounge|great room|downstairs|wohn|salon|\bsala\b|woon/i],
];

/** A guess from the name, which a wrong answer does no harm to: the furniture is only a shadow on the wall. */
export const kindFromName = (name: string): RoomKind | undefined => KINDS.find(([, words]) => words.test(name))?.[0];

const UPPER = /upstairs|upper|attic|loft|second|top floor|bed|nursery|obergeschoss|étage|arriba|boven/i;
const LOWER = /downstairs|lower|basement|cellar|ground|main|first floor|living|family|kitchen|erdgeschoss|rez-de|abajo|beneden/i;

export const floorFromName = (name: string): Floor | undefined => (UPPER.test(name) ? 'upper' : LOWER.test(name) ? 'lower' : undefined);
