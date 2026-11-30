import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { decodeAttestationObject } from '@simplewebauthn/server/helpers';
import { createClient } from '@supabase/supabase-js';

const CHALLENGE_TTL_MS = 3 * 60 * 1000;
const MAX_BODY_BYTES = 128 * 1024;
const encoder = new TextEncoder();

function requiredEnv(name) {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

function base64UrlToBytes(value) {
  if (!/^[\w-]+$/.test(value)) throw new Error('Malformed base64url value');
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function bytesToBase64Url(value) {
  let binary = '';
  for (const byte of value) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function platformConfig(origin) {
  const expectedOrigin = requiredEnv('WEBAUTHN_ORIGIN').replace(/\/$/, '');
  const rpID = requiredEnv('WEBAUTHN_RP_ID').toLowerCase();
  const rpName = Deno.env.get('WEBAUTHN_RP_NAME')?.trim() || 'Notre Carnet';
  const parsedOrigin = new URL(origin);
  if (origin.replace(/\/$/, '') !== expectedOrigin) throw new Error('Origin not allowed');
  if (parsedOrigin.protocol !== 'https:' && parsedOrigin.hostname !== 'localhost') {
    throw new Error('WebAuthn requires HTTPS');
  }
  if (parsedOrigin.hostname !== rpID && !parsedOrigin.hostname.endsWith(`.${rpID}`)) {
    throw new Error('RP ID does not match the application origin');
  }
  return { expectedOrigin, rpID, rpName };
}

function clients() {
  const url = requiredEnv('SUPABASE_URL');
  const publishableKeys = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  const publishableKeyMap = publishableKeys ? JSON.parse(publishableKeys) : {};
  const secretKeyMap = secretKeys ? JSON.parse(secretKeys) : {};
  const publishableKey = Deno.env.get('SUPABASE_ANON_KEY')?.trim()
    || Deno.env.get('SUPABASE_PUBLISHABLE_KEY')?.trim()
    || publishableKeyMap.default;
  if (!publishableKey) throw new Error('Missing server configuration: SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  const secretKey = serviceRoleKey || Deno.env.get('SUPABASE_SECRET_KEY')?.trim() || secretKeyMap.default;
  if (!secretKey) throw new Error('Missing server configuration: Supabase Edge secret key');
  return {
    auth: createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    db: createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
}

async function authenticatedUser(request, auth) {
  const token = request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new Error('Authentication required');
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) throw new Error('Invalid Supabase user session');
  return data.user;
}

function json(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function createChallenge(
  db,
  userId,
  ceremony,
  challenge,
  credentialIds = [],
) {
  const now = new Date().toISOString();
  const minuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
  const { count, error: rateLimitError } = await db.from('webauthn_challenges')
    .select('id', { count: 'exact', head: true }).eq('user_id', userId).gt('created_at', minuteAgo);
  if (rateLimitError) throw new Error('Could not check WebAuthn request limit');
  if ((count || 0) >= 12) throw new Error('RATE_LIMITED');
  const cleanupBefore = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const expiredCleanup = await db.from('webauthn_challenges').delete().lt('expires_at', now);
  const consumedCleanup = await db.from('webauthn_challenges').delete()
    .not('consumed_at', 'is', null).lt('created_at', cleanupBefore);
  if (expiredCleanup.error || consumedCleanup.error) throw new Error('Could not clean expired challenges');
  const { data, error } = await db.from('webauthn_challenges').insert({
    user_id: userId,
    ceremony,
    challenge,
    credential_ids: credentialIds,
    expires_at: new Date(Date.now() + CHALLENGE_TTL_MS).toISOString(),
  }).select('id').single();
  if (error || !data) throw new Error('Could not persist WebAuthn challenge');
  return data.id;
}

async function consumeChallenge(
  db,
  userId,
  challengeId,
  ceremony,
) {
  if (!/^[0-9a-f-]{36}$/i.test(challengeId)) throw new Error('Invalid or expired WebAuthn challenge');
  const now = new Date().toISOString();
  const { data, error } = await db.from('webauthn_challenges')
    .update({ consumed_at: now })
    .eq('id', challengeId)
    .eq('user_id', userId)
    .eq('ceremony', ceremony)
    .is('consumed_at', null)
    .gt('expires_at', now)
    .select('challenge, credential_ids')
    .maybeSingle();
  if (error || !data) throw new Error('Invalid or expired WebAuthn challenge');
  return data;
}

async function getOwnedCredential(db, userId, id) {
  const { data, error } = await db.from('webauthn_credentials')
    .select('credential_id, public_key, signature_counter, transports')
    .eq('credential_id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error || !data) throw new Error('Credential not found for this account');
  return data;
}

async function verifyOwnedAssertion(
  db,
  user,
  body,
  config,
) {
  const response = body.credential;
  const id = typeof response?.id === 'string' ? response.id : '';
  if (!response || !id) throw new Error('Malformed WebAuthn assertion');
  const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
  const challenge = await consumeChallenge(db, user.id, challengeId, 'authentication');
  if (!challenge.credential_ids.includes(id)) throw new Error('Credential was not requested for this challenge');

  const stored = await getOwnedCredential(db, user.id, id);
  const verification = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge.challenge,
    expectedOrigin: config.expectedOrigin,
    expectedRPID: config.rpID,
    requireUserVerification: true,
    credential: {
      id: stored.credential_id,
      publicKey: base64UrlToBytes(stored.public_key),
      counter: Number(stored.signature_counter),
      transports: stored.transports,
    },
  });
  if (!verification.verified || !verification.authenticationInfo.userVerified) {
    throw new Error('WebAuthn user verification failed');
  }

  const { newCounter } = verification.authenticationInfo;
  const { data: updated, error: updateError } = await db.from('webauthn_credentials')
    .update({ signature_counter: newCounter, last_used_at: new Date().toISOString() })
    .eq('credential_id', id)
    .eq('user_id', user.id)
    .eq('signature_counter', stored.signature_counter)
    .select('credential_id')
    .maybeSingle();
  if (updateError || !updated) throw new Error('Credential counter changed during verification');
  return id;
}

Deno.serve(async (request) => {
  const configuredOrigin = Deno.env.get('WEBAUTHN_ORIGIN')?.trim().replace(/\/$/, '');
  const origin = request.headers.get('Origin')?.replace(/\/$/, '');
  if (!configuredOrigin || !origin || origin !== configuredOrigin) {
    return json({ error: 'Origin not allowed' }, 403, { 'Vary': 'Origin' });
  }
  const cors = {
    'Access-Control-Allow-Origin': configuredOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors);
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, cors);

  let action = '';
  try {
    const config = platformConfig(origin);
    const { auth, db } = clients();
    const user = await authenticatedUser(request, auth);
    const rawBody = await request.text();
    if (encoder.encode(rawBody).byteLength > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, cors);
    const body = JSON.parse(rawBody);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid request' }, 400, cors);
    action = typeof body.action === 'string' ? body.action : '';

    if (action === 'registration-options') {
      const { data: existing, error } = await db.from('webauthn_credentials')
        .select('credential_id, transports').eq('user_id', user.id);
      if (error) throw new Error('Could not load credentials');
      const options = await generateRegistrationOptions({
        rpName: config.rpName,
        rpID: config.rpID,
        userID: encoder.encode(user.id),
        userName: user.id,
        userDisplayName: 'Notre Carnet',
        attestationType: 'none',
        excludeCredentials: (existing || []).map((item) => ({
          id: item.credential_id,
          transports: item.transports || [],
        })),
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          residentKey: 'preferred',
          userVerification: 'required',
        },
        supportedAlgorithmIDs: [-7, -257],
        timeout: CHALLENGE_TTL_MS,
      });
      const challengeId = await createChallenge(db, user.id, 'registration', options.challenge);
      return json({ challengeId, options }, 200, cors);
    }

    if (action === 'registration-verify') {
      const challengeId = typeof body.challengeId === 'string' ? body.challengeId : '';
      const challenge = await consumeChallenge(db, user.id, challengeId, 'registration');
      const response = body.credential;
      if (!response || typeof response !== 'object') throw new Error('Malformed WebAuthn registration');
      const attestationObject = response.response?.attestationObject;
      if (typeof attestationObject !== 'string') throw new Error('Malformed WebAuthn attestation');
      const decodedAttestation = decodeAttestationObject(base64UrlToBytes(attestationObject));
      // This RP requests attestation conveyance "none". Reject all certificate-bearing formats
      // before verification; the product only needs proof of user verification and the credential key.
      if (decodedAttestation.get('fmt') !== 'none' || decodedAttestation.get('attStmt').size !== 0) {
        throw new Error('Only privacy-preserving none attestation is accepted');
      }
      const verification = await verifyRegistrationResponse({
        response,
        expectedChallenge: challenge.challenge,
        expectedOrigin: config.expectedOrigin,
        expectedRPID: config.rpID,
        requireUserVerification: true,
      });
      const info = verification.registrationInfo;
      if (!verification.verified || !info?.userVerified) throw new Error('WebAuthn registration failed');
      const deviceName = typeof body.deviceName === 'string'
        ? body.deviceName.trim().replace(/[<>\u0000-\u001f]/g, '').slice(0, 80) || 'Passkey'
        : 'Passkey';
      const credential = info.credential;
      const { error } = await db.from('webauthn_credentials').insert({
        credential_id: credential.id,
        user_id: user.id,
        public_key: bytesToBase64Url(credential.publicKey),
        signature_counter: credential.counter,
        transports: credential.transports || [],
        device_name: deviceName,
      });
      if (error) throw new Error('Could not save WebAuthn credential');
      return json({ verified: true, credentialId: credential.id }, 200, cors);
    }

    if (action === 'authentication-options') {
      let credentialQuery = db.from('webauthn_credentials')
        .select('credential_id, transports').eq('user_id', user.id);
      if (typeof body.credentialId === 'string') {
        credentialQuery = credentialQuery.eq('credential_id', body.credentialId);
      }
      const { data: credentials, error } = await credentialQuery;
      if (error) throw new Error('Could not load credentials');
      if (!credentials?.length) return json({ error: 'No registered passkey' }, 404, cors);
      const credentialIds = credentials.map((credential) => credential.credential_id);
      const options = await generateAuthenticationOptions({
        rpID: config.rpID,
        allowCredentials: credentials.map((credential) => ({
          id: credential.credential_id,
          transports: credential.transports || [],
        })),
        userVerification: 'required',
        timeout: CHALLENGE_TTL_MS,
      });
      const challengeId = await createChallenge(db, user.id, 'authentication', options.challenge, credentialIds);
      return json({ challengeId, options }, 200, cors);
    }

    if (action === 'authentication-verify') {
      await verifyOwnedAssertion(db, user, body, config);
      return json({ verified: true }, 200, cors);
    }

    if (action === 'credential-list') {
      const { data, error } = await db.from('webauthn_credentials')
        .select('credential_id, device_name, created_at, last_used_at')
        .eq('user_id', user.id).order('created_at', { ascending: true });
      if (error) throw new Error('Could not load credentials');
      return json({ credentials: data || [] }, 200, cors);
    }

    if (action === 'credential-remove') {
      const credentialId = typeof body.credentialId === 'string' ? body.credentialId : '';
      const assertionId = await verifyOwnedAssertion(db, user, body, config);
      if (credentialId !== assertionId) throw new Error('Reauthentication credential mismatch');
      const { error } = await db.from('webauthn_credentials')
        .delete().eq('credential_id', credentialId).eq('user_id', user.id);
      if (error) throw new Error('Could not remove credential');
      return json({ removed: true }, 200, cors);
    }

    return json({ error: 'Unknown action' }, 400, cors);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'WebAuthn request failed';
    console.error(`WebAuthn ${action || 'request'} failed:`, message);
    const status = /Authentication required|Invalid Supabase user session/.test(message) ? 401
      : /Origin not allowed|RP ID does not match/.test(message) ? 403
      : message === 'RATE_LIMITED' ? 429
      : /not found/i.test(message) ? 404
      : /Invalid or expired|counter changed|Credential was not requested/.test(message) ? 409
      : 400;
    return json({ error: message }, status, cors);
  }
});
