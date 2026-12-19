import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (data: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) {
    throw new Error('Variables serveur SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquantes.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function getAuthenticatedUser(req: ApiRequest, admin: SupabaseClient) {
  const authHeader = String(req.headers.authorization || req.headers.Authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

export function getI5Config() {
  const apiUrl = (process.env.I5_API_URL || '').trim().replace(/\/+$/, '');
  const appId = (process.env.I5_APP_ID || '').trim();
  const apiKey = (process.env.I5_API_KEY || '').trim();
  const webhookSecret = (process.env.I5_WEBHOOK_SECRET || '').trim();
  const baseUrl = (process.env.APP_BASE_URL || 'https://zoloboutik.vercel.app')
    .trim()
    .replace(/\/+$/, '');
  return {
    configured: Boolean(apiUrl && apiKey),
    apiUrl,
    appId,
    apiKey,
    webhookSecret,
    baseUrl,
  };
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string, secret: string): boolean {
  if (!secret || !signatureHeader) return false;
  const cleanSig = signatureHeader.replace(/^sha256=/i, '').trim();
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  try {
    const a = Buffer.from(cleanSig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function queryI5TransactionStatus(
  gatewayReference: string,
): Promise<{ status: 'completed' | 'pending' | 'failed' | 'cancelled'; raw: unknown }> {
  const cfg = getI5Config();
  if (!cfg.configured) {
    throw new Error('Passerelle i5 non configurée côté serveur (I5_API_URL / I5_API_KEY).');
  }

  const res = await fetch(
    `${cfg.apiUrl}/v1/payments/${encodeURIComponent(gatewayReference)}`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        ...(cfg.appId ? { 'X-App-Id': cfg.appId } : {}),
        'Content-Type': 'application/json',
      },
    },
  );

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      String(payload?.message || payload?.error || `Erreur passerelle i5 (${res.status})`),
    );
  }

  const rawStatus = String(
    payload?.status ||
      (payload?.data as Record<string, unknown> | undefined)?.status ||
      '',
  ).toLowerCase();

  if (['completed', 'success', 'succeeded', 'paid', 'successful'].includes(rawStatus)) {
    return { status: 'completed', raw: payload };
  }
  if (['cancelled', 'canceled'].includes(rawStatus)) {
    return { status: 'cancelled', raw: payload };
  }
  if (['failed', 'error', 'declined', 'expired'].includes(rawStatus)) {
    return { status: 'failed', raw: payload };
  }
  return { status: 'pending', raw: payload };
}
