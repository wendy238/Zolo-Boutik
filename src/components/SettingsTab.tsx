import React, { useRef, useState } from 'react';
import type { AuthUserSummary } from '../hooks/useCloudAuth';
import {
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Crown,
  Download,
  KeyRound,
  LogOut,
  Plus,
  Share2,
  ShieldCheck,
  Smartphone,
  Upload,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type {
  ShopInfo,
  ShopMemberInfo,
  ShopMemberRole,
  ShopSettings,
  SyncStatus,
} from '../types';
import { normalizeCurrency } from '../utils/format';

interface SettingsTabProps {
  user: AuthUserSummary | null;
  shops: ShopInfo[];
  activeShop: ShopInfo | null;
  members: ShopMemberInfo[];
  isAdmin?: boolean;
  isSaasAdmin?: boolean;
  currentUserRole?: ShopMemberRole;
  settings: ShopSettings;
  syncStatus: SyncStatus;
  canNativeInstall: boolean;
  isInstalled: boolean;
  onTriggerInstall: () => Promise<'accepted' | 'dismissed' | 'manual'>;
  onSelectShop: (shopId: string) => void;
  onCreateShop: (
    shopName: string,
    memberName: string,
  ) => Promise<{ shop: ShopInfo | null; error: string | null }>;
  onJoinShop: (
    inviteCode: string,
    memberName: string,
  ) => Promise<{ shop: ShopInfo | null; error: string | null }>;
  onOpenAdmin?: () => void;
  onOpenSaasAdmin?: () => void;
  onUpdateSettings: (patch: Partial<ShopSettings>) => void;
  onExportBackup: () => string;
  onImportBackup: (json: string) => { ok: boolean; error?: string };
  onSignOut: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  user,
  shops,
  activeShop,
  members,
  isAdmin = false,
  isSaasAdmin = false,
  currentUserRole = 'member',
  settings,
  syncStatus,
  canNativeInstall,
  isInstalled,
  onTriggerInstall,
  onSelectShop,
  onCreateShop,
  onJoinShop,
  onOpenAdmin,
  onOpenSaasAdmin,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onSignOut,
  onNotify,
}) => {
  const [shopAction, setShopAction] = useState<'none' | 'create' | 'join'>('none');
  const [newShopName, setNewShopName] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showManualInstall, setShowManualInstall] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      onNotify(`Code boutique ${code} copié !`);
    } catch {
      onNotify(`Code boutique : ${code}`);
    }
  };

  const handleShareCode = async (shop: ShopInfo) => {
    const text = `Rejoins notre boutique "${shop.name}" sur Zolo Boutik !\nCode boutique : ${shop.inviteCode}\nLien : ${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Zolo Boutik — ${shop.name}`, text });
        return;
      } catch {
        // annulé
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await onCreateShop(newShopName, settings.sellerName || 'Membre');
      if (res.error) setErrorMsg(res.error);
      else if (res.shop) {
        onNotify(`Boutique « ${res.shop.name} » créée ! Code : ${res.shop.inviteCode}`);
        setNewShopName('');
        setShopAction('none');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleJoinShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCodeInput.trim()) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await onJoinShop(inviteCodeInput, settings.sellerName || 'Membre');
      if (res.error) setErrorMsg(res.error);
      else if (res.shop) {
        onNotify(`Connecté à la boutique « ${res.shop.name} » !`);
        setInviteCodeInput('');
        setShopAction('none');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleInstallClick = async () => {
    const outcome = await onTriggerInstall();
    if (outcome === 'accepted') {
      onNotify("Zolo Boutik est en cours d'installation sur ton écran d'accueil !");
      setShowManualInstall(false);
    } else if (outcome === 'manual') {
      setShowManualInstall((v) => !v);
    }
  };

  const handleDownloadBackup = () => {
    const json = onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zolo-boutik-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Sauvegarde téléchargée !');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportBackup(String(reader.result || ''));
      if (result.ok) onNotify('Sauvegarde restaurée avec succès !');
      else onNotify(result.error || 'Erreur lors de la restauration.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="stack-md">
      {/* 1. PROFIL & BOUTIQUE */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <UserIcon size={17} className="text-primary" />
            <span>Mon compte & Ma boutique</span>
          </h2>
          {syncStatus === 'synced' && (
            <span className="sync-pill ok">
              <Cloud size={12} /> Synchronisé
            </span>
          )}
        </div>

        {user?.email && (
          <div className="row-between">
            <div className="muted small">
              Connecté avec : <strong>{user.email}</strong>
            </div>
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
        )}

        {isAdmin && onOpenAdmin && (
          <button
            type="button"
            className="btn btn-outline btn-sm btn-full"
            onClick={onOpenAdmin}
          >
            <ShieldCheck size={15} /> Ouvrir le Tableau de bord Admin / Patron
          </button>
        )}

        {isSaasAdmin && onOpenSaasAdmin && (
          <button
            type="button"
            className="btn btn-saas-gold btn-sm btn-full"
            onClick={onOpenSaasAdmin}
          >
            <Crown size={15} /> Ouvrir Console Super-Admin SaaS
          </button>
        )}

        <div className="grid-2">
          <div>
            <label className="field-label" htmlFor="settings-shop-name">
              Nom de la boutique
            </label>
            <input
              id="settings-shop-name"
              type="text"
              className="input input-sm"
              value={settings.shopName}
              onChange={(e) => onUpdateSettings({ shopName: e.target.value })}
              placeholder="Ex: Ma Boutique"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="settings-seller-name">
              Ton prénom
            </label>
            <input
              id="settings-seller-name"
              type="text"
              className="input input-sm"
              value={settings.sellerName}
              onChange={(e) => onUpdateSettings({ sellerName: e.target.value })}
              placeholder="Ex: Nadège"
            />
          </div>
        </div>

        <div>
          <span className="field-label">Devise de la boutique (2 devises disponibles)</span>
          <div className="segmented-control">
            <button
              type="button"
              className={`seg-btn ${normalizeCurrency(settings.currency) === 'HTG' ? 'active' : ''}`}
              onClick={() => {
                onUpdateSettings({ currency: 'HTG' });
                onNotify('Devise réglée sur Gourdes (HTG).');
              }}
            >
              Gourdes (HTG)
            </button>
            <button
              type="button"
              className={`seg-btn ${normalizeCurrency(settings.currency) === '$HT' ? 'active' : ''}`}
              onClick={() => {
                onUpdateSettings({ currency: '$HT' });
                onNotify('Devise réglée sur Dollars HT ($HT).');
              }}
            >
              Dollars HT ($HT)
            </button>
          </div>
          <p className="muted tiny" style={{ margin: '6px 0 0' }}>
            Taux fixe : <strong>1 Dollar HT ($HT) = 5 Gourdes (HTG)</strong>. Tu peux aussi
            basculer à tout moment en haut de l'écran ou saisir un prix dans l'autre devise.
          </p>
        </div>
      </div>

      {/* 2. CONNECTER PLUSIEURS TÉLÉPHONES / ÉQUIPE */}
      <div className="card stack-sm">
        <h2 className="section-title row-gap-xs">
          <Users size={17} className="text-primary" />
          <span>Connecter plusieurs téléphones (Équipe / Patron)</span>
        </h2>

        {errorMsg && <div className="alert-box danger">{errorMsg}</div>}

        {activeShop && (
          <div className="shop-code-card">
            <div className="invite-code-box">
              <div>
                <span className="tiny muted">
                  Partage ce code pour connecter une collègue ou le patron
                </span>
                <div className="invite-code-value">{activeShop.inviteCode}</div>
              </div>
              <div className="row-gap-xs">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => handleCopyCode(activeShop.inviteCode)}
                  title="Copier le code"
                >
                  <Copy size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => handleShareCode(activeShop)}
                  title="Partager sur WhatsApp"
                >
                  <Share2 size={15} />
                </button>
              </div>
            </div>

            {members.length > 0 && (
              <div className="members-row">
                <Users size={14} className="muted" />
                <span className="tiny muted">
                  Personnes connectées ({members.length}) :{' '}
                  <strong>{members.map((m) => m.displayName).join(', ')}</strong>
                </span>
              </div>
            )}
          </div>
        )}

        {shops.length > 1 && (
          <div className="stack-xs">
            <span className="field-label">Mes boutiques</span>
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
                    <div className="tiny muted">{s.inviteCode}</div>
                  </div>
                </div>
                {activeShop?.id === s.id && <Check size={16} className="text-primary" />}
              </button>
            ))}
          </div>
        )}

        <div className="grid-2">
          <button
            type="button"
            className={`btn btn-sm ${shopAction === 'create' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShopAction(shopAction === 'create' ? 'none' : 'create');
              setErrorMsg(null);
            }}
          >
            <Plus size={15} /> Nouvelle boutique
          </button>
          <button
            type="button"
            className={`btn btn-sm ${shopAction === 'join' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setShopAction(shopAction === 'join' ? 'none' : 'join');
              setErrorMsg(null);
            }}
          >
            <KeyRound size={15} /> Rejoindre (code)
          </button>
        </div>

        {shopAction === 'create' && (
          <form onSubmit={handleCreateShop} className="sub-card stack-xs">
            <label className="field-label" htmlFor="settings-new-shop">
              Nom de la nouvelle boutique
            </label>
            <input
              id="settings-new-shop"
              type="text"
              className="input input-sm"
              placeholder="Ex: Boutik Lakay 2…"
              value={newShopName}
              onChange={(e) => setNewShopName(e.target.value)}
              required
            />
            <button type="submit" className="btn btn-primary btn-sm btn-full" disabled={busy}>
              {busy ? 'Création…' : 'Créer la boutique'}
            </button>
          </form>
        )}

        {shopAction === 'join' && (
          <form onSubmit={handleJoinShop} className="sub-card stack-xs">
            <label className="field-label" htmlFor="settings-join-code">
              Code boutique (ex: ZOLO-4829)
            </label>
            <input
              id="settings-join-code"
              type="text"
              className="input input-sm"
              placeholder="ZOLO-XXXX"
              value={inviteCodeInput}
              onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
              required
            />
            <button type="submit" className="btn btn-primary btn-sm btn-full" disabled={busy}>
              {busy ? 'Connexion…' : 'Rejoindre cette boutique'}
            </button>
          </form>
        )}
      </div>

      {/* 3. TÉLÉCHARGER L'APPLICATION SUR TÉLÉPHONE */}
      <div className="card stack-sm">
        <h2 className="section-title row-gap-xs">
          <Smartphone size={17} className="text-primary" />
          <span>Télécharger l'application sur téléphone</span>
        </h2>

        {isInstalled ? (
          <div className="alert-box ok row-gap-xs">
            <CheckCircle2 size={16} />
            <span>Zolo Boutik est déjà installé sur l'écran d'accueil de cet appareil.</span>
          </div>
        ) : (
          <>
            <p className="muted small" style={{ margin: 0 }}>
              Ajoute <strong>Zolo Boutik</strong> sur ton écran d'accueil pour l'ouvrir en 1 clic
              comme une vraie application, même sans internet.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-full"
              onClick={handleInstallClick}
            >
              <Download size={16} />
              <span>
                {canNativeInstall
                  ? "Télécharger l'application maintenant"
                  : "Télécharger / Ajouter à l'écran d'accueil"}
              </span>
            </button>

            {showManualInstall && (
              <div className="sub-card stack-xs">
                <ul className="guide-list">
                  <li>
                    <strong>Android (Chrome)</strong> : appuie sur les 3 points ⋮ en haut à droite
                    → <em>« Installer l'application »</em> ou{' '}
                    <em>« Ajouter à l'écran d'accueil »</em>.
                  </li>
                  <li>
                    <strong>iPhone (Safari)</strong> : appuie sur le bouton Partager en bas →{' '}
                    <em>« Sur l'écran d'accueil »</em>.
                  </li>
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      {/* 4. SAUVEGARDE & RESTAURATION */}
      <div className="card stack-sm">
        <h2 className="section-title">Sauvegarde de sécurité (JSON)</h2>
        <div className="grid-2">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleDownloadBackup}
          >
            <Download size={15} /> Exporter
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} /> Importer
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            style={{ display: 'none' }}
            onChange={handleFileChange}
          />
        </div>
      </div>

      {/* 5. DÉCONNEXION */}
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
