import { createClient } from '@supabase/supabase-js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALLOWED_BUCKETS = new Set(['couple-photos', 'couple-music', 'couple-videos']);
const MAX_ATTEMPTS = 3;
const MAX_BODY_BYTES = 16 * 1024;
const encoder = new TextEncoder();

class PurgeError extends Error {
  constructor(message: string, readonly status = 500) {
    super(message);
  }
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name)?.trim();
  if (!value) throw new PurgeError(`Missing server configuration: ${name}`, 503);
  return value;
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function clients(token: string) {
  const url = requiredEnv('SUPABASE_URL');
  const anonKey = requiredEnv('SUPABASE_ANON_KEY');
  const serviceRoleKey = requiredEnv('SUPABASE_SERVICE_ROLE_KEY');
  return {
    user: createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    admin: createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
}

function validateStorageMetadata(
  coupleId: string,
  senderId: string,
  messageId: string,
  metadata: unknown,
) {
  if (!metadata || typeof metadata !== 'object') return null;
  const value = metadata as Record<string, unknown>;
  const kind = typeof value.kind === 'string' ? value.kind : '';
  const bucket = typeof value.bucket === 'string' ? value.bucket : '';
  const objectPath = typeof value.path === 'string' ? value.path : '';
  if (!['image', 'music', 'sticker', 'video'].includes(kind)
    || !ALLOWED_BUCKETS.has(bucket)
    || !objectPath) {
    throw new PurgeError('A message contains unsupported Storage metadata', 409);
  }

  const expectedBucket = kind === 'music'
    ? 'couple-music'
    : kind === 'video'
      ? 'couple-videos'
      : 'couple-photos';
  if (bucket !== expectedBucket) {
    throw new PurgeError('Storage metadata bucket does not match its message type', 409);
  }

  const parts = objectPath.split('/');
  const filename = parts[2] || '';
  const extension = filename.split('.').pop()?.toLowerCase() || '';
  const filenameId = filename.slice(0, -(extension.length + 1));
  if (parts.length !== 3
    || parts[0] !== coupleId
    || parts[1] !== senderId
    || filenameId.toLowerCase() !== messageId.toLowerCase()
    || !UUID_PATTERN.test(messageId)
    || !/^[a-z0-9]{1,10}$/.test(extension)
    || parts.some((part) => !part || part === '.' || part === '..')) {
    throw new PurgeError('Storage metadata path does not belong to this message', 409);
  }

  return { kind, bucket, objectPath, messageId };
}

async function reportFailure(
  admin: ReturnType<typeof clients>['admin'],
  requestId: string,
  workerToken: string,
  phase: string,
  error: unknown,
) {
  const message = error instanceof Error ? error.message : 'Conversation purge failed';
  const { error: rpcError } = await admin.rpc('record_conversation_deletion_purge_progress', {
    p_request_id: requestId,
    p_worker_token: workerToken,
    p_phase: phase,
    p_success: false,
    p_error: message,
  });
  if (rpcError) console.error('Could not persist purge failure:', rpcError.message);
  return message;
}

async function recordProgress(
  admin: ReturnType<typeof clients>['admin'],
  requestId: string,
  workerToken: string,
  phase: string,
) {
  const { error } = await admin.rpc('record_conversation_deletion_purge_progress', {
    p_request_id: requestId,
    p_worker_token: workerToken,
    p_phase: phase,
    p_success: true,
  });
  if (error) throw new PurgeError(`Could not persist purge phase ${phase}: ${error.message}`, 502);
}

async function sleep(milliseconds: number) {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function isObjectPresent(storage: ReturnType<ReturnType<typeof clients>['admin']['storage']['from']>, objectPath: string) {
  const parts = objectPath.split('/');
  const fileName = parts.pop();
  if (!fileName) throw new PurgeError('Invalid Storage object path', 409);
  const folder = parts.join('/');
  const { data, error } = await storage.list(folder, { limit: 100, search: fileName });
  if (error) throw new PurgeError(`Could not verify Storage object: ${error.message}`, 502);
  return Array.isArray(data) && data.some((item) => item.name === fileName);
}

async function removeObjectWithRetry(
  storage: ReturnType<ReturnType<typeof clients>['admin']['storage']['from']>,
  objectPath: string,
) {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const present = await isObjectPresent(storage, objectPath);
      if (!present) return;
      const { error } = await storage.remove([objectPath]);
      if (error) {
        const status = Number((error as { statusCode?: number }).statusCode || 0);
        if (status === 404) return;
        throw error;
      }
      if (!await isObjectPresent(storage, objectPath)) return;
      throw new Error('Storage object remained after removal');
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) await sleep(250 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Storage removal failed');
}

Deno.serve(async (request: Request) => {
  const allowedOrigin = Deno.env.get('CONVERSATION_DELETION_ALLOWED_ORIGIN')?.trim().replace(/\/$/, '');
  const origin = request.headers.get('Origin')?.trim().replace(/\/$/, '');
  const schedulerMode = request.headers.get('x-conversation-deletion-scheduler') === '1';
  const cors = {
    'Access-Control-Allow-Origin': allowedOrigin || '',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };

  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors);
  if (!schedulerMode && (!allowedOrigin || !origin || origin !== allowedOrigin)) {
    return json({ error: 'Origin not allowed' }, 403, cors);
  }

  let requestId = '';
  let workerToken = '';
  let phase = 'inventory';
  try {
    const token = request.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) throw new PurgeError('Authentication required', 401);

    workerToken = crypto.randomUUID();
    const { user, admin } = clients(token);

    let claim: unknown;
    if (schedulerMode) {
      const serviceRoleKey = requiredEnv('SUPABASE_SERVICE_ROLE_KEY');
      if (token !== serviceRoleKey) {
        throw new PurgeError('Scheduler authentication failed', 401);
      }
      const { data, error } = await admin.rpc('claim_conversation_deletion_purge_recovery', {
        p_worker_token: workerToken,
      });
      if (error) throw new PurgeError(error.message || 'Could not claim recovery task', 409);
      claim = data;
      if (!claim) return json({ status: 'idle' }, 200, cors);
    } else {
      const contentLength = Number(request.headers.get('Content-Length') || 0);
      if (contentLength > MAX_BODY_BYTES) throw new PurgeError('Request too large', 413);
      const rawBody = await request.text();
      if (encoder.encode(rawBody).byteLength > MAX_BODY_BYTES) {
        throw new PurgeError('Request too large', 413);
      }
      const body = JSON.parse(rawBody);
      requestId = typeof body?.request_id === 'string' ? body.request_id : '';
      if (!UUID_PATTERN.test(requestId)) throw new PurgeError('Invalid request identifier', 400);

      const { data: userResult, error: userError } = await user.auth.getUser();
      if (userError || !userResult.user) throw new PurgeError('Invalid Supabase user session', 401);

      const { data, error } = await user.rpc('claim_conversation_deletion_purge', {
        p_request_id: requestId,
        p_worker_token: workerToken,
      });
      if (error || !data || typeof data !== 'object') {
        throw new PurgeError(error?.message || 'Could not claim purge task', 409);
      }
      claim = data;
    }

    if (!claim || typeof claim !== 'object') {
      throw new PurgeError('Could not claim purge task', 409);
    }
    const context = claim as Record<string, unknown>;
    requestId = String(context.request_id || '');
    const conversationId = String(context.conversation_id || '');
    const coupleId = String(context.couple_id || '');
    if (!UUID_PATTERN.test(requestId) || !UUID_PATTERN.test(conversationId) || !UUID_PATTERN.test(coupleId)) {
      throw new PurgeError('Invalid purge context', 409);
    }

    const { data: messages, error: messagesError } = await admin.from('messages')
      .select('id, sender_id, metadata')
      .eq('conversation_id', conversationId);
    if (messagesError) throw new PurgeError(`Could not inventory conversation files: ${messagesError.message}`, 502);

    const inventory = new Map<string, {
      bucket: string;
      objectPath: string;
      messageId: string;
      kind: string;
    }>();
    for (const message of messages || []) {
      const messageId = String(message.id || '');
      const senderId = String(message.sender_id || '');
      if (!UUID_PATTERN.test(messageId) || !UUID_PATTERN.test(senderId)) {
        throw new PurgeError('A message has an invalid identifier', 409);
      }
      const metadata = message.metadata;
      if (!metadata || typeof metadata !== 'object') continue;
      const value = metadata as Record<string, unknown>;
      if (!value.bucket && !value.path) continue;
      const item = validateStorageMetadata(coupleId, senderId, messageId, metadata);
      if (!item) continue;
      const key = `${item.bucket}\u0000${item.objectPath}`;
      inventory.set(key, item);
    }

    const rows = Array.from(inventory.values()).map((item) => ({
      request_id: requestId,
      bucket: item.bucket,
      object_path: item.objectPath,
      message_id: item.messageId,
      kind: item.kind,
      status: 'pending',
      attempt_count: 0,
      last_error: null,
    }));
    if (rows.length) {
      const { error } = await admin.from('conversation_deletion_storage_items')
        .upsert(rows, {
          onConflict: 'request_id,bucket,object_path',
          ignoreDuplicates: true,
        });
      if (error) throw new PurgeError(`Could not persist Storage inventory: ${error.message}`, 502);
    }
    await recordProgress(admin, requestId, workerToken, 'inventory');

    phase = 'storage';
    const { data: items, error: itemsError } = await admin.from('conversation_deletion_storage_items')
      .select('bucket, object_path, message_id, status, attempt_count')
      .eq('request_id', requestId)
      .in('status', ['pending', 'removing', 'failed']);
    if (itemsError) throw new PurgeError(`Could not load Storage inventory: ${itemsError.message}`, 502);

    for (const item of items || []) {
      const bucket = String(item.bucket);
      const objectPath = String(item.object_path);
      const messageId = String(item.message_id);
      if (!ALLOWED_BUCKETS.has(bucket) || !UUID_PATTERN.test(messageId)) {
        throw new PurgeError('Invalid persisted Storage inventory', 409);
      }

      const { data: externalReferences, error: referenceError } = await admin.from('messages')
        .select('id')
        .eq('metadata->>bucket', bucket)
        .eq('metadata->>path', objectPath)
        .neq('conversation_id', conversationId)
        .is('deleted_at', null)
        .limit(1);
      if (referenceError) throw new PurgeError(`Could not verify shared Storage references: ${referenceError.message}`, 502);
      if ((externalReferences || []).length) {
        const { error } = await admin.from('conversation_deletion_storage_items')
          .update({ status: 'shared', last_error: null, updated_at: new Date().toISOString() })
          .eq('request_id', requestId)
          .eq('bucket', bucket)
          .eq('object_path', objectPath);
        if (error) throw new PurgeError(`Could not record shared Storage item: ${error.message}`, 502);
        continue;
      }

      const nextAttempt = Number(item.attempt_count || 0) + 1;
      const { error: removingError } = await admin.from('conversation_deletion_storage_items')
        .update({
          status: 'removing',
          attempt_count: nextAttempt,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq('request_id', requestId)
        .eq('bucket', bucket)
        .eq('object_path', objectPath);
      if (removingError) throw new PurgeError(`Could not claim Storage item: ${removingError.message}`, 502);

      try {
        await removeObjectWithRetry(admin.storage.from(bucket), objectPath);
        const { error } = await admin.from('conversation_deletion_storage_items')
          .update({ status: 'removed', last_error: null, updated_at: new Date().toISOString() })
          .eq('request_id', requestId)
          .eq('bucket', bucket)
          .eq('object_path', objectPath);
        if (error) throw error;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Storage removal failed';
        const { error: itemError } = await admin.from('conversation_deletion_storage_items')
          .update({
            status: nextAttempt >= MAX_ATTEMPTS ? 'failed' : 'pending',
            last_error: message,
            updated_at: new Date().toISOString(),
          })
          .eq('request_id', requestId)
          .eq('bucket', bucket)
          .eq('object_path', objectPath);
        if (itemError) console.error('Could not persist Storage item failure:', itemError.message);
        throw error;
      }
    }

    const { data: incompleteItems, error: incompleteError } = await admin.from('conversation_deletion_storage_items')
      .select('bucket, object_path')
      .eq('request_id', requestId)
      .not('status', 'in', '(removed,shared)');
    if (incompleteError) throw new PurgeError(`Could not verify Storage inventory: ${incompleteError.message}`, 502);
    if ((incompleteItems || []).length) {
      throw new PurgeError('Storage inventory remains incomplete', 409);
    }
    await recordProgress(admin, requestId, workerToken, 'storage');

    phase = 'verification';
    await recordProgress(admin, requestId, workerToken, 'verification');

    const { data: completed, error: completeError } = await admin.rpc('complete_conversation_deletion_purge', {
      p_request_id: requestId,
      p_worker_token: workerToken,
    });
    if (completeError || completed !== true) {
      throw new PurgeError(completeError?.message || 'Conversation purge could not be completed', 409);
    }

    return json({ status: 'completed', request_id: requestId }, 200, cors);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Conversation purge failed';
    const status = error instanceof PurgeError ? error.status : 500;
    if (requestId && workerToken) {
      try {
        await reportFailure(
          createClient(requiredEnv('SUPABASE_URL'), requiredEnv('SUPABASE_SERVICE_ROLE_KEY'), {
            auth: { persistSession: false, autoRefreshToken: false },
          }),
          requestId,
          workerToken,
          phase,
          error,
        );
      } catch (reportError) {
        console.error('Could not report purge failure:', reportError instanceof Error ? reportError.message : reportError);
      }
    }
    console.error('Conversation purge failed:', message);
    return json({ error: message }, status, cors);
  }
});
