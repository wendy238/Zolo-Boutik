import {
  getBazikConfig,
  getSupabaseAdmin,
  queryBazikTransactionStatus,
  verifyWebhookSignature,
  type ApiRequest,
  type ApiResponse,
} from './_shared.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  try {
    const rawBody =
      typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const payload = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as Record<
      string,
      unknown
    >;

    const bazik = getBazikConfig();
    const signature = String(
      req.headers['x-bazik-signature'] || req.headers['x-webhook-signature'] || '',
    );

    if (bazik.webhookSecret && !verifyWebhookSignature(rawBody, signature, bazik.webhookSecret)) {
      return res.status(401).json({ error: 'Signature webhook Bazik invalide.' });
    }

    const dataObj = (payload.data as Record<string, unknown> | undefined) || payload;
    const metadata = (dataObj.metadata as Record<string, unknown> | undefined) || {};

    const txId = String(
      metadata.tx_id || dataObj.referenceId || dataObj.reference || '',
    ).trim();
    const gatewayRef = String(
      dataObj.orderId || dataObj.transactionId || dataObj.gatewayReference || dataObj.id || '',
    ).trim();

    if (!txId && !gatewayRef) {
      return res.status(400).json({ error: 'Référence de transaction manquante.' });
    }

    const admin = getSupabaseAdmin();
    const query = admin.from('payment_transactions').select('*');
    const { data: tx } = txId
      ? await query.eq('id', txId).maybeSingle()
      : await query.eq('gateway_reference', gatewayRef).maybeSingle();

    if (!tx) {
      return res.status(404).json({ error: 'Transaction introuvable.' });
    }

    // Idempotence : si déjà validée, on acquitte simplement sans double activation
    if (tx.status === 'completed') {
      return res.status(200).json({ ok: true, alreadyProcessed: true });
    }

    // Toujours vérifier la validité auprès de la passerelle Bazik côté serveur
    const refToVerify = gatewayRef || tx.gateway_reference || tx.id;
    const verified = await queryBazikTransactionStatus(refToVerify);

    if (verified.status === 'completed') {
      // Vérifier que le montant payé (s'il est retourné par Bazik) correspond au montant attendu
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
      return res.status(200).json({ ok: true, status: 'completed' });
    }

    if (verified.status === 'failed' || verified.status === 'cancelled') {
      await admin
        .from('payment_transactions')
        .update({
          status: verified.status,
          gateway_reference: refToVerify,
          raw_payload: verified.raw,
        })
        .eq('id', tx.id);
    }

    return res.status(200).json({ ok: true, status: verified.status });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur traitement webhook.',
    });
  }
}
