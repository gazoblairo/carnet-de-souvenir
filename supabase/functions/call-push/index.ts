import * as webpush from '@negrel/webpush';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

function toBase64Url(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

async function signCheckToken(payload: unknown, secret: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const encoded = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded)));
  return `${encoded}.${toBase64Url(signature)}`;
}

async function checkToken(token: string, secret: string) {
  const [encoded, signature, extra] = token.split('.');
  if (!encoded || !signature || extra) return null;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const verified = await crypto.subtle.verify('HMAC', key, fromBase64Url(signature), new TextEncoder().encode(encoded));
  if (!verified) return null;
  try { return JSON.parse(new TextDecoder().decode(fromBase64Url(encoded))); } catch { return null; }
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const projectUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const vapidKeys = Deno.env.get('VAPID_KEYS_JSON');
  const vapidContact = Deno.env.get('VAPID_CONTACT');
  const checkSecret = Deno.env.get('CALL_PUSH_CHECK_SECRET');
  if (!projectUrl || !anonKey || !serviceKey || !checkSecret) return json({ error: 'push_server_not_configured' }, 503);

  const requestUrl = new URL(request.url);
  if (requestUrl.pathname.endsWith('/check')) {
    let checkInput: { token?: string };
    try { checkInput = await request.json(); } catch { return json({ available: false }, 400); }
    const claims = typeof checkInput.token === 'string' && checkInput.token.length <= 4096
      ? await checkToken(checkInput.token, checkSecret) : null;
    if (!claims || typeof claims.callId !== 'string' || typeof claims.calleeId !== 'string'
      || typeof claims.expiresAt !== 'number' || claims.expiresAt < Date.now()) return json({ available: false }, 401);
    const checkUrl = new URL(`${projectUrl}/rest/v1/calls`);
    checkUrl.searchParams.set('select', 'id,callee_id,status,created_at');
    checkUrl.searchParams.set('id', `eq.${claims.callId}`);
    checkUrl.searchParams.set('limit', '1');
    const checkResponse = await fetch(checkUrl, { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } });
    if (!checkResponse.ok) return json({ available: false }, 502);
    const [checkCall] = await checkResponse.json();
    return json({ available: checkCall?.status === 'ringing' && checkCall.callee_id === claims.calleeId
      && Date.now() - Date.parse(checkCall.created_at) <= 60_000 });
  }
  if (!vapidKeys || !vapidContact) return json({ error: 'push_server_not_configured' }, 503);

  const authorization = request.headers.get('Authorization') || '';
  const token = authorization.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);
  const authResponse = await fetch(`${projectUrl}/auth/v1/user`, { headers: { apikey: anonKey, Authorization: `Bearer ${token}` } });
  if (!authResponse.ok) return json({ error: 'unauthorized' }, 401);
  const user = await authResponse.json();

  let input: { action?: string; callId?: string };
  try { input = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  if (input.action !== 'send' || typeof input.callId !== 'string' || input.callId.length > 80) return json({ error: 'invalid_request' }, 400);

  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  const callUrl = new URL(`${projectUrl}/rest/v1/calls`);
  callUrl.searchParams.set('select', 'id,caller_id,callee_id,call_type,status,created_at');
  callUrl.searchParams.set('id', `eq.${input.callId}`);
  callUrl.searchParams.set('limit', '1');
  const callResponse = await fetch(callUrl, { headers });
  if (!callResponse.ok) return json({ error: 'call_lookup_failed' }, 502);
  const [call] = await callResponse.json();
  if (!call || call.caller_id !== user.id || call.status !== 'ringing'
    || Date.now() - Date.parse(call.created_at) > 60_000) return json({ error: 'call_unavailable' }, 409);

  const query = new URLSearchParams({ select: 'id,subscription', user_id: `eq.${call.callee_id}` });
  const subscriptionsResponse = await fetch(`${projectUrl}/rest/v1/call_push_subscriptions?${query}`, { headers });
  if (!subscriptionsResponse.ok) return json({ error: 'subscriptions_lookup_failed' }, 502);
  const subscriptions = await subscriptionsResponse.json();
  if (!subscriptions.length) return json({ sent: 0 });

  const application = await webpush.ApplicationServer.new({
    contactInformation: vapidContact,
    vapidKeys: await webpush.importVapidKeys(JSON.parse(vapidKeys)),
  });
  const checkTokenValue = await signCheckToken({
    callId: String(call.id), calleeId: call.callee_id, expiresAt: Date.now() + 45_000
  }, checkSecret);
  const payload = JSON.stringify({ type: 'incoming-call', callId: call.id, callType: call.call_type,
    title: 'Appel entrant', checkUrl: `${projectUrl}/functions/v1/call-push/check`, checkToken: checkTokenValue, checkKey: anonKey });
  let sent = 0;
  for (const row of subscriptions) {
    const claimed = await fetch(`${projectUrl}/rest/v1/call_push_deliveries`, {
      method: 'POST', headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({ call_id: String(call.id), subscription_id: row.id }),
    });
    if (!claimed.ok) {
      if (claimed.status === 409) continue;
      console.error('Push delivery claim failed.', claimed.status);
      continue;
    }
    try {
      await application.subscribe(row.subscription).pushTextMessage(payload, { ttl: 45 });
      sent += 1;
    } catch (error) {
      const status = Number((error as { status?: number })?.status);
      if (status === 404 || status === 410) {
        await fetch(`${projectUrl}/rest/v1/call_push_subscriptions?id=eq.${row.id}`, { method: 'DELETE', headers });
        await fetch(`${projectUrl}/rest/v1/call_push_deliveries?call_id=eq.${encodeURIComponent(String(call.id))}&subscription_id=eq.${row.id}`, { method: 'DELETE', headers });
      } else {
        await fetch(`${projectUrl}/rest/v1/call_push_deliveries?call_id=eq.${encodeURIComponent(String(call.id))}&subscription_id=eq.${row.id}`, { method: 'DELETE', headers });
        console.warn('Web Push delivery failed.', error);
      }
    }
  }
  return json({ sent });
});
