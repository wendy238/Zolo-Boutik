import React, { useEffect, useState } from 'react';
import type { AuthUserSummary } from '../hooks/useCloudAuth';
import {
  Building2,
  Cloud,
  CloudOff,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Plus,
  UserPlus,
  X,
} from 'lucide-react';
import type { ShopInfo } from '../types';

interface ShopAuthModalProps {
  isOpen: boolean;
  initialMode?: 'login' | 'signup';
  canClose: boolean;
  onClose: () => void;
  isSupabaseConfigured: boolean;
  user: AuthUserSummary | null;
  isSaasAdmin?: boolean;
  onOpenSaasAdmin?: () => void;
  displayName: string;
  onSignIn: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignUp: (
    email: string,
    password: string,
    name: string,
  ) => Promise<{ error: string | null; needsEmailConfirm?: boolean }>;
  onRequestPasswordReset: (email: string) => Promise<{ error: string | null }>;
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
  initialMode = 'login',
  canClose,
  onClose,
  isSupabaseConfigured,
  user,
  isSaasAdmin = false,
  onOpenSaasAdmin,
  displayName,
  onSignIn,
  onSignUp,
  onRequestPasswordReset,
  onSignOut,
  onCreateShop,
  onJoinShop,
  onNotify,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'signup' | 'reset'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [nameInput, setNameInput] = useState(displayName);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Choix Créer / Rejoindre une boutique quand l'utilisateur vient de se connecter sans boutique
  const [shopAction, setShopAction] = useState<'create' | 'join'>('create');
  const [newShopName, setNewShopName] = useState('');
  const [inviteCodeInput, setInviteCodeInput] = useState('');
  const [memberNameInput, setMemberNameInput] = useState(displayName);

