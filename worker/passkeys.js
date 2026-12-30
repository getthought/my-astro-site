// Passkeys: how a player saves their progress with Face ID, a fingerprint or a screen lock, and signs in elsewhere.
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse } from '@simplewebauthn/server';

const MINUTES = 5;
const toText = (bytes) => btoa(String.fromCharCode(...bytes));
const toBytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

/** The address a passkey belongs to. It works on that address and everything under it, so with and without www. */
const homeOf = ({ hostname }) => ['getthought.com', 'g-251.workers.dev'].find((home) => hostname === home || hostname.endsWith(`.${home}`)) ?? hostname;

async function remember({ env }, challenge, player) {
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM challenges WHERE expires < ?').bind(now),
    env.DB.prepare('INSERT INTO challenges (id, player, expires) VALUES (?, ?, ?)').bind(challenge, player, now + MINUTES * 60000),
  ]);
}
/** Whether a challenge was set for this player and not used yet. Asking uses it up. */
const spend = ({ env }, player) => async (challenge) =>
  !!(await env.DB.prepare('DELETE FROM challenges WHERE id = ? AND player = ? AND expires > ? RETURNING id').bind(challenge, player, Date.now()).first());

export async function saveOptions(site, player) {
  const { results } = await site.env.DB.prepare('SELECT id, transports FROM passkeys WHERE player = ?').bind(player.id).all();
  const options = await generateRegistrationOptions({
    rpName: 'getthought paint mixer',
    rpID: homeOf(site.url),
    userID: new TextEncoder().encode(player.id),
    userName: player.name || 'Paint mixer player',
    userDisplayName: player.name || 'Paint mixer player',
    excludeCredentials: results.map(({ id, transports }) => ({ id, transports: JSON.parse(transports) })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
  });
  await remember(site, options.challenge, player.id);
  return options;
}

/** Returns whether the passkey was good, and keeps it if so. */
export async function save(site, player, response) {
  const { verified, registrationInfo } = await verifyRegistrationResponse({
    response,
    expectedChallenge: spend(site, player.id),
    expectedOrigin: site.url.origin,
    expectedRPID: homeOf(site.url),
    requireUserVerification: false,
  }).catch(() => ({ verified: false }));
  if (!verified) return false;
  const { id, publicKey, counter, transports } = registrationInfo.credential;
  await site.env.DB.prepare('INSERT INTO passkeys (id, player, public_key, counter, transports) VALUES (?, ?, ?, ?, ?)')
    .bind(id, player.id, toText(publicKey), counter, JSON.stringify(transports ?? []))
    .run();
  return true;
}

export async function signInOptions(site) {
  const options = await generateAuthenticationOptions({ rpID: homeOf(site.url), userVerification: 'preferred' });
  await remember(site, options.challenge, '');
  return options;
}

/** The id of the player a passkey belongs to, or null if it isn't good. */
export async function signIn(site, response) {
  const { env, place, url } = site;
  const key = await env.DB.prepare('SELECT k.* FROM passkeys k JOIN players p ON p.id = k.player WHERE k.id = ? AND p.place = ?').bind(String(response?.id ?? ''), place).first();
  if (!key) return null;
  const { verified, authenticationInfo } = await verifyAuthenticationResponse({
    response,
    expectedChallenge: spend(site, ''),
    expectedOrigin: url.origin,
    expectedRPID: homeOf(url),
    credential: { id: key.id, publicKey: toBytes(key.public_key), counter: key.counter, transports: JSON.parse(key.transports) },
    requireUserVerification: false,
  }).catch(() => ({ verified: false }));
  if (!verified) return null;
  await env.DB.prepare('UPDATE passkeys SET counter = ? WHERE id = ?').bind(authenticationInfo.newCounter, key.id).run();
  return key.player;
}
