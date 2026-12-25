import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Crown,
  HelpCircle,
  KeyRound,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { getFreshAccessToken } from '../lib/supabase';
import type {
  CurrencyCode,
  PaymentMethod,
  ShopInfo,
  SubscriptionPlan,
  SubscriptionStatus,
  SyncStatus,
} from '../types';
import { formatMoney } from '../utils/format';

function formatShortDateFr(iso?: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

interface SubscriptionInfoSummary {
  effectiveStatus: SubscriptionStatus;
  isReadOnly: boolean;
  daysRemaining: number;
  startsAt: string | null;
  expiresAt: string | null;
  planName: string;
}

interface SubscriptionPageProps {
  activeShop: ShopInfo | null;
  isOwner?: boolean;
  isSaasAdmin: boolean;
  currency: CurrencyCode;
  plans: SubscriptionPlan[];
  subscriptionInfo: SubscriptionInfoSummary;
  onBack: () => void;
  onRefreshSubscription: () => Promise<void>;
  onOpenSaasAdmin?: () => void;
}

export const SubscriptionPage: React.FC<SubscriptionPageProps> = ({
  activeShop,
  isOwner = false,
  isSaasAdmin,
  currency,
  plans,
  subscriptionInfo,
  onBack,
  onRefreshSubscription,
  onOpenSaasAdmin,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string>(plans[0]?.id || 'monthly');
  const paymentMethod: PaymentMethod = 'moncash';
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [payInfo, setPayInfo] = useState<string | null>(null);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  const statusLabel =
    subscriptionInfo.effectiveStatus === 'active'
      ? 'Actif'
      : subscriptionInfo.effectiveStatus === 'trial'
        ? 'Essai gratuit'
        : subscriptionInfo.effectiveStatus === 'suspended'
          ? 'Suspendu'
          : 'Expiré';

  const statusClass =
    subscriptionInfo.effectiveStatus === 'active'
      ? 'active'
      : subscriptionInfo.effectiveStatus === 'trial'
        ? 'trial'
        : 'suspended';

  const handleStartPayment = async () => {
    if (!activeShop || !selectedPlan) return;
    setPayError(null);
    setPayInfo(null);
    setPaying(true);

    try {
      const accessToken = await getFreshAccessToken();
      if (!accessToken) {
        setPayError('Session expirée. Reconnecte-toi pour effectuer un paiement.');
        return;
      }

      const res = await fetch('/api/paiement/initier', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          shopId: activeShop.id,
          planId: selectedPlan.id,
          paymentMethod,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        paymentUrl?: string;
        transactionId?: string;
      };

      if (!res.ok) {
        setPayError(data.error || 'Impossible d’initialiser le paiement Bazik.');
        return;
      }

      if (data.paymentUrl) {
        window.location.href = data.paymentUrl;
      } else {
        setPayInfo(
          `Transaction créée (${data.transactionId}). Finalise le paiement puis actualise.`,
        );
        await onRefreshSubscription();
      }
    } catch {
      setPayError('Erreur réseau lors de la connexion à la passerelle de paiement.');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Retour
        </button>
        <span className={`status-pill ${statusClass}`}>{statusLabel}</span>
      </div>

      {/* Section Mon abonnement */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <CreditCard size={18} className="text-primary" />
            <span>Mon abonnement</span>
          </h2>
          <span className="tiny muted">{activeShop?.name || 'Ma Boutique'}</span>
        </div>

        <div className="grid-2">
          <div className="sub-card">
            <span className="tiny muted">Formule actuelle</span>
            <div>
              <strong className="small">{subscriptionInfo.planName}</strong>
            </div>
          </div>
          <div className="sub-card">
            <span className="tiny muted">Jours restants</span>
            <div>
              <strong
                className={`small ${
                  subscriptionInfo.daysRemaining <= 3 ? 'text-danger' : 'text-primary'
                }`}
              >
                {subscriptionInfo.daysRemaining} jour{subscriptionInfo.daysRemaining > 1 ? 's' : ''}
              </strong>
            </div>
          </div>
          <div className="sub-card">
            <span className="tiny muted">Date de début</span>
            <div>
              <strong className="small">{formatShortDateFr(subscriptionInfo.startsAt)}</strong>
            </div>
          </div>
          <div className="sub-card">
            <span className="tiny muted">Date d'expiration</span>
            <div>
              <strong className="small">{formatShortDateFr(subscriptionInfo.expiresAt)}</strong>
            </div>
          </div>
        </div>

        {subscriptionInfo.isReadOnly && (
          <div className="alert-box danger">
            Ton accès est actuellement en <strong>mode lecture seule</strong>. Aucune donnée n’est
            supprimée : choisis une formule ci-dessous pour retrouver immédiatement l’accès complet.
          </div>
        )}

        {isSaasAdmin && onOpenSaasAdmin && (
          <button
            type="button"
            className="btn btn-saas-gold btn-sm btn-full"
            onClick={onOpenSaasAdmin}
          >
            <Crown size={15} /> Gérer les abonnements (Console SaaS)
          </button>
        )}
      </div>

      {/* Choix de la formule & paiement Bazik (MonCash uniquement) */}
      <div className="card stack-sm">
        <h2
          className="section-title row-gap-xs"
          style={{ justifyContent: 'center', textAlign: 'center' }}
        >
          <Sparkles size={17} className="text-primary" />
          <span>
            {subscriptionInfo.effectiveStatus === 'active'
              ? 'Renouveler ou prolonger'
              : 'Choisir un abonnement'}
          </span>
        </h2>

        <p className="muted tiny" style={{ margin: 0, textAlign: 'center' }}>
          Toutes les formules donnent accès à 100 % des fonctionnalités. Si tu renouvelles avant
          expiration, les nouveaux jours s’ajoutent à ta date d’expiration actuelle.
        </p>

        <div className="stack-xs">
          {plans.map((p) => {
            const isSelected = selectedPlan?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                className={`shop-list-item ${isSelected ? 'active' : ''}`}
                onClick={() => setSelectedPlanId(p.id)}
              >
                <div>
                  <strong className="small">{p.name}</strong>
                  <div className="tiny muted">Durée : {p.duration_days} jours • Accès complet</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong className="text-primary">{formatMoney(p.price_htg, 'HTG')}</strong>
                  {currency === '$HT' && (
                    <div className="tiny muted">{formatMoney(p.price_htg, '$HT')}</div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {!isOwner && (
          <div className="alert-box warn">
            Seul le propriétaire de la boutique peut payer ou renouveler l’abonnement.
          </div>
        )}

        {payError && <div className="alert-box danger">{payError}</div>}
        {payInfo && <div className="alert-box ok">{payInfo}</div>}

        {selectedPlan && isOwner && (
          <button
            type="button"
            className="btn btn-primary btn-full btn-lg"
            disabled={paying || !activeShop}
            onClick={handleStartPayment}
          >
            <CheckCircle2 size={17} />
            {paying
              ? 'Initialisation…'
              : `Payer ${formatMoney(selectedPlan.price_htg, 'HTG')} via MonCash`}
          </button>
        )}
      </div>
    </div>
  );
};

interface SupportPageProps {
  activeShop: ShopInfo | null;
  userEmail: string;
  isOwner?: boolean;
  syncStatus: SyncStatus;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export const SupportPage: React.FC<SupportPageProps> = ({
  activeShop,
  userEmail,
  isOwner = false,
  syncStatus,
  onBack,
  onNotify,
}) => {
  const handleWhatsAppSupport = () => {
    const shopLabel =
      isOwner && activeShop?.inviteCode
        ? `${activeShop.name} (${activeShop.inviteCode})`
        : activeShop?.name || 'Local';
    const text = `Bonjour support Zolo Boutik,\nBoutique : ${shopLabel}\nCompte : ${userEmail}\nBesoin d'aide : `;
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Retour
        </button>
      </div>

      <div className="card stack-sm">
        <h2 className="section-title row-gap-xs">
          <HelpCircle size={18} className="text-primary" />
          <span>Assistance & Aide rapide</span>
        </h2>
        <p className="muted small" style={{ margin: 0 }}>
          Retrouve ici les réponses aux questions fréquentes et les informations utiles pour
          contacter l'assistance Zolo Boutik.
        </p>

        <button
          type="button"
          className="btn btn-whatsapp btn-full"
          onClick={handleWhatsAppSupport}
        >
          <MessageCircle size={16} /> Contacter le support via WhatsApp
        </button>
      </div>

      <div className="card stack-sm">
        <h2 className="section-title">Questions fréquentes</h2>
        <div className="sub-card stack-xs">
          <strong className="small">Comment fonctionnent les 2 devises (HTG & $HT) ?</strong>
          <p className="muted tiny" style={{ margin: 0 }}>
            Le taux est fixe : <strong>1 Dollar HT ($HT) = 5 Gourdes (HTG)</strong>. Tu peux
            basculer l'affichage en haut à droite ou saisir un prix directement dans l'une ou
            l'autre devise.
          </p>
        </div>

        {isOwner && (
          <div className="sub-card stack-xs">
            <strong className="small">Comment connecter une vendeuse sur son téléphone ?</strong>
            <p className="muted tiny" style={{ margin: 0 }}>
              Va dans <strong>Paramètres → Gestion des employés</strong>, partage le code boutique (
              <code>{activeShop?.inviteCode || 'ZOLO-XXXX'}</code>) et demande-lui de choisir{' '}
              <em>Rejoindre (code)</em>.
            </p>
          </div>
        )}

        <div className="sub-card stack-xs">
          <strong className="small">Que se passe-t-il si internet coupe ?</strong>
          <p className="muted tiny" style={{ margin: 0 }}>
            Toutes tes ventes restent enregistrées sur le téléphone et se synchronisent
            automatiquement dès le retour de la connexion.
          </p>
        </div>
      </div>

      <div className="card stack-xs">
        <div className="row-between small">
          <span className="muted">État de synchronisation</span>
          <strong>{syncStatus}</strong>
        </div>
        <div className="row-between small">
          <span className="muted">Boutique</span>
          <strong>{activeShop?.name || 'Local'}</strong>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={async () => {
            const codePart =
              isOwner && activeShop?.inviteCode ? ` | ${activeShop.inviteCode}` : '';
            const diag = `Zolo Boutik | ${activeShop?.name || 'Local'}${codePart} | ${userEmail} | sync=${syncStatus}`;
            try {
              await navigator.clipboard.writeText(diag);
              onNotify('Infos diagnostic copiées !');
            } catch {
              onNotify('Diagnostic prêt.');
            }
          }}
        >
          <KeyRound size={14} /> Copier les infos de diagnostic
        </button>
      </div>
    </div>
  );
};