  useEffect(() => {
    setAuthTab(initialMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setConfirmPassword('');
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (displayName && !memberNameInput) {
      setMemberNameInput(displayName);
    }
  }, [displayName, memberNameInput]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (authTab === 'reset') {
      setBusy(true);
      try {
        const res = await onRequestPasswordReset(email);
        if (res.error) setErrorMsg(res.error);
        else {
          setInfoMsg(
            'Email de réinitialisation envoyé ! Vérifie ta boîte mail (et les spams), puis clique sur le lien temporaire pour créer un nouveau mot de passe.',
          );
        }
      } finally {
        setBusy(false);
      }
      return;
    }
    if (authTab === 'signup' && password !== confirmPassword) {
      setErrorMsg('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      if (authTab === 'login') {
        const res = await onSignIn(email, password);
        if (res.error) setErrorMsg(res.error);
        else {
          onNotify('Connecté à Zolo Boutik !');
          setPassword('');
          setConfirmPassword('');
        }
      } else {
        const res = await onSignUp(email, password, nameInput);
        if (res.error) setErrorMsg(res.error);
        else if (res.needsEmailConfirm) {
          setInfoMsg(
            'Compte créé ! Vérifie ta boîte mail pour confirmer, puis connecte-toi.',
          );
          setAuthTab('login');
          setPassword('');
          setConfirmPassword('');
        } else {
          onNotify('Compte Zolo Boutik créé !');
          setPassword('');
          setConfirmPassword('');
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
        onClose();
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
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        if (canClose) onClose();
      }}
    >
      <div className="modal-sheet modal-tall" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <img src="/logo-full.png" alt="Zolo Boutik" className="modal-wordmark" />
          {canClose && (
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
              <X size={18} />
            </button>
          )}
        </div>

        <div className="modal-scroll-body stack-sm">
          {!isSupabaseConfigured ? (
            <div className="info-banner">
              <CloudOff size={18} className="info-banner-icon" />
              <div>
                <strong>Configuration serveur requise</strong>
                <p>
                  Les variables Supabase (<code>VITE_SUPABASE_URL</code> et{' '}
                  <code>VITE_SUPABASE_ANON_KEY</code>) ne sont pas encore configurées sur cet
                  environnement.
                </p>
              </div>
            </div>
          ) : !user ? (
            /* ÉCRAN CONNEXION / INSCRIPTION */
            <div className="stack-sm">
              <p className="muted small" style={{ margin: 0 }}>
                Connecte-toi pour sauvegarder tes produits, tes ventes et ta caisse sans jamais
                perdre tes données.
              </p>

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
                  <UserPlus size={15} /> S'inscrire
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
                  <div className="row-between">
                    <label className="field-label" htmlFor="auth-pass">
                      {authTab === 'reset' ? '' : 'Mot de passe'}
                    </label>
                    {authTab === 'login' && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '0 2px', fontSize: 12, marginBottom: 4 }}
                        disabled={busy}
                        onClick={() => {
                          setErrorMsg(null);
                          setInfoMsg(null);
                          setAuthTab('reset');
                        }}
                      >
                        Mot de passe oublié ?
                      </button>
                    )}
                  </div>
                  {authTab !== 'reset' && (
                  <div className="password-input-wrap">
                    <input
                      id="auth-pass"
                      type={showPassword ? 'text' : 'password'}
                      className="input"
                      placeholder="Minimum 6 caractères"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="password-eye-btn"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                      title={showPassword ? 'Masquer' : 'Afficher'}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  )}
                </div>

                {authTab === 'signup' && (
                  <div>
                    <label className="field-label" htmlFor="auth-pass-confirm">
                      Confirmer le mot de passe
                    </label>
                    <div className="password-input-wrap">
                      <input
                        id="auth-pass-confirm"
                        type={showConfirmPassword ? 'text' : 'password'}
                        className="input"
                        placeholder="Retape le mot de passe"
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="password-eye-btn"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={
                          showConfirmPassword
                            ? 'Masquer la confirmation du mot de passe'
                            : 'Afficher la confirmation du mot de passe'
                        }
                        title={showConfirmPassword ? 'Masquer' : 'Afficher'}
                      >
                        {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="btn btn-primary btn-full btn-lg"
                  disabled={busy}
                >
                  <Cloud size={17} />
                  {busy
                    ? 'Chargement…'
                    : authTab === 'reset'
                      ? 'Envoyer le lien de réinitialisation'
                      : authTab === 'login'
                        ? 'Se connecter'
                        : 'Créer mon compte'}
                </button>

                {authTab === 'reset' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm btn-full"
                    onClick={() => {
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setAuthTab('login');
                    }}
                  >
                    Retour à la connexion
                  </button>
                )}
              </form>
            </div>
          ) : (
            /* PREMIÈRE CONFIGURATION DE BOUTIQUE APRÈS CONNEXION */
            <div className="stack-sm">
              <div className="info-banner">
                <Building2 size={18} className="info-banner-icon" />
                <div>
                  <strong>Bienvenue sur Zolo Boutik !</strong>
                  <p>
                    Crée ta boutique (elle démarre vierge pour que tu y mettes tes propres
                    produits) ou rejoins une boutique existante avec son code.
                  </p>
                </div>
              </div>

              {errorMsg && <div className="alert-box danger">{errorMsg}</div>}

              <div className="segmented-control">
                <button
                  type="button"
                  className={`seg-btn ${shopAction === 'create' ? 'active' : ''}`}
                  onClick={() => {
                    setShopAction('create');
                    setErrorMsg(null);
                  }}
                >
                  <Plus size={15} /> Créer ma boutique
                </button>
                <button
                  type="button"
                  className={`seg-btn ${shopAction === 'join' ? 'active' : ''}`}
                  onClick={() => {
                    setShopAction('join');
                    setErrorMsg(null);
                  }}
                >
                  <KeyRound size={15} /> Rejoindre (code)
                </button>
              </div>

              {shopAction === 'create' ? (
                <form onSubmit={handleCreateShop} className="stack-sm">
                  <div>
                    <label className="field-label" htmlFor="new-shop-name">
                      Nom de ta boutique / magasin
                    </label>
                    <input
                      id="new-shop-name"
                      type="text"
                      className="input"
                      placeholder="Ex: Boutik Lakay, Mini-Market Soleil…"
                      value={newShopName}
                      onChange={(e) => setNewShopName(e.target.value)}
                      required
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="creator-name">
                      Ton prénom
                    </label>
                    <input
                      id="creator-name"
                      type="text"
                      className="input"
                      placeholder="Ex: Nadège"
                      value={memberNameInput}
                      onChange={(e) => setMemberNameInput(e.target.value)}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-full btn-lg"
                    disabled={busy}
                  >
                    {busy ? 'Création…' : 'Créer ma boutique'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleJoinShop} className="stack-sm">
                  <div>
                    <label className="field-label" htmlFor="join-code">
                      Code boutique (ex: ZOLO-4829)
                    </label>
                    <input
                      id="join-code"
                      type="text"
                      className="input"
                      placeholder="ZOLO-XXXX"
                      value={inviteCodeInput}
                      onChange={(e) => setInviteCodeInput(e.target.value.toUpperCase())}
                      required
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="join-name">
                      Ton prénom (affiché sur tes ventes)
                    </label>
                    <input
                      id="join-name"
                      type="text"
                      className="input"
                      placeholder="Ex: Marie, Patron…"
                      value={memberNameInput}
                      onChange={(e) => setMemberNameInput(e.target.value)}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-full btn-lg"
                    disabled={busy}
                  >
                    {busy ? 'Connexion…' : 'Rejoindre cette boutique'}
                  </button>
                </form>
              )}

              <div className="divider" />

              {isSaasAdmin && onOpenSaasAdmin && (
                <button
                  type="button"
                  className="btn btn-saas-gold btn-full"
                  onClick={onOpenSaasAdmin}
                >
                  <Crown size={15} /> Ouvrir Console Super-Admin SaaS
                </button>
              )}

              <button
                type="button"
                className="btn btn-ghost btn-sm danger-text"
                onClick={async () => {
                  await onSignOut();
                  onNotify('Déconnecté.');
                }}
              >
                <LogOut size={14} /> Se déconnecter ({user.email})
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
