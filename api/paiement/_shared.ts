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

  // Vérifier si une clé publique ("sb_publishable_..." ou JWT "anon") a été renseignée par erreur à la place de "service_role"
  if (serviceKey.startsWith('sb_publishable_')) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY invalide sur le serveur : une clé publique "sb_publishable_..." a été détectée au lieu de la clé secrète "service_role" / "sb_secret_...".',
    );
  }

  const parts = serviceKey.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
        role?: string;
      };
      if (payload.role && payload.role !== 'service_role') {
        throw new Error(
          `SUPABASE_SERVICE_ROLE_KEY invalide sur le serveur : rôle "${payload.role}" détecté au lieu de "service_role".`,
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('SUPABASE_SERVICE_ROLE_KEY invalide')) {
        throw err;
      }
    }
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

export function getBazikConfig() {
  const apiUrl = (process.env.BAZIK_API_URL || 'https://api.bazik.io').trim().replace(/\/+$/, '');
  const userId = (process.env.BAZIK_USER_ID || '').trim();
  const secretKey = (process.env.BAZIK_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.BAZIK_WEBHOOK_SECRET || '').trim();
  const baseUrl = (process.env.APP_BASE_URL || 'https://zoloboutik.vercel.app')
    .trim()
    .replace(/\/+$/, '');
  return {
    configured: Boolean(apiUrl && userId && secretKey),
    apiUrl,
    userId,
    secretKey,
    webhookSecret,
    baseUrl,
  };
}

let cachedBazikToken: string | null = null;
let cachedBazikTokenExpiresAt = 0;

export async function getBazikAccessToken(): Promise<string> {
  const cfg = getBazikConfig();
  if (!cfg.configured) {
    throw new Error(
      'Passerelle Bazik non configurée côté serveur (BAZIK_USER_ID et BAZIK_SECRET_KEY requis).',
    );
  }

  // Réutiliser le token s'il reste au moins 5 minutes de validité
  if (cachedBazikToken && Date.now() < cachedBazikTokenExpiresAt - 5 * 60 * 1000) {
    return cachedBazikToken;
  }

  const res = await fetch(`${cfg.apiUrl}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userID: cfg.userId,
      secretKey: cfg.secretKey,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    expires_at?: number;
    message?: string;
    error?: { message?: string } | string;
  };

  if (!res.ok || !data?.token) {
    const errMsg =
      typeof data?.error === 'string'
        ? data.error
        : data?.error?.message || data?.message || `Authentification Bazik échouée (${res.status}).`;
    throw new Error(errMsg);
  }

  cachedBazikToken = data.token;
  cachedBazikTokenExpiresAt = Number(data.expires_at || Date.now() + 55 * 60 * 1000);
  return data.token;
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string,
  secret: string,
): boolean {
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

export async function queryBazikTransactionStatus(
  orderId: string,
): Promise<{ status: 'completed' | 'pending' | 'failed' | 'cancelled'; raw: unknown }> {
  const cfg = getBazikConfig();
  const token = await getBazikAccessToken();

  const res = await fetch(`${cfg.apiUrl}/order/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errObj = payload?.error as Record<string, unknown> | undefined;
    throw new Error(
      String(errObj?.message || payload?.message || payload?.error || `Erreur passerelle Bazik (${res.status})`),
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
