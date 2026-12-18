import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Building2,
  CheckCircle2,
  Copy,
  Crown,
  Database,
  Download,
  RefreshCw,
  Search,
  ShieldAlert,
  Store,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type {
  CurrencyCode,
  SaasDashboardData,
  SaasShopDetails,
  SaasShopRow,
  ShopPlan,
  ShopStatus,
} from '../types';
import {
  convertFromHTG,
  formatMoney,
  getOtherCurrency,
  getTodayKey,
} from '../utils/format';

interface SaasAdminViewProps {
  userEmail: string;
  initialCurrency?: CurrencyCode;
  onClose: () => void;
  onRefreshUserShops: () => void;
  onNotify: (msg: string) => void;
}

type SaasTab = 'overview' | 'shops' | 'users';
type ShopFilter = 'all' | 'active' | 'paid' | 'suspended';

function formatShortDate(iso?: string | null): string {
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

function formatDateTime(iso?: string | null): string {
  if (!iso) return 'Jamais';
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const SaasAdminView: React.FC<SaasAdminViewProps> = ({
  userEmail,
  initialCurrency = 'HTG',
  onClose,
  onRefreshUserShops,
  onNotify,
}) => {
  const [tab, setTab] = useState<SaasTab>('overview');
  const [currency, setCurrency] = useState<CurrencyCode>(initialCurrency);
  const otherCurrency = getOtherCurrency(currency);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<SaasDashboardData | null>(null);

  const [shopSearch, setShopSearch] = useState('');
  const [shopFilter, setShopFilter] = useState<ShopFilter>('all');
  const [userSearch, setUserSearch] = useState('');

  // Modal détail & gestion d'une boutique
  const [selectedShop, setSelectedShop] = useState<SaasShopRow | null>(null);
  const [shopDetails, setShopDetails] = useState<SaasShopDetails | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [editPlan, setEditPlan] = useState<ShopPlan>('free');
  const [editStatus, setEditStatus] = useState<ShopStatus>('active');
  const [editNote, setEditNote] = useState('');
  const [savingShop, setSavingShop] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!supabase) {
      setErrorMsg('Supabase non configuré.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const { data, error } = await supabase.rpc('saas_get_dashboard', {
        p_today_key: getTodayKey(),
      });
      if (error) {
        setErrorMsg(error.message);
        setDashboard(null);
      } else {
        setDashboard(data as SaasDashboardData);
      }
    } catch {
      setErrorMsg('Impossible de joindre le serveur Supabase.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const openShopModal = async (shop: SaasShopRow) => {
    setSelectedShop(shop);
    setEditPlan(shop.plan || 'free');
    setEditStatus(shop.status || 'active');
    setEditNote(shop.admin_note || '');
    setShopDetails(null);
    if (!supabase) return;
    setDetailsLoading(true);
    try {
      const { data, error } = await supabase.rpc('saas_get_shop_details', {
        p_shop_id: shop.id,
      });
      if (!error && data) {
        setShopDetails(data as SaasShopDetails);
      }
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !selectedShop) return;
    setSavingShop(true);
    try {
      const { error } = await supabase.rpc('saas_update_shop', {
        p_shop_id: selectedShop.id,
        p_plan: editPlan,
        p_status: editStatus,
        p_admin_note: editNote,
      });
      if (error) {
        onNotify(`Erreur : ${error.message}`);
        return;
      }
      onNotify(`Boutique « ${selectedShop.name} » mise à jour.`);
      setSelectedShop(null);
      await loadDashboard();
      onRefreshUserShops();
    } finally {
      setSavingShop(false);
    }
  };

  const handleDeleteShop = async () => {
    if (!supabase || !selectedShop) return;
    if (
      !window.confirm(
        `Supprimer définitivement la boutique « ${selectedShop.name} » (${selectedShop.invite_code}) et toutes ses ventes ?`,
      )
    ) {
      return;
    }
    setSavingShop(true);
    try {
      const { error } = await supabase.rpc('saas_delete_shop', {
        p_shop_id: selectedShop.id,
      });
      if (error) {
        onNotify(`Erreur : ${error.message}`);
        return;
      }
      onNotify(`Boutique « ${selectedShop.name} » supprimée.`);
      setSelectedShop(null);
      await loadDashboard();
      onRefreshUserShops();
    } finally {
      setSavingShop(false);
    }
  };

  const filteredShops = useMemo(() => {
    if (!dashboard?.shops) return [];
    const q = shopSearch.trim().toLowerCase();
    return dashboard.shops.filter((s) => {
      if (shopFilter === 'active' && s.status !== 'active') return false;
      if (shopFilter === 'suspended' && s.status !== 'suspended') return false;
      if (shopFilter === 'paid' && s.plan === 'free') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.invite_code.toLowerCase().includes(q) ||
        (s.owner_email || '').toLowerCase().includes(q) ||
        (s.owner_name || '').toLowerCase().includes(q)
      );
    });
  }, [dashboard, shopSearch, shopFilter]);

  const filteredUsers = useMemo(() => {
    if (!dashboard?.users) return [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return dashboard.users;
    return dashboard.users.filter(
      (u) =>
        (u.email || '').toLowerCase().includes(q) ||
        (u.display_name || '').toLowerCase().includes(q),
    );
  }, [dashboard, userSearch]);

  const breakdown = useMemo(() => {
    const shops = dashboard?.shops || [];
    const plans = { free: 0, pro: 0, business: 0 };
    const currencies = { HTG: 0, '$HT': 0 };
    for (const s of shops) {
      if (s.plan === 'pro') plans.pro++;
      else if (s.plan === 'business') plans.business++;
      else plans.free++;
      if (s.currency === '$HT') currencies['$HT']++;
      else currencies.HTG++;
    }
    const topShops = [...shops]
      .sort(
        (a, b) =>
          b.today_sales_htg + b.closed_revenue_htg - (a.today_sales_htg + a.closed_revenue_htg),
      )
      .slice(0, 5);
    return { plans, currencies, topShops };
  }, [dashboard]);

  const handleExportGlobalCsv = () => {
    if (!dashboard?.shops) return;
    const headers = [
      'Nom boutique',
      'Code',
      'Proprietaire email',
      'Plan',
      'Statut',
      'Devise',
      'Membres',
      'Produits',
      'Ventes jour (HTG)',
      'Ventes jour ($HT)',
      'CA archive (HTG)',
      'CA archive ($HT)',
      'Creation',
      'Derniere activite',
      'Note admin',
    ];
    const esc = (v: string | number | null | undefined) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;

    const lines = [
      headers.map(esc).join(';'),
      ...dashboard.shops.map((s) =>
        [
          s.name,
          s.invite_code,
          s.owner_email || '',
          s.plan,
          s.status,
          s.currency,
          s.members_count,
          s.products_count,
          Math.round(s.today_sales_htg * 100) / 100,
          Math.round(convertFromHTG(s.today_sales_htg, '$HT') * 100) / 100,
          Math.round(s.closed_revenue_htg * 100) / 100,
          Math.round(convertFromHTG(s.closed_revenue_htg, '$HT') * 100) / 100,
          s.created_at.slice(0, 10),
          s.last_activity_at.slice(0, 10),
          s.admin_note,
        ]
          .map(esc)
          .join(';'),
      ),
    ];

    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zolo-saas-boutiques-${getTodayKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Export CSV SaaS téléchargé !');
  };

  const setupSqlSnippet = `insert into public.saas_admins (email) values ('${userEmail}') on conflict do nothing;`;

  return (
    <div className="saas-shell">
      <header className="saas-topbar">
        <div className="saas-topbar-inner">
          <div className="row-gap-xs" style={{ minWidth: 0 }}>
            <button
              type="button"
              className="btn-saas-back"
              onClick={onClose}
              title="Revenir à l'application boutique"
            >
              <ArrowLeft size={16} />
              <span>Boutique</span>
            </button>
            <div style={{ minWidth: 0 }}>
              <div className="saas-title">
                <Crown size={15} /> Console SaaS Admin
              </div>
              <div className="saas-subtitle">{userEmail}</div>
            </div>
          </div>

          <div className="row-gap-xs">
            <div className="currency-switch">
              <button
                type="button"
                className={`currency-switch-btn ${currency === 'HTG' ? 'active' : ''}`}
                onClick={() => setCurrency('HTG')}
              >
                HTG
              </button>
              <button
                type="button"
                className={`currency-switch-btn ${currency === '$HT' ? 'active' : ''}`}
                onClick={() => setCurrency('$HT')}
              >
                $HT
              </button>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={loadDashboard}
              title="Actualiser"
            >
              <RefreshCw size={15} className={loading ? 'spin' : ''} />
            </button>
          </div>
        </div>
      </header>

      <main className="saas-main">
        {loading && !dashboard ? (
          <div className="card" style={{ textAlign: 'center', padding: 32 }}>
            <RefreshCw size={24} className="spin text-primary" />
            <p className="muted small">Chargement des données globales du SaaS…</p>
          </div>
        ) : errorMsg ? (
          <div className="card stack-sm">
            <div className="row-gap-xs text-danger">
              <ShieldAlert size={20} />
              <strong>Configuration Super-Admin SaaS requise</strong>
            </div>
            <p className="muted small" style={{ margin: 0 }}>
              Message serveur : <code>{errorMsg}</code>
            </p>
            <div className="sub-card stack-xs">
              <p className="small" style={{ margin: 0 }}>
                <strong>1.</strong> Exécute le fichier <code>supabase/schema.sql</code> mis à jour
                dans <strong>Supabase → SQL Editor</strong>.
              </p>
              <p className="small" style={{ margin: 0 }}>
                <strong>2.</strong> Autorise ton compte comme Super-Admin du SaaS avec cette
                requête SQL :
              </p>
              <pre className="saas-sql-box">{setupSqlSnippet}</pre>
              <div className="row-gap-xs">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(setupSqlSnippet);
                      onNotify('Requête SQL copiée !');
                    } catch {
                      onNotify('Copie manuelle requise.');
                    }
                  }}
                >
                  <Copy size={14} /> Copier le SQL
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={loadDashboard}
                >
                  <RefreshCw size={14} /> Réessayer
                </button>
              </div>
            </div>
          </div>
        ) : (
          dashboard && (
            <div className="stack-md">
              {/* Navigation interne Console SaaS */}
              <div className="saas-tabs">
                <button
                  type="button"
                  className={`saas-tab-btn ${tab === 'overview' ? 'active' : ''}`}
                  onClick={() => setTab('overview')}
                >
                  <TrendingUp size={15} /> Vue globale
                </button>
                <button
                  type="button"
                  className={`saas-tab-btn ${tab === 'shops' ? 'active' : ''}`}
                  onClick={() => setTab('shops')}
                >
                  <Store size={15} /> Boutiques ({dashboard.stats.total_shops})
                </button>
                <button
                  type="button"
                  className={`saas-tab-btn ${tab === 'users' ? 'active' : ''}`}
                  onClick={() => setTab('users')}
                >
                  <Users size={15} /> Comptes ({dashboard.stats.total_users})
                </button>
              </div>

              {/* ONGLET 1 : VUE GLOBALE */}
              {tab === 'overview' && (
                <div className="stack-md">
                  <div className="grid-2">
                    <div className="stat-card">
                      <span className="muted tiny">Boutiques clientes</span>
                      <strong className="stat-value text-primary">
                        {dashboard.stats.total_shops}
                      </strong>
                      <span className="muted tiny">
                        {dashboard.stats.active_shops} actives •{' '}
                        {dashboard.stats.paid_shops} payantes •{' '}
                        {dashboard.stats.suspended_shops} suspendues
                      </span>
                    </div>

                    <div className="stat-card">
                      <span className="muted tiny">Utilisateurs inscrits</span>
                      <strong className="stat-value">{dashboard.stats.total_users}</strong>
                      <span className="muted tiny">
                        {dashboard.stats.total_products} produits créés
                      </span>
                    </div>

                    <div className="stat-card">
                      <span className="muted tiny">Volume du jour (toutes boutiques)</span>
                      <strong className="stat-value text-primary">
                        {formatMoney(dashboard.stats.sales_today_htg, currency)}
                      </strong>
                      <span className="muted tiny">
                        = {formatMoney(dashboard.stats.sales_today_htg, otherCurrency)} •{' '}
                        {dashboard.stats.sales_today_count} ventes
                      </span>
                    </div>

                    <div className="stat-card">
                      <span className="muted tiny">CA cumulé clôturé</span>
                      <strong className="stat-value">
                        {formatMoney(dashboard.stats.total_closed_revenue_htg, currency)}
                      </strong>
                      <span className="muted tiny">
                        = {formatMoney(dashboard.stats.total_closed_revenue_htg, otherCurrency)} •{' '}
                        {dashboard.stats.total_closed_days} bilans
                      </span>
                    </div>
                  </div>

                  {/* Répartition Plans & Devises */}
                  <div className="card stack-sm">
                    <div className="row-between">
                      <h2 className="section-title row-gap-xs">
                        <Database size={16} className="text-primary" />
                        <span>Répartition SaaS</span>
                      </h2>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleExportGlobalCsv}
                      >
                        <Download size={14} /> Export CSV
                      </button>
                    </div>

                    <div className="grid-2">
                      <div className="sub-card stack-xs">
                        <span className="tiny muted">Forfaits</span>
                        <div className="row-between small">
                          <span>Gratuit (Free)</span>
                          <strong>{breakdown.plans.free}</strong>
                        </div>
                        <div className="row-between small">
                          <span>Pro</span>
                          <strong>{breakdown.plans.pro}</strong>
                        </div>
                        <div className="row-between small">
                          <span>Business</span>
                          <strong>{breakdown.plans.business}</strong>
                        </div>
                      </div>

                      <div className="sub-card stack-xs">
                        <span className="tiny muted">Devises boutiques</span>
                        <div className="row-between small">
                          <span>Gourdes (HTG)</span>
                          <strong>{breakdown.currencies.HTG}</strong>
                        </div>
                        <div className="row-between small">
                          <span>Dollars HT ($HT)</span>
                          <strong>{breakdown.currencies['$HT']}</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Top boutiques actives */}
                  <div className="card stack-sm">
                    <h2 className="section-title">Top boutiques par volume</h2>
                    {breakdown.topShops.length === 0 ? (
                      <p className="muted small" style={{ margin: 0 }}>
                        Aucune boutique créée pour le moment.
                      </p>
                    ) : (
                      <div className="stack-xs">
                        {breakdown.topShops.map((s, idx) => {
                          const total = s.today_sales_htg + s.closed_revenue_htg;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              className="saas-shop-row"
                              onClick={() => openShopModal(s)}
                            >
                              <span className="admin-rank-num">{idx + 1}</span>
                              <div className="flex-1" style={{ minWidth: 0, textAlign: 'left' }}>
                                <div className="admin-rank-name">{s.name}</div>
                                <div className="tiny muted">
                                  {s.owner_email || 'Propriétaire inconnu'} • {s.members_count}{' '}
                                  membre(s)
                                </div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <strong className="small">{formatMoney(total, currency)}</strong>
                                <div className="tiny muted">{s.plan.toUpperCase()}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ONGLET 2 : BOUTIQUES */}
              {tab === 'shops' && (
                <div className="stack-sm">
                  <div className="search-row">
                    <div className="input-icon-wrap flex-1">
                      <Search size={16} className="input-icon" />
                      <input
                        type="text"
                        className="input with-icon"
                        placeholder="Chercher boutique, code ZOLO, email…"
                        value={shopSearch}
                        onChange={(e) => setShopSearch(e.target.value)}
                      />
                      {shopSearch && (
                        <button
                          type="button"
                          className="input-clear"
                          onClick={() => setShopSearch('')}
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="pill-scroll">
                    {(
                      [
                        { id: 'all', label: `Toutes (${dashboard.shops.length})` },
                        { id: 'active', label: `Actives (${dashboard.stats.active_shops})` },
                        { id: 'paid', label: `Payantes (${dashboard.stats.paid_shops})` },
                        {
                          id: 'suspended',
                          label: `Suspendues (${dashboard.stats.suspended_shops})`,
                        },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`pill ${shopFilter === f.id ? 'active' : ''}`}
                        onClick={() => setShopFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredShops.length === 0 ? (
                    <div className="empty-card">
                      <p className="empty-title">Aucune boutique trouvée</p>
                    </div>
                  ) : (
                    <div className="stack-xs">
                      {filteredShops.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className={`saas-shop-card ${s.status === 'suspended' ? 'suspended' : ''}`}
                          onClick={() => openShopModal(s)}
                        >
                          <div className="row-between">
                            <div className="row-gap-xs" style={{ minWidth: 0 }}>
                              <Building2 size={16} className="text-primary" />
                              <strong className="small">{s.name}</strong>
                              <span className="saas-code-chip">{s.invite_code}</span>
                            </div>
                            <div className="row-gap-xs">
                              <span className={`plan-badge ${s.plan}`}>{s.plan}</span>
                              <span
                                className={`status-pill ${
                                  s.status === 'suspended' ? 'suspended' : 'active'
                                }`}
                              >
                                {s.status === 'suspended' ? 'Suspendue' : 'Active'}
                              </span>
                            </div>
                          </div>

                          <div className="row-between tiny muted">
                            <span>{s.owner_email || 'Email non renseigné'}</span>
                            <span>
                              Devise : <strong>{s.currency}</strong>
                            </span>
                          </div>

                          <div className="row-between tiny">
                            <span className="muted">
                              {s.members_count} membre(s) • {s.products_count} produits • Activité :{' '}
                              {formatShortDate(s.last_activity_at)}
                            </span>
                            <strong className="text-primary">
                              Jour : {formatMoney(s.today_sales_htg, currency)}
                            </strong>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ONGLET 3 : UTILISATEURS */}
              {tab === 'users' && (
                <div className="stack-sm">
                  <div className="input-icon-wrap">
                    <Search size={16} className="input-icon" />
                    <input
                      type="text"
                      className="input with-icon"
                      placeholder="Rechercher un compte par email ou prénom…"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                    />
                    {userSearch && (
                      <button
                        type="button"
                        className="input-clear"
                        onClick={() => setUserSearch('')}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>

                  <div className="stack-xs">
                    {filteredUsers.map((u) => (
                      <div key={u.id} className="card stack-xs" style={{ padding: 12 }}>
                        <div className="row-between">
                          <div style={{ minWidth: 0 }}>
                            <strong className="small">{u.display_name || 'Utilisateur'}</strong>
                            <div className="tiny muted">{u.email}</div>
                          </div>
                          <span
                            className={`status-pill ${u.email_confirmed_at ? 'active' : 'pending'}`}
                          >
                            {u.email_confirmed_at ? 'Vérifié' : 'En attente'}
                          </span>
                        </div>

                        <div className="row-between tiny muted">
                          <span>Inscrit : {formatShortDate(u.created_at)}</span>
                          <span>Dernière co. : {formatDateTime(u.last_sign_in_at)}</span>
                        </div>

                        {u.shops && u.shops.length > 0 && (
                          <div className="saas-user-shops">
                            {u.shops.map((sh) => (
                              <span key={sh.id} className="saas-mini-tag">
                                {sh.name} ({sh.role})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        )}
      </main>

      {/* MODAL GESTION D'UNE BOUTIQUE CLIENTE */}
      {selectedShop && (
        <div className="modal-backdrop" onClick={() => setSelectedShop(null)}>
          <div className="modal-sheet modal-tall" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{selectedShop.name}</h3>
                <span className="muted tiny">
                  {selectedShop.invite_code} • {selectedShop.owner_email || '—'}
                </span>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSelectedShop(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-scroll-body stack-sm">
              <div className="grid-2">
                <div className="sub-card">
                  <span className="tiny muted">Ventes aujourd'hui</span>
                  <div>
                    <strong>{formatMoney(selectedShop.today_sales_htg, currency)}</strong>
                  </div>
                  <span className="tiny muted">
                    {formatMoney(selectedShop.today_sales_htg, otherCurrency)}
                  </span>
                </div>
                <div className="sub-card">
                  <span className="tiny muted">CA clôturé ({selectedShop.closed_days_count} j)</span>
                  <div>
                    <strong>{formatMoney(selectedShop.closed_revenue_htg, currency)}</strong>
                  </div>
                  <span className="tiny muted">
                    {formatMoney(selectedShop.closed_revenue_htg, otherCurrency)}
                  </span>
                </div>
              </div>

              <form onSubmit={handleSaveShop} className="sub-card stack-xs">
                <div className="grid-2">
                  <div>
                    <label className="field-label" htmlFor="saas-shop-plan">
                      Forfait (Plan)
                    </label>
                    <select
                      id="saas-shop-plan"
                      className="input input-sm"
                      value={editPlan}
                      onChange={(e) => setEditPlan(e.target.value as ShopPlan)}
                    >
                      <option value="free">Gratuit (Free)</option>
                      <option value="pro">Pro</option>
                      <option value="business">Business</option>
                    </select>
                  </div>

                  <div>
                    <label className="field-label" htmlFor="saas-shop-status">
                      Statut d'accès
                    </label>
                    <select
                      id="saas-shop-status"
                      className="input input-sm"
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value as ShopStatus)}
                    >
                      <option value="active">Active</option>
                      <option value="suspended">Suspendue</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="field-label" htmlFor="saas-shop-note">
                    Note privée SaaS (paiement MonCash, contact…)
                  </label>
                  <input
                    id="saas-shop-note"
                    type="text"
                    className="input input-sm"
                    placeholder="Ex: Abonnement Pro payé jusqu'au 30/01…"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                  />
                </div>

                <div className="row-gap-xs" style={{ marginTop: 4 }}>
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm flex-1"
                    disabled={savingShop}
                  >
                    {editStatus === 'suspended' ? <Ban size={14} /> : <CheckCircle2 size={14} />}
                    {savingShop ? 'Enregistrement…' : 'Enregistrer'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={savingShop}
                    onClick={handleDeleteShop}
                    title="Supprimer cette boutique"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </form>

              {/* Membres de cette boutique */}
              <div className="stack-xs">
                <span className="field-label">Membres connectés</span>
                {detailsLoading ? (
                  <span className="tiny muted">Chargement…</span>
                ) : shopDetails?.members.length ? (
                  shopDetails.members.map((m) => (
                    <div key={m.user_id} className="admin-member-row">
                      <div>
                        <strong className="small">{m.display_name}</strong>
                        <div className="tiny muted">{m.email || m.user_id}</div>
                      </div>
                      <span className={`role-badge ${m.role}`}>{m.role}</span>
                    </div>
                  ))
                ) : (
                  <span className="tiny muted">Aucun membre.</span>
                )}
              </div>

              {/* Dernières clôtures */}
              {shopDetails && shopDetails.recent_closed_days.length > 0 && (
                <div className="stack-xs">
                  <span className="field-label">Derniers bilans clôturés</span>
                  {shopDetails.recent_closed_days.map((d) => (
                    <div key={d.id} className="admin-audit-row">
                      <span className="small">
                        {d.date_key} {d.closed_by ? `• ${d.closed_by}` : ''}
                      </span>
                      <strong className="small">{formatMoney(d.total_sales, currency)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
