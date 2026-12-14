import React, { useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Building2,
  Check,
  Cloud,
  CloudOff,
  Copy,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  Share2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { ShopInfo, ShopMemberInfo } from '../types';

interface ShopAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  isSupabaseConfigured: boolean;
  user: User | null;
  shops: ShopInfo[];
  activeShop: ShopInfo | null;
  members: ShopMemberInfo[];
  displayName: string;
  onSelectShop: (shopId: string) => void;
  onSignIn: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUp: (
    email: string,
    password: string,
    name: string,
  ) => Promise<{ error: string | null; needsEmailConfirm?: boolean }>;
  onSignOut: () => Promise<void>;
  onCreateShop: (
    shopName: string,
    memberName: string,
  ) => Promise<{ shop: ShopInfo | null; error: string | null }>;
  onJoinShop: (
    inviteCode: string,
    memberName: string,
  ) => Promise<{ shop: ShopInfo | null; error: string | null }>;
  onNotify: (msg: string) => void;
}

export const ShopAuthModal: React.FC<ShopAuthModalProps> = ({
  isOpen,
  onClose,
  isSupabaseConfigured,
  user,
  shops,
  activeShop,
  members,
  displayName,
  onSelectShop,
  onSignIn,
  onSignUp,
  onSignOut,
  onCreateShop,
  onJoinShop,
  onNotify,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nameInput, setNameInput] = useState(displayName);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Actions boutique quand connecté
  const [shopAction, setShopAction] = useState<'none' | 'create' | 'join'>('none');
  const [newShopName, setNewShopName] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [memberNameInput, setMemberNameInput] = useState(displayName);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (authTab === 'login') {
        const res = await onSignIn(email, password);
        if (res.error) setErrorMsg(res.error);
        else {
          onNotify('Connecté à Zolo Boutik !');
          setPassword('');
        }
      } else {
        const res = await onSignUp(email, password, nameInput);
        if (res.error) setErrorMsg(res.error);
        else if (res.needsEmailConfirm) {
          setInfoMsg(
            'Compte créé ! Vérifie ta boîte mail pour confirmer, puis connecte-toi.',
          );
          setAuthTab('login');
        } else {
          onNotify('Compte Zolo Boutik créé !');
          setPassword('');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const res = await onCreateShop(newShopName, memberNameInput || displayName);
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
      const res = await onJoinShop(inviteCodeInput, memberNameInput || displayName);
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

  const handleCopyInviteCode = async (shop: ShopInfo) => {
    try {
      await navigator.clipboard.writeText(shop.inviteCode);
      onNotify(`Code ${shop.inviteCode} copié !`);
    } catch {
      onNotify(`Code boutique : ${shop.inviteCode}`);
    }
  };

  const handleShareInvite = async (shop: ShopInfo) => {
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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet modal-tall" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="row-gap-xs">
            <img src="/logo.png" alt="Zolo Boutik" className="modal-brand-logo" />
            <div>
              <h3>Zolo Boutik — Multi-appareils</h3>
              <span className="muted tiny">
                {user
                  ? user.email
                  : isSupabaseConfigured
                    ? 'Synchronise ta boutique entre plusieurs téléphones'
                    : 'Mode local actif (hors-ligne)'}
              </span>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-scroll-body stack-sm">
          {!isSupabaseConfigured ? (
            <div className="stack-sm">
              <div className="info-banner">
                <CloudOff size={18} className="info-banner-icon" />
                <div>
                  <strong>Mode local actif sur ce téléphone</strong>
                  <p>
                    Toutes les données sont enregistrées directement sur cet appareil. Pour
                    connecter plusieurs téléphones (vendeuses + patron) sur la même boutique,
                    ajoute tes clés Supabase dans le fichier <code>.env</code> (voir{' '}
                    <code>.env.example</code> et <code>supabase/schema.sql</code>).
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-primary btn-full" onClick={onClose}>
                Continuer en mode local
              </button>
            </div>
          ) : !user ? (
            /* ÉCRAN CONNEXION / INSCRIPTION */
            <div className="stack-sm">
              <div className="segmented-control">
                <button
                  type="button"
                  className={`seg-btn ${authTab === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setAuthTab('login');
                    setErrorMsg(null);
                  }}
                >
                  <LogIn size={15} /> Se connecter
                </button>
                <button
                  type="button"
                  className={`seg-btn ${authTab === 'signup' ? 'active' : ''}`}
                  onClick={() => {
                    setAuthTab('signup');
                    setErrorMsg(null);
                  }}
                >
                  <UserPlus size={15} /> Créer un compte
                </button>
              </div>

              {errorMsg && <div className="alert-box danger">{errorMsg}</div>}
              {infoMsg && <div className="alert-box ok">{infoMsg}</div>}

              <form onSubmit={handleAuthSubmit} className="stack-sm">
                {authTab === 'signup' && (
                  <div>
                    <label className="field-label" htmlFor="auth-name">
                      Ton prénom (affiché sur tes ventes)
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      className="input"
                      placeholder="Ex: Nadège, Marie, Patron…"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="field-label" htmlFor="auth-email">
                    Adresse email
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    className="input"
                    placeholder="exemple@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label className="field-label" htmlFor="auth-pass">
                    Mot de passe
                  </label>
                  <input
                    id="auth-pass"
                    type="password"
                    className="input"
                    placeholder="Minimum 6 caractères"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-full btn-lg"
                  disabled={busy}
                >
                  <Cloud size={17} />
                  {busy
                    ? 'Chargement…'
                    : authTab === 'login'
                      ? 'Se connecter'
                      : 'Créer mon compte'}
                </button>
              </form>

              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
                Continuer sans compte (mode local)
              </button>
            </div>
          ) : (
            /* UTILISATEUR CONNECTÉ : GESTION DES BOUTIQUES */
            <div className="stack-sm">
              {errorMsg && <div className="alert-box danger">{errorMsg}</div>}

              {/* Boutique active & code d'invitation */}
              {activeShop && (
                <div className="shop-code-card">
                  <div className="row-between">
                    <div>
                      <span className="muted tiny">Boutique active</span>
                      <div className="shop-code-title">{activeShop.name}</div>
                    </div>
                    <span className="sync-pill ok">
                      <Cloud size={12} /> Synchronisée
                    </span>
                  </div>

                  <div className="invite-code-box">
                    <div>
                      <span className="tiny muted">Code boutique à partager (collègues / patron)</span>
                      <div className="invite-code-value">{activeShop.inviteCode}</div>
                    </div>
                    <div className="row-gap-xs">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleCopyInviteCode(activeShop)}
                        title="Copier le code"
                      >
                        <Copy size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleShareInvite(activeShop)}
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
                        Équipe ({members.length}) :{' '}
                        <strong>{members.map((m) => m.displayName).join(', ')}</strong>
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Sélecteur si plusieurs boutiques */}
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
                          <div className="tiny muted">{s.inviteCode}</div>
                        </div>
                      </div>
                      {activeShop?.id === s.id && <Check size={16} className="text-primary" />}
                    </button>
                  ))}
                </div>
              )}

              {/* Créer ou rejoindre une boutique */}
              {shops.length === 0 && shopAction === 'none' && (
                <div className="info-banner">
                  <Building2 size={18} className="info-banner-icon" />
                  <div>
                    <strong>Bienvenue sur Zolo Boutik !</strong>
                    <p>
                      Crée ta nouvelle boutique (tu recevras un code à partager) ou rejoins une
                      boutique existante avec son code.
                    </p>
                  </div>
                </div>
              )}

              <div className="grid-2">
                <button
                  type="button"
                  className={`btn ${shopAction === 'create' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setShopAction(shopAction === 'create' ? 'none' : 'create');
                    setErrorMsg(null);
                  }}
                >
                  <Plus size={15} /> Créer une boutique
                </button>
                <button
                  type="button"
                  className={`btn ${shopAction === 'join' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => {
                    setShopAction(shopAction === 'join' ? 'none' : 'join');
                    setErrorMsg(null);
                  }}
                >
                  <KeyRound size={15} /> Rejoindre (code)
                </button>
              </div>

              {shopAction === 'create' && (
                <form onSubmit={handleCreateShop} className="card stack-xs">
                  <label className="field-label" htmlFor="new-shop-name">
                    Nom de la boutique / magasin
                  </label>
                  <input
                    id="new-shop-name"
                    type="text"
                    className="input input-sm"
                    placeholder="Ex: Boutik Lakay, Mini-Market Soleil…"
                    value={newShopName}
                    onChange={(e) => setNewShopName(e.target.value)}
                    required
                  />
                  <label className="field-label" htmlFor="creator-name">
                    Ton prénom
                  </label>
                  <input
                    id="creator-name"
                    type="text"
                    className="input input-sm"
                    placeholder="Ex: Nadège"
                    value={memberNameInput}
                    onChange={(e) => setMemberNameInput(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
                    {busy ? 'Création…' : 'Créer et obtenir le code'}
                  </button>
                </form>
              )}

              {shopAction === 'join' && (
                <form onSubmit={handleJoinShop} className="card stack-xs">
                  <label className="field-label" htmlFor="join-code">
                    Code boutique (ex: ZOLO-4829)
                  </label>
                  <input
                    id="join-code"
                    type="text"
                    className="input input-sm"
                    placeholder="ZOLO-XXXX"
                    value={inviteCodeInput}
                    onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                    required
                  />
                  <label className="field-label" htmlFor="join-name">
                    Ton prénom (affiché sur tes ventes)
                  </label>
                  <input
                    id="join-name"
                    type="text"
                    className="input input-sm"
                    placeholder="Ex: Marie, Patron…"
                    value={memberNameInput}
                    onChange={(e) => setMemberNameInput(e.target.value)}
                    required
                  />
                  <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
                    {busy ? 'Connexion…' : 'Rejoindre cette boutique'}
                  </button>
                </form>
              )}

              <div className="divider" />

              <button
                type="button"
                className="btn btn-danger-outline btn-full"
                onClick={async () => {
                  await onSignOut();
                  onNotify('Déconnecté. Mode local actif.');
                }}
              >
                <LogOut size={15} /> Se déconnecter
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
