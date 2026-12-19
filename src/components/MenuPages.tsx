import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  CreditCard,
  Crown,
  HelpCircle,
  KeyRound,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import type { AuthUserSummary } from '../hooks/useCloudAuth';
import type { ShopInfo, ShopMemberRole, ShopSettings, SyncStatus } from '../types';

interface SubscriptionPageProps {
  activeShop: ShopInfo | null;
  isSaasAdmin: boolean;
  onBack: () => void;
  onOpenSaasAdmin?: () => void;
  onNotify: (msg: string) => void;
}

export const SubscriptionPage: React.FC<SubscriptionPageProps> = ({
  activeShop,
  isSaasAdmin,
  onBack,
  onOpenSaasAdmin,
  onNotify,
}) => {
  const currentPlan = activeShop?.plan || 'free';
  const currentStatus = activeShop?.status || 'active';

  const plans = [
    {
      id: 'free',
      name: 'Gratuit (Free)',
      price: '0 HTG / mois',
      features: [
        '1 boutique connectée',
        'Ventes en 1 clic & hors-ligne',
        'Double devise HTG & $HT (1 $HT = 5 HTG)',
        'Contrôle de caisse & bilan WhatsApp',
      ],
    },
    {
      id: 'pro',
      name: 'Pro',
      price: '1 500 HTG / mois',
      features: [
        'Multi-téléphones & équipe illimitée',
        'Tableau de bord détaillé & Export CSV',
        'Historique cloud illimité',
        'Support prioritaire WhatsApp',
      ],
    },
    {
      id: 'business',
      name: 'Business',
      price: '3 500 HTG / mois',
      features: [
        'Multi-boutiques illimitées',
        'Gestion avancée des autorisations',
        'Sauvegardes & rapports personnalisés',
        'Accompagnement dédié',
      ],
    },
  ] as const;

  return (
    <div className="stack-md">
      <div className="row-between">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Retour
        </button>
        <span className={`status-pill ${currentStatus === 'suspended' ? 'suspended' : 'active'}`}>
          {currentStatus === 'suspended' ? 'Suspendue' : 'Active'}
        </span>
      </div>

      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <CreditCard size={18} className="text-primary" />
            <span>Abonnement de la boutique</span>
          </h2>
          <span className={`plan-badge ${currentPlan}`}>{currentPlan}</span>
        </div>

        <p className="muted small" style={{ margin: 0 }}>
          Boutique active : <strong>{activeShop?.name || 'Ma Boutique'}</strong> (
          {activeShop?.inviteCode || 'Local'})
        </p>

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

      <div className="stack-sm">
        {plans.map((p) => {
          const isCurrent = currentPlan === p.id;
          return (
            <div
              key={p.id}
              className={`card stack-xs ${isCurrent ? 'plan-card-active' : ''}`}
            >
              <div className="row-between">
                <div className="row-gap-xs">
                  <Sparkles size={16} className="text-primary" />
                  <strong>{p.name}</strong>
                </div>
                <strong className="text-primary small">{p.price}</strong>
              </div>
              <ul className="guide-list" style={{ marginTop: 4 }}>
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              {isCurrent ? (
                <div className="alert-box ok row-gap-xs" style={{ marginTop: 4 }}>
                  <CheckCircle2 size={15} />
                  <span>Forfait actuel</span>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ marginTop: 4 }}
                  onClick={() =>
                    onNotify(
                      `Pour passer au forfait ${p.name}, contacte le support Zolo Boutik via Assistance.`,
                    )
                  }
                >
                  Demander ce forfait
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface AccountPageProps {
  user: AuthUserSummary | null;
  shops: ShopInfo[];
  activeShop: ShopInfo | null;
  currentUserRole: ShopMemberRole;
  settings: ShopSettings;
  syncStatus: SyncStatus;
  onBack: () => void;
  onSelectShop: (shopId: string) => void;
  onUpdateSellerName: (name: string) => void;
  onGoToSecurity: () => void;
  onSignOut: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const AccountPage: React.FC<AccountPageProps> = ({
  user,
  shops,
  activeShop,
  currentUserRole,
  settings,
  syncStatus,
  onBack,
  onSelectShop,
  onUpdateSellerName,
  onGoToSecurity,
  onSignOut,
  onNotify,
}) => {
  const [nameInput, setNameInput] = useState(settings.sellerName);

  return (
    <div className="stack-md">
      <div className="row-between">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
          <ArrowLeft size={16} /> Retour
        </button>
        {syncStatus === 'synced' && (
          <span className="sync-pill ok">
            <Cloud size={12} /> Synchronisé
          </span>
        )}
      </div>

      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <UserIcon size={18} className="text-primary" />
            <span>Gestion du compte</span>
          </h2>
          <span
            className={`role-badge ${
              currentUserRole === 'owner'
                ? 'owner'
                : currentUserRole === 'admin'
                  ? 'admin'
                  : 'member'
            }`}
          >
            {currentUserRole === 'owner'
              ? 'Propriétaire'
              : currentUserRole === 'admin'
                ? 'Admin'
                : 'Vendeuse'}
          </span>
        </div>

        <div className="sub-card stack-xs">
          <span className="tiny muted">Adresse email du compte</span>
          <strong className="small">{user?.email || 'Non connecté'}</strong>
        </div>

        <form
          className="stack-xs"
          onSubmit={(e) => {
            e.preventDefault();
            onUpdateSellerName(nameInput.trim());
            onNotify('Prénom mis à jour.');
          }}
        >
          <label className="field-label" htmlFor="account-seller-name">
            Ton prénom (affiché sur tes ventes)
          </label>
          <div className="row-gap-xs">
            <input
              id="account-seller-name"
              type="text"
              className="input input-sm flex-1"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Ex: Nadège"
            />
            <button type="submit" className="btn btn-primary btn-sm">
              Enregistrer
            </button>
          </div>
        </form>

        <button
          type="button"
          className="btn btn-outline btn-sm btn-full"
          onClick={onGoToSecurity}
        >
          <ShieldCheck size={15} /> Sécurité & mot de passe (Paramètres)
        </button>
      </div>

      {shops.length > 0 && (
        <div className="card stack-sm">
          <h2 className="section-title row-gap-xs">
            <Building2 size={17} className="text-primary" />
            <span>Mes boutiques ({shops.length})</span>
          </h2>
          <div className="stack-xs">
            {shops.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`shop-list-item ${activeShop?.id === s.id ? 'active' : ''}`}
                onClick={() => {
                  onSelectShop(s.id);
                  onNotify(`Boutique active : ${s.name}`);
                }}
              >
                <div className="row-gap-xs">
                  <Building2 size={16} />
                  <div>
                    <strong>{s.name}</strong>
                    <div className="tiny muted">
                      {s.inviteCode} • {s.currency}
                    </div>
                  </div>
                </div>
                {activeShop?.id === s.id && <Check size={16} className="text-primary" />}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <button
          type="button"
          className="btn btn-danger-outline btn-full"
          onClick={async () => {
            if (window.confirm('Veux-tu vraiment te déconnecter de Zolo Boutik ?')) {
              await onSignOut();
              onNotify('Déconnecté.');
            }
          }}
        >
          <LogOut size={16} /> Se déconnecter
        </button>
      </div>
    </div>
  );
};

interface SupportPageProps {
  activeShop: ShopInfo | null;
  userEmail: string;
  syncStatus: SyncStatus;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export const SupportPage: React.FC<SupportPageProps> = ({
  activeShop,
  userEmail,
  syncStatus,
  onBack,
  onNotify,
}) => {
  const handleWhatsAppSupport = () => {
    const text = `Bonjour support Zolo Boutik,\nBoutique : ${activeShop?.name || 'Local'} (${activeShop?.inviteCode || '—'})\nCompte : ${userEmail}\nBesoin d'aide : `;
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

        <div className="sub-card stack-xs">
          <strong className="small">Comment connecter une vendeuse sur son téléphone ?</strong>
          <p className="muted tiny" style={{ margin: 0 }}>
            Va dans <strong>Paramètres → Gestion des employés</strong>, partage le code boutique (
            <code>{activeShop?.inviteCode || 'ZOLO-XXXX'}</code>) et demande-lui de choisir{' '}
            <em>Rejoindre (code)</em>.
          </p>
        </div>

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
            const diag = `Zolo Boutik | ${activeShop?.name || 'Local'} | ${activeShop?.inviteCode || '—'} | ${userEmail} | sync=${syncStatus}`;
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
