import {
  getAuthenticatedUser,
  getSupabaseAdmin,
  queryBazikTransactionStatus,
  type ApiRequest,
  type ApiResponse,
} from './_shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  try {
    const admin = getSupabaseAdmin();
    const user = await getAuthenticatedUser(req, admin);
    if (!user) {
      return res.status(401).json({ error: 'Authentification requise.' });
    }

    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
      transactionId?: string;
    };
    const txId = String(body.transactionId || '').trim();
    if (!txId) {
      return res.status(400).json({ error: 'transactionId requis.' });
    }

    const { data: tx } = await admin
      .from('payment_transactions')
      .select('*')
      .eq('id', txId)
      .maybeSingle();

    if (!tx) {
      return res.status(404).json({ error: 'Transaction introuvable.' });
    }

    // Vérifier que l'utilisateur appartient à la boutique (membre ou créateur)
    const [{ data: shop }, { data: membership }] = await Promise.all([
      admin.from('shops').select('id, created_by').eq('id', tx.shop_id).maybeSingle(),
      admin
        .from('shop_members')
        .select('role')
        .eq('shop_id', tx.shop_id)
        .eq('user_id', user.id)
        .maybeSingle(),
    ]);

    if (!membership && shop?.created_by !== user.id) {
      return res.status(403).json({ error: 'Accès refusé.' });
    }

    if (tx.status === 'completed') {
      return res.status(200).json({ status: 'completed', alreadyActivated: true });
    }

    const refToVerify = tx.gateway_reference || tx.id;
    const verified = await queryBazikTransactionStatus(refToVerify);

    if (verified.status === 'completed') {
      const rawObj = (verified.raw as Record<string, unknown>) || {};
      const rawData = (rawObj.data as Record<string, unknown> | undefined) || rawObj;
      const paidAmount = Number(rawData.amount ?? rawData.gdes ?? tx.amount_htg);
      if (!Number.isNaN(paidAmount) && paidAmount + 0.01 < Number(tx.amount_htg)) {
        return res.status(400).json({ error: 'Montant payé inférieur au tarif de la formule.' });
      }

      const { error: actErr } = await admin.rpc('activate_shop_subscription_from_payment', {
        p_tx_id: tx.id,
        p_gateway_reference: refToVerify,
        p_raw_payload: verified.raw,
      });
      if (actErr) {
        return res.status(500).json({ error: actErr.message });
      }
      return res.status(200).json({ status: 'completed' });
    }

    if (verified.status === 'failed' || verified.status === 'cancelled') {
      await admin
        .from('payment_transactions')
        .update({ status: verified.status, raw_payload: verified.raw })
        .eq('id', tx.id);
    }

    return res.status(200).json({ status: verified.status });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur vérification paiement.',
    });
  }
}
