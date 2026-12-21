import React, { useRef, useState } from 'react';
import type { AuthUserSummary } from '../hooks/useCloudAuth';
import {
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Crown,
  Download,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Store,
  Upload,
  UserMinus,
  Users,
} from 'lucide-react';
import type {
  NotificationSettings,
  ShopInfo,
  ShopMemberInfo,
  ShopMemberRole,
  ShopSettings,
  SyncStatus,
} from '../types';
import { normalizeCurrency } from '../utils/format';

const SHOP_TYPES = [
  'Boutique / Mini-market',
  'Épicerie / Alimentation',
  'Boissons & Dépôt',
  'Cosmétiques & Hygiène',
  'Prêt-à-porter / Mode',
  'Quincaillerie',
  'Pharmacie / Santé',
  'Autre commerce',
];

interface SettingsTabProps {
  user: AuthUserSummary | null;
  shops: ShopInfo[];
  activeShop: ShopInfo | null;
  members: ShopMemberInfo[];
  isAdmin?: boolean;
  isOwner?: boolean;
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
  onUpdateMemberRole: (
    shopId: string,
    userId: string,
    role: ShopMemberRole,
  ) => Promise<{ error: string | null }>;
  onRemoveMember: (shopId: string, userId: string) => Promise<{ error: string | null }>;
  onRegenerateInviteCode: (shopId: string) => Promise<{ code: string | null; error: string | null }>;
  onRefreshMembers: () => void;
  onUpdatePassword: (newPassword: string) => Promise<{ error: string | null }>;
  onOpenDashboard?: () => void;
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
  isOwner = false,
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
  onUpdateMemberRole,
  onRemoveMember,
  onRegenerateInviteCode,
  onRefreshMembers,
  onUpdatePassword,
  onOpenDashboard,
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

