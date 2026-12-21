import {
  getAuthenticatedUser,
  getBazikAccessToken,
  getBazikConfig,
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
    const paymentMethod = String(body.paymentMethod || 'moncash').toLowerCase().trim();

    if (!shopId || !planId || paymentMethod !== 'moncash') {
      return res.status(400).json({
        error: 'Paramètres invalides (shopId, planId et paymentMethod=moncash requis).',
      });
    }

    // Vérifier que l'utilisateur est bien le propriétaire de la boutique
    const [{ data: shop, error: shopErr }, { data: membership, error: memberErr }] =
      await Promise.all([
        admin.from('shops').select('id, created_by').eq('id', shopId).maybeSingle(),
        admin
          .from('shop_members')
          .select('role')
          .eq('shop_id', shopId)
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

    if (shopErr) {
      return res.status(500).json({ error: `Erreur lecture boutique : ${shopErr.message}` });
    }
    if (memberErr) {
      return res.status(500).json({ error: `Erreur lecture membre : ${memberErr.message}` });
    }

    if (!shop) {
      return res.status(404).json({ error: 'Boutique introuvable.' });
    }

    const isOwner = shop.created_by === user.id || membership?.role === 'owner';
    if (!isOwner) {
      return res.status(403).json({
        error: 'Seul le propriétaire de la boutique peut effectuer un paiement d’abonnement.',
      });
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

    const bazik = getBazikConfig();
    if (!bazik.configured) {
      return res.status(503).json({
        error:
          'Passerelle Bazik en attente de configuration serveur (BAZIK_USER_ID et BAZIK_SECRET_KEY requis).',
      });
    }

    const txId = `tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const amountHtg = Number(plan.price_htg);

    const { error: insertErr } = await admin.from('payment_transactions').insert({
      id: txId,
      shop_id: shopId,
      user_id: user.id,
      plan_id: plan.id,
      payment_method: 'moncash',
      amount_htg: amountHtg,
      gateway: 'bazik',
      status: 'pending',
    });

    if (insertErr) {
      return res.status(500).json({ error: insertErr.message });
    }

    const accessToken = await getBazikAccessToken();

    // Appel API Bazik (MonCash uniquement) côté serveur
    const bazikRes = await fetch(`${bazik.apiUrl}/moncash/token`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        gdes: amountHtg,
        successUrl: `${bazik.baseUrl}/paiement/succes?tx=${encodeURIComponent(txId)}`,
        errorUrl: `${bazik.baseUrl}/paiement/annule?tx=${encodeURIComponent(txId)}`,
        description: `Zolo Boutik - ${plan.name}`,
        referenceId: txId,
        ...(user.email ? { customerEmail: user.email } : {}),
        webhookUrl: `${bazik.baseUrl}/api/paiement/callback`,
        metadata: {
          tx_id: txId,
          shop_id: shopId,
          plan_id: plan.id,
          user_id: user.id,
        },
      }),
    });

    const bazikData = (await bazikRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!bazikRes.ok) {
      await admin
        .from('payment_transactions')
        .update({ status: 'failed', raw_payload: bazikData })
        .eq('id', txId);
      const errObj = bazikData?.error as Record<string, unknown> | undefined;
      return res.status(502).json({
        error: String(
          errObj?.message || bazikData?.message || bazikData?.error || 'Échec d’initialisation Bazik.',
        ),
      });
    }

    const dataObj = (bazikData.data as Record<string, unknown> | undefined) || bazikData;
    const gatewayRef = String(
      dataObj.orderId ||
        dataObj.referenceId ||
        dataObj.reference ||
        dataObj.transactionId ||
        dataObj.id ||
        txId,
    );
    const paymentUrl = String(
      dataObj.redirectUrl ||
        dataObj.redirect_url ||
        dataObj.paymentUrl ||
        dataObj.checkoutUrl ||
        '',
    );

    await admin
      .from('payment_transactions')
      .update({
        gateway_reference: gatewayRef,
        raw_payload: bazikData,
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
