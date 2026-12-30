// What a nickname can be.
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';
import { HOUSE_NAMES } from './house.js';

const rude = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });
const RESERVED = /^(getthought|admin|administrator|moderator|support|houseplayer|house|player)$/;
const HATEFUL = /hitler|nazi|kkk|heil/; // the word list leaves these out

/** The name without case, accents, spaces or punctuation. */
export const nameKey = (name) => name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Returns { name } tidied up, or { error } to show the visitor. */
export function checkName(given) {
  const name = String(given ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  const key = nameKey(name);
  if (name.length < 2 || name.length > 16) return { error: 'Pick a nickname of 2 to 16 characters.' };
  if (!/^[\p{Script=Latin}0-9 '_-]+$/u.test(name) || key.length < 2) return { error: 'Use letters, numbers and spaces.' };
  if (RESERVED.test(key) || HOUSE_NAMES.some((one) => nameKey(one) === key)) return { error: 'That nickname is taken. Try another.' };
  // Spelled out as given, without accents, and with the gaps closed up.
  if (HATEFUL.test(key) || [name, name.normalize('NFKD').replace(/\p{M}/gu, ''), key].some((one) => rude.hasMatch(one))) return { error: 'Please pick a different nickname.' };
  return { name, key };
}
