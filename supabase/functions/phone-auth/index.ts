import { createClient } from '@supabase/supabase-js';

const MAX_BODY_BYTES = 8 * 1024;
const MIN_HMAC_SECRET_CHARS = 32;
const encoder = new TextEncoder();

class ConfigurationError extends Error {}
class RateLimitError extends Error {}

function env(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new ConfigurationError(`Missing server configuration: ${name}`);
  return value;
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function normalizePhone(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid phone number or password');
  const phone = value.trim();
  // Require an international E.164 number to avoid ambiguous country-specific parsing.
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw new Error('Phone number must use international E.164 format');
  return phone;
}

function validatePassword(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8 || encoder.encode(value).byteLength > 1024) {
    throw new Error('Password must contain at least 8 characters');
  }
  return value;
}

async function syntheticEmail(phone: string): Promise<string> {
  const secret = env('PHONE_AUTH_HMAC_SECRET');
  if (secret.length < MIN_HMAC_SECRET_CHARS) throw new ConfigurationError('PHONE_AUTH_HMAC_SECRET must be at least 32 characters');
  const domain = env('PHONE_AUTH_EMAIL_DOMAIN').toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain) || domain.includes('..')) {
    throw new ConfigurationError('Invalid PHONE_AUTH_EMAIL_DOMAIN');
  }
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(phone)));
  const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `p-${hex}@${domain}`;
}

async function privateKey(label: string, value: string): Promise<string> {
  const secret = env('PHONE_AUTH_HMAC_SECRET');
  if (secret.length < MIN_HMAC_SECRET_CHARS) throw new ConfigurationError('PHONE_AUTH_HMAC_SECRET must be at least 32 characters');
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`${label}:${value}`)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function clientIp(request: Request): string {
  // Supabase documents cf-connecting-ip as set by its platform. Do not use x-forwarded-for
  // or x-real-ip: these are forwarding headers and Supabase does not document a guarantee
  // that client-supplied values are replaced before the function receives them.
  const ip = request.headers.get('cf-connecting-ip')?.trim();
  if (!ip || ip.length > 45 || /[\s,\r\n%]/.test(ip)) throw new Error('Client address unavailable');
  const ipv4 = ip.split('.');
  const validIpv4 = ipv4.length === 4 && ipv4.every((part) =>
    /^\d{1,3}$/.test(part) && Number(part) <= 255
  );
  let validIpv6 = false;
  if (!validIpv4 && ip.includes(':')) {
    try {
      validIpv6 = new URL(`http://[${ip}]/`).hostname.startsWith('[');
    } catch {
      validIpv6 = false;
    }
  }
  if (!validIpv4 && !validIpv6) throw new Error('Client address unavailable');
  return ip;
}

async function consumeLimit(admin: ReturnType<typeof clients>['admin'], key: string, limit: number, windowSeconds: number): Promise<void> {
  // The SECURITY DEFINER RPC performs an atomic insert/update under a row lock, so
  // simultaneous function instances cannot all pass based on the same stale count.
  const { data, error } = await admin.rpc('phone_auth_consume_limit', {
    p_bucket_key: key,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error || typeof data !== 'boolean') {
    console.error('Phone auth rate limiter unavailable:', error?.code || 'invalid response');
    throw new ConfigurationError('Phone auth rate limiter unavailable');
  }
  if (!data) throw new RateLimitError('Too many attempts');
}

function clients() {
  const url = env('SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY');
  const serviceRoleKey = env('SUPABASE_SERVICE_ROLE_KEY');
  return {
    auth: createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } }),
    admin: createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } }),
  };
}

Deno.serve(async (request: Request) => {
  const allowedOrigin = Deno.env.get('PHONE_AUTH_ALLOWED_ORIGIN')?.trim().replace(/\/$/, '');
  const origin = request.headers.get('Origin')?.trim().replace(/\/$/, '');
  if (!allowedOrigin || !origin || origin !== allowedOrigin) {
    return json({ error: 'Origin not allowed' }, 403, { Vary: 'Origin' });
  }
  const cors = {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors);
  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, cors);

  let action = '';
  try {
    const rawBody = await request.text();
    if (encoder.encode(rawBody).byteLength > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, cors);
    const body: unknown = JSON.parse(rawBody);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'Invalid request' }, 400, cors);
    const input = body as Record<string, unknown>;
    action = typeof input.action === 'string' ? input.action : '';
    if (action !== 'signup' && action !== 'login') return json({ error: 'Unknown action' }, 400, cors);
    const phone = normalizePhone(input.phone);
    const password = validatePassword(input.password);
    const email = await syntheticEmail(phone);
    const { auth, admin } = clients();
    const ip = clientIp(request);
    const phoneKey = await privateKey('phone', phone);
    const ipKey = await privateKey('ip', ip);

    if (action === 'signup') {
      // These server-side buckets also slow automated signup farms that rotate phone numbers.
      await consumeLimit(admin, `signup-ip:${ipKey}`, 5, 60 * 60);
      await consumeLimit(admin, `signup-phone:${phoneKey}`, 2, 24 * 60 * 60);
      // Admin creation confirms this synthetic email immediately. Supabase therefore sends
      // neither a confirmation email nor an SMS; the password remains solely in Supabase Auth.
      const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) {
        const code = (error as { code?: string }).code || '';
        const duplicate = /already.?registered|already.?exists/i.test(error.message) || ['email_exists', 'user_already_exists'].includes(code);
        if (duplicate) return json({ error: 'This phone number is already registered' }, 409, cors);
        console.error('Phone signup technical failure:', code || 'Auth Admin API error');
        return json({ error: 'Account creation is temporarily unavailable' }, 502, cors);
      }

      const { data, error: signInError } = await auth.auth.signInWithPassword({ email, password });
      if (signInError || !data.session || !data.user) {
        // Delete only the user returned by this successful create call; never look up or
        // remove an existing account when sign-in fails.
        const createdId = created.user?.id;
        if (createdId) {
          const { error: cleanupError } = await admin.auth.admin.deleteUser(createdId);
          if (cleanupError) console.error('Phone signup cleanup failed:', cleanupError.code || 'Auth Admin API error');
        }
        console.error('Phone signup session failure:', signInError?.code || 'no session returned');
        return json({ error: 'Account creation is temporarily unavailable' }, 502, cors);
      }
      return json({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
        expires_at: data.session.expires_at,
        token_type: data.session.token_type,
        user: data.user,
      }, 200, cors);
    }

    await consumeLimit(admin, `login-phone:${phoneKey}`, 5, 15 * 60);
    await consumeLimit(admin, `login-ip:${ipKey}`, 20, 15 * 60);
    const { data, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !data.session || !data.user) {
      // Keep login responses indistinguishable for unknown numbers and incorrect passwords.
      return json({ error: action === 'login' ? 'Invalid phone number or password' : 'Could not start the account session' }, action === 'login' ? 401 : 502, cors);
    }
    return json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: data.session.expires_at,
      token_type: data.session.token_type,
      user: data.user,
    }, 200, cors);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Phone authentication failed';
    if (error instanceof RateLimitError) return json({ error: 'Too many attempts. Try again later.' }, 429, cors);
    if (error instanceof ConfigurationError) {
      console.error(`Phone auth ${action || 'request'} configuration failure:`, message);
      return json({ error: 'Phone authentication is temporarily unavailable' }, 503, cors);
    }
    const status = /E\.164|Password must|Invalid phone/.test(message) ? 400 : 500;
    console.error(`Phone auth ${action || 'request'} failed:`, message);
    return json({ error: status === 500 ? 'Phone authentication is temporarily unavailable' : message }, status, cors);
  }
});