  const [teamBusyId, setTeamBusyId] = useState<string | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);

  // Sécurité : mot de passe & PIN
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const hasPin = Boolean(settings.adminPin && settings.adminPin.trim().length >= 4);
  const [showPinConfig, setShowPinConfig] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');

  const [showManualInstall, setShowManualInstall] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const notif: NotificationSettings = {
    lowStockAlerts: settings.notifications?.lowStockAlerts ?? true,
    dailySummaryReminder: settings.notifications?.dailySummaryReminder ?? true,
    teamSalesAlerts: settings.notifications?.teamSalesAlerts ?? true,
  };

  const updateNotif = (patch: Partial<NotificationSettings>) => {
    onUpdateSettings({
      notifications: { ...notif, ...patch },
    });
  };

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

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword.length < 6) {
      setPasswordError('Le mot de passe doit contenir au moins 6 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setPasswordBusy(true);
    const res = await onUpdatePassword(newPassword);
    setPasswordBusy(false);
    if (res.error) {
      setPasswordError(res.error);
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordForm(false);
      onNotify('Mot de passe modifié avec succès !');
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
      {/* 1. INFORMATIONS DE LA BOUTIQUE (réservé au propriétaire) */}
      {isOwner && (
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <Store size={17} className="text-primary" />
            <span>Informations de la boutique</span>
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
              Compte : <strong>{user.email}</strong>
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

        <div className="grid-2">
          <div>
            <label className="field-label" htmlFor="settings-shop-phone">
              Téléphone / WhatsApp
            </label>
            <input
              id="settings-shop-phone"
              type="tel"
              className="input input-sm"
              value={settings.shopPhone || ''}
              onChange={(e) => onUpdateSettings({ shopPhone: e.target.value })}
              placeholder="Ex: +509 3700-0000"
            />
          </div>
          <div>
            <label className="field-label" htmlFor="settings-shop-address">
              Adresse / Ville
            </label>
            <input
              id="settings-shop-address"
              type="text"
              className="input input-sm"
              value={settings.shopAddress || ''}
              onChange={(e) => onUpdateSettings({ shopAddress: e.target.value })}
              placeholder="Ex: Delmas 33, Port-au-Prince"
            />
          </div>
        </div>

        {onOpenDashboard && (
          <button
            type="button"
            className="btn btn-outline btn-sm btn-full"
            onClick={onOpenDashboard}
          >
            <ShieldCheck size={15} /> Ouvrir le Tableau de bord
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
      </div>
      )}

      {/* 2. CONFIGURATION DE LA BOUTIQUE (réservé au propriétaire) */}
      {isOwner && (
      <div className="card stack-sm">
        <h2 className="section-title row-gap-xs">
          <Sliders size={17} className="text-primary" />
          <span>Configuration de la boutique</span>
        </h2>

        <div>
          <label className="field-label" htmlFor="settings-shop-type">
            Type de commerce
          </label>
          <select
            id="settings-shop-type"
            className="input input-sm"
            value={settings.shopType || SHOP_TYPES[0]}
            onChange={(e) => onUpdateSettings({ shopType: e.target.value })}
          >
            {SHOP_TYPES.map((typeLabel) => (
              <option key={typeLabel} value={typeLabel}>
                {typeLabel}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="field-label">Devise de la boutique (2 devises disponibles)</span>
          <div className="segmented-control">
            <button
              type="button"
              className={`seg-btn ${normalizeCurrency(settings.currency) === 'HTG' ? 'active' : ''}`}
              aria-disabled={!isOwner}
              onClick={() => {
                if (!isOwner) {
                  onNotify('La modification de la devise est réservée au propriétaire.');
                  return;
                }
                onUpdateSettings({ currency: 'HTG' });
                onNotify('Devise réglée sur Gourdes (HTG).');
              }}
            >
              Gourdes (HTG)
            </button>
            <button
              type="button"
              className={`seg-btn ${normalizeCurrency(settings.currency) === '$HT' ? 'active' : ''}`}
              aria-disabled={!isOwner}
              onClick={() => {
                if (!isOwner) {
                  onNotify('La modification de la devise est réservée au propriétaire.');
                  return;
                }
                onUpdateSettings({ currency: '$HT' });
                onNotify('Devise réglée sur Dollars HT ($HT).');
              }}
            >
              Dollars HT ($HT)
            </button>
          </div>
          <p className="muted tiny" style={{ margin: '6px 0 0' }}>
            Taux fixe : <strong>1 Dollar HT ($HT) = 5 Gourdes (HTG)</strong>.
          </p>
        </div>

        <div className="stack-xs" style={{ marginTop: 2 }}>
          <span className="field-label">Préférences de fonctionnement</span>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={settings.autoCarryOverStock ?? true}
              onChange={(e) => onUpdateSettings({ autoCarryOverStock: e.target.checked })}
            />
            <span>Reporter le stock restant automatiquement à la clôture</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={settings.soundFeedback ?? true}
              onChange={(e) => onUpdateSettings({ soundFeedback: e.target.checked })}
            />
            <span>Retour tactile (vibration) à chaque vente enregistrée</span>
          </label>
        </div>
      </div>
      )}

      {/* 3. GESTION DES EMPLOYÉS */}
      <div id="settings-employees" className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <Users size={17} className="text-primary" />
            <span>Gestion des employés ({members.length})</span>
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              onRefreshMembers();
              onNotify('Liste des employés actualisée.');
            }}
            title="Actualiser la liste"
          >
            <RefreshCw size={15} />
          </button>
        </div>

        {errorMsg && <div className="alert-box danger">{errorMsg}</div>}
        {teamError && <div className="alert-box danger">{teamError}</div>}

        {activeShop && isOwner && (
          <div className="shop-code-card">
            <div className="invite-code-box">
              <div>
                <span className="tiny muted">
                  Ajouter un employé : partage ce code pour connecter son téléphone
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

            {isAdmin && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={teamBusyId === 'regen'}
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Générer un nouveau code boutique ? L'ancien code ne fonctionnera plus pour les nouvelles connexions.",
                    )
                  ) {
                    return;
                  }
                  setTeamError(null);
                  setTeamBusyId('regen');
                  const res = await onRegenerateInviteCode(activeShop.id);
                  setTeamBusyId(null);
                  if (res.error) setTeamError(res.error);
                  else if (res.code) onNotify(`Nouveau code généré : ${res.code}`);
                }}
              >
                <KeyRound size={14} />{' '}
                {teamBusyId === 'regen' ? 'En cours…' : 'Régénérer le code d’accès'}
              </button>
            )}
          </div>
        )}

        <div className="stack-xs">
          {members.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              Aucun employé chargé pour le moment. Vérifie ta connexion internet pour actualiser.
            </p>
          ) : (
            members.map((m) => {
              const isSelf = m.userId === user?.id;
              const isOwner = m.role === 'owner';
              const isMemberAdmin = m.role === 'admin';
              const canModify = Boolean(isAdmin && activeShop && !isSelf && !isOwner);

              return (
                <div key={m.userId} className="admin-member-row">
                  <div className="flex-1" style={{ minWidth: 0 }}>
                    <div className="row-gap-xs">
                      <strong className="small">{m.displayName}</strong>
                      {isSelf && <span className="tiny muted">(Toi)</span>}
                    </div>
                    <div className="row-gap-xs" style={{ marginTop: 3 }}>
                      <span
                        className={`role-badge ${
                          isOwner ? 'owner' : isMemberAdmin ? 'admin' : 'member'
                        }`}
                      >
                        {isOwner && <Crown size={11} />}
                        {isOwner
                          ? 'Propriétaire'
                          : isMemberAdmin
                            ? 'Admin (Accès complet)'
                            : 'Vendeuse (Ventes & Caisse)'}
                      </span>
                    </div>
                  </div>

                  {canModify && activeShop && (
                    <div className="row-gap-xs">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={teamBusyId === m.userId}
                        onClick={async () => {
                          setTeamError(null);
                          setTeamBusyId(m.userId);
                          const nextRole: ShopMemberRole = isMemberAdmin ? 'member' : 'admin';
                          const res = await onUpdateMemberRole(
                            activeShop.id,
                            m.userId,
                            nextRole,
                          );
                          setTeamBusyId(null);
                          if (res.error) setTeamError(res.error);
                          else
                            onNotify(
                              `${m.displayName} est maintenant ${
                                nextRole === 'admin' ? 'Admin' : 'Vendeuse'
                              }.`,
                            );
                        }}
                      >
                        {isMemberAdmin ? 'Rétrograder' : 'Nommer Admin'}
                      </button>

                      <button
                        type="button"
                        className="icon-btn danger"
                        disabled={teamBusyId === m.userId}
                        title={`Retirer ${m.displayName}`}
                        onClick={async () => {
                          if (
                            !window.confirm(
                              `Retirer ${m.displayName} de la boutique ${activeShop.name} ?`,
                            )
                          ) {
                            return;
                          }
                          setTeamError(null);
                          setTeamBusyId(m.userId);
                          const res = await onRemoveMember(activeShop.id, m.userId);
                          setTeamBusyId(null);
                          if (res.error) setTeamError(res.error);
                          else onNotify(`${m.displayName} retiré de la boutique.`);
                        }}
                      >
                        <UserMinus size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {shops.length > 1 && (
          <div className="stack-xs">
            <span className="field-label">Changer de boutique</span>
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
                    {s.inviteCode && <div className="tiny muted">{s.inviteCode}</div>}
                  </div>
                </div>
                {activeShop?.id === s.id && <Check size={16} className="text-primary" />}
              </button>
            ))}
          </div>
        )}

        {shops.length === 0 && (
          <>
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
          </>
        )}
      </div>

      {/* 4. NOTIFICATIONS */}
      <div className="card stack-sm">
        <h2 className="section-title row-gap-xs">
          <Bell size={17} className="text-primary" />
          <span>Notifications</span>
        </h2>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={notif.lowStockAlerts}
            onChange={(e) => {
              updateNotif({ lowStockAlerts: e.target.checked });
              onNotify('Préférence de stock bas mise à jour.');
            }}
          />
          <span>Alertes de stock bas et ruptures</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={notif.dailySummaryReminder}
            onChange={(e) => {
              updateNotif({ dailySummaryReminder: e.target.checked });
              onNotify('Préférence de clôture mise à jour.');
            }}
          />
          <span>Rappel de contrôle et clôture de caisse</span>
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={notif.teamSalesAlerts}
            onChange={(e) => {
              updateNotif({ teamSalesAlerts: e.target.checked });
              onNotify('Préférence d’équipe mise à jour.');
            }}
          />
          <span>Notifications de synchronisation des ventes d'équipe</span>
        </label>
      </div>

      {/* 5. SÉCURITÉ DU COMPTE */}
      <div id="settings-security" className="card stack-sm">
        <h2 className="section-title row-gap-xs">
          <Lock size={17} className="text-primary" />
          <span>Sécurité du compte</span>
        </h2>

        <div className="sub-card stack-xs">
          <div className="row-between">
            <div>
              <strong className="small">Mot de passe du compte</strong>
              <div className="tiny muted">{user?.email || 'Compte local'}</div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setShowPasswordForm((v) => !v);
                setPasswordError(null);
              }}
            >
              {showPasswordForm ? 'Fermer' : 'Modifier'}
            </button>
          </div>

          {showPasswordForm && (
            <form onSubmit={handlePasswordSubmit} className="stack-xs" style={{ marginTop: 6 }}>
              {passwordError && <div className="alert-box danger">{passwordError}</div>}
              <div>
                <label className="field-label" htmlFor="sec-new-pass">
                  Nouveau mot de passe (min. 6 caractères)
                </label>
                <input
                  id="sec-new-pass"
                  type="password"
                  className="input input-sm"
                  minLength={6}
                  placeholder="••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label" htmlFor="sec-confirm-pass">
                  Confirmer le mot de passe
                </label>
                <input
                  id="sec-confirm-pass"
                  type="password"
                  className="input input-sm"
                  minLength={6}
                  placeholder="••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-sm btn-full"
                disabled={passwordBusy}
              >
                {passwordBusy ? 'Mise à jour…' : 'Enregistrer le nouveau mot de passe'}
              </button>
            </form>
          )}
        </div>

        <div className="sub-card stack-xs">
          <div className="row-between">
            <div>
              <strong className="small">Code PIN Patron (cet appareil)</strong>
              <div className="tiny muted">
                {hasPin ? 'Actif (4 à 6 chiffres)' : 'Désactivé'}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setNewPinInput('');
                setShowPinConfig((v) => !v);
              }}
            >
              {hasPin ? 'Modifier / Retirer' : 'Activer PIN'}
            </button>
          </div>

          {showPinConfig && (
            <form
              className="stack-xs"
              style={{ marginTop: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newPinInput.trim();
                if (clean.length < 4) return;
                onUpdateSettings({ adminPin: clean });
                setShowPinConfig(false);
                setNewPinInput('');
                onNotify('Code PIN enregistré !');
              }}
            >
              <label className="field-label" htmlFor="sec-new-pin">
                Nouveau code PIN (4 à 6 chiffres)
              </label>
              <div className="row-gap-xs">
                <input
                  id="sec-new-pin"
                  type="password"
                  inputMode="numeric"
                  minLength={4}
                  maxLength={6}
                  className="input input-sm flex-1"
                  placeholder="Ex: 1234"
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value.replace(/\D/g, ''))}
                  required
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  OK
                </button>
                {hasPin && (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    onClick={() => {
                      onUpdateSettings({ adminPin: '' });
                      setShowPinConfig(false);
                      onNotify('Code PIN désactivé.');
                    }}
                  >
                    Retirer
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* APPLICATION MOBILE (PWA) */}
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

      {/* SAUVEGARDE & RESTAURATION */}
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

      {/* DÉCONNEXION */}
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
