import {
  getAuthenticatedUser,
  getI5Config,
  getSupabaseAdmin,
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
      shopId?: string;
      planId?: string;
      paymentMethod?: string;
    };

    const shopId = String(body.shopId || '').trim();
    const planId = String(body.planId || '').trim();
    const paymentMethod = String(body.paymentMethod || '').toLowerCase().trim();

    if (!shopId || !planId || !['moncash', 'natcash'].includes(paymentMethod)) {
      return res.status(400).json({
        error: 'Paramètres invalides (shopId, planId, paymentMethod requis).',
      });
    }

    // Vérifier que l'utilisateur appartient bien à la boutique
    const { data: membership } = await admin
      .from('shop_members')
      .select('role')
      .eq('shop_id', shopId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (!membership) {
      return res.status(403).json({ error: 'Accès non autorisé à cette boutique.' });
    }

    // Lire le tarif officiel côté serveur (ne jamais faire confiance au montant client)
    const { data: plan, error: planErr } = await admin
      .from('subscription_plans')
      .select('*')
      .eq('id', planId)
      .eq('is_active', true)
      .maybeSingle();

    if (planErr || !plan) {
      return res.status(404).json({ error: 'Formule d’abonnement introuvable.' });
    }

    const i5 = getI5Config();
    if (!i5.configured) {
      return res.status(503).json({
        error:
          'Passerelle i5 en attente de configuration serveur (variables I5_API_URL et I5_API_KEY requises sur Vercel).',
      });
    }

    const txId = `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const amountHtg = Number(plan.price_htg);

    const { error: insertErr } = await admin.from('payment_transactions').insert({
      id: txId,
      shop_id: shopId,
      user_id: user.id,
      plan_id: plan.id,
      payment_method: paymentMethod,
      amount_htg: amountHtg,
      gateway: 'i5',
      status: 'pending',
    });

    if (insertErr) {
      return res.status(500).json({ error: insertErr.message });
    }

    // Appel API i5 côté serveur
    const i5Res = await fetch(`${i5.apiUrl}/v1/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${i5.apiKey}`,
        ...(i5.appId ? { 'X-App-Id': i5.appId } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountHtg,
        currency: 'HTG',
        method: paymentMethod,
        reference: txId,
        description: `Zolo Boutik - ${plan.name}`,
        callbackUrl: `${i5.baseUrl}/api/paiement/callback`,
        returnUrl: `${i5.baseUrl}/paiement/succes?tx=${encodeURIComponent(txId)}`,
        cancelUrl: `${i5.baseUrl}/paiement/annule?tx=${encodeURIComponent(txId)}`,
        metadata: {
          tx_id: txId,
          shop_id: shopId,
          plan_id: plan.id,
          user_id: user.id,
        },
      }),
    });

    const i5Data = (await i5Res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!i5Res.ok) {
      await admin
        .from('payment_transactions')
        .update({ status: 'failed', raw_payload: i5Data })
        .eq('id', txId);
      return res.status(502).json({
        error: String(i5Data?.message || i5Data?.error || 'Échec d’initialisation i5.'),
      });
    }

    const dataObj = (i5Data.data as Record<string, unknown> | undefined) || i5Data;
    const gatewayRef = String(
      dataObj.reference || dataObj.transactionId || dataObj.id || txId,
    );
    const paymentUrl = String(
      dataObj.paymentUrl || dataObj.checkoutUrl || dataObj.redirectUrl || '',
    );

    await admin
      .from('payment_transactions')
      .update({
        gateway_reference: gatewayRef,
        raw_payload: i5Data,
      })
      .eq('id', txId);

    return res.status(200).json({
      transactionId: txId,
      gatewayReference: gatewayRef,
      paymentUrl,
      amountHtg,
    });
  } catch (err) {
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Erreur serveur lors de l’initialisation.',
    });
  }
}
