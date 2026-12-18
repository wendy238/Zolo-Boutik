import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Crown,
  Download,
  KeyRound,
  Lock,
  Package,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Unlock,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import type {
  ClosedDayRecord,
  CurrentDayState,
  Product,
  ProductSummaryRow,
  ShopInfo,
  ShopMemberInfo,
  ShopMemberRole,
  ShopSettings,
} from '../types';
import {
  convertFromHTG,
  formatDateFr,
  formatMoney,
  getOtherCurrency,
  normalizeCurrency,
} from '../utils/format';
import { computeDayTotals, computeSoldByProductId } from '../utils/summary';

type PeriodFilter = 'today' | '7d' | '30d' | 'all';

interface AdminTabProps {
  currentUserId: string | null;
  activeShop: ShopInfo | null;
  members: ShopMemberInfo[];
  currentUserRole: ShopMemberRole;
  currentDay: CurrentDayState;
  products: Product[];
  summaryRows: ProductSummaryRow[];
  history: ClosedDayRecord[];
  settings: ShopSettings;
  onUpdateSettings: (patch: Partial<ShopSettings>) => void;
  onUpdateMemberRole: (
    shopId: string,
    userId: string,
    role: ShopMemberRole,
  ) => Promise<{ error: string | null }>;
  onRemoveMember: (shopId: string, userId: string) => Promise<{ error: string | null }>;
  onRegenerateInviteCode: (shopId: string) => Promise<{ code: string | null; error: string | null }>;
  onRefreshMembers: () => void;
  onGoToStock: () => void;
  onNotify: (msg: string) => void;
}

function daysAgoKey(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const AdminTab: React.FC<AdminTabProps> = ({
  currentUserId,
  activeShop,
  members,
  currentUserRole,
  currentDay,
  products,
  summaryRows,
  history,
  settings,
  onUpdateSettings,
  onUpdateMemberRole,
  onRemoveMember,
  onRegenerateInviteCode,
  onRefreshMembers,
  onGoToStock,
  onNotify,
}) => {
  const currency = normalizeCurrency(settings.currency);
  const otherCurrency = getOtherCurrency(currency);

  const hasPin = Boolean(settings.adminPin && settings.adminPin.trim().length >= 4);
  const [unlocked, setUnlocked] = useState<boolean>(() => !hasPin);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [showPinConfig, setShowPinConfig] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');

  const [period, setPeriod] = useState<PeriodFilter>('7d');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [teamError, setTeamError] = useState<string | null>(null);

  const todayTotals = useMemo(
    () => computeDayTotals(currentDay, summaryRows),
    [currentDay, summaryRows],
  );

  // Filtrer l'historique selon la période sélectionnée
  const filteredHistory = useMemo(() => {
    if (period === 'today') return [];
    if (period === 'all') return history;
    const cutoff = daysAgoKey(period === '7d' ? 6 : 29);
    return history.filter((rec) => rec.dateKey >= cutoff);
  }, [history, period]);

  // Agrégats KPI sur la période (journée en cours + historique filtré)
  const kpis = useMemo(() => {
    const histSales = filteredHistory.reduce((s, r) => s + r.totalSales, 0);
    const histItems = filteredHistory.reduce((s, r) => s + r.totalItems, 0);
    const histExpenses = filteredHistory.reduce((s, r) => s + r.totalExpenses, 0);
    const histDiffs = filteredHistory.filter((r) => r.cashDifference !== null);
    const histDiffSum = histDiffs.reduce((s, r) => s + (r.cashDifference || 0), 0);

    const totalRevenue = todayTotals.totalSales + histSales;
    const totalItems = todayTotals.totalItems + histItems;
    const totalExpenses = todayTotals.totalExpenses + histExpenses;
    const totalDiff =
      histDiffSum + (todayTotals.cashDifference !== null ? todayTotals.cashDifference : 0);
    const daysCount = (currentDay.sales.length > 0 ? 1 : 0) + filteredHistory.length;

    return {
      totalRevenue,
      totalItems,
      totalExpenses,
      totalDiff,
      hasDiffData: histDiffs.length > 0 || todayTotals.cashDifference !== null,
      daysCount,
      avgPerDay: daysCount > 0 ? totalRevenue / daysCount : 0,
    };
  }, [filteredHistory, todayTotals, currentDay.sales.length]);

  // Performance par vendeuse (journée en cours)
  const sellerStats = useMemo(() => {
    const map = new Map<
      string,
      { seller: string; totalAmount: number; totalItems: number; salesCount: number }
    >();
    for (const sale of currentDay.sales) {
      const seller = sale.soldBy?.trim() || 'Non précisé';
      const existing = map.get(seller);
      const lineTotal = sale.quantity * sale.unitPrice;
      if (existing) {
        existing.totalAmount += lineTotal;
        existing.totalItems += sale.quantity;
        existing.salesCount += 1;
      } else {
        map.set(seller, {
          seller,
          totalAmount: lineTotal,
          totalItems: sale.quantity,
          salesCount: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalAmount - a.totalAmount);
  }, [currentDay.sales]);

  // Top produits sur la période
  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; amount: number }>();
    const addRow = (row: ProductSummaryRow) => {
      const key = row.productId || row.productName.toLowerCase();
      const curr = map.get(key);
      if (curr) {
        curr.qty += row.totalQuantity;
        curr.amount += row.totalAmount;
      } else {
        map.set(key, {
          name: row.productName,
          qty: row.totalQuantity,
          amount: row.totalAmount,
        });
      }
    };
    summaryRows.forEach(addRow);
    filteredHistory.forEach((rec) => rec.summaryRows.forEach(addRow));
    return Array.from(map.values())
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [summaryRows, filteredHistory]);

  // Alertes stock (ruptures + stocks bas)
  const stockAlerts = useMemo(() => {
    const sold = computeSoldByProductId(currentDay.sales);
    return products
      .filter((p) => p.openingStock !== null)
      .map((p) => {
        const remaining = (p.openingStock || 0) + p.restockedToday - (sold[p.id] || 0);
        return { product: p, remaining };
      })
      .filter((item) => item.remaining <= item.product.lowStockThreshold)
      .sort((a, b) => a.remaining - b.remaining);
  }, [products, currentDay.sales]);

  // Export CSV (compatible Excel) avec HTG et $HT
  const handleExportCsv = () => {
    const headers = [
      'Date',
      'Statut',
      'Boutique',
      'Vendeuse',
      'Articles',
      'Ventes (HTG)',
      'Ventes ($HT)',
      'Depenses (HTG)',
      'Depenses ($HT)',
      'Caisse attendue (HTG)',
      'Caisse comptee (HTG)',
      'Ecart (HTG)',
      'Ecart ($HT)',
      'Note',
    ];

    const escapeCsv = (val: string | number | null | undefined) => {
      if (val === null || val === undefined) return '';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows: string[][] = [];
    if (currentDay.sales.length > 0 || currentDay.expenses.length > 0) {
      rows.push([
        currentDay.dateKey,
        'En cours',
        settings.shopName,
        settings.sellerName,
        String(todayTotals.totalItems),
        String(Math.round(todayTotals.totalSales * 100) / 100),
        String(Math.round(convertFromHTG(todayTotals.totalSales, '$HT') * 100) / 100),
        String(Math.round(todayTotals.totalExpenses * 100) / 100),
        String(Math.round(convertFromHTG(todayTotals.totalExpenses, '$HT') * 100) / 100),
        String(Math.round(todayTotals.expectedCash * 100) / 100),
        currentDay.countedCash !== null ? String(currentDay.countedCash) : '',
        todayTotals.cashDifference !== null ? String(todayTotals.cashDifference) : '',
        todayTotals.cashDifference !== null
          ? String(Math.round(convertFromHTG(todayTotals.cashDifference, '$HT') * 100) / 100)
          : '',
        currentDay.note,
      ]);
    }

    for (const rec of history) {
      rows.push([
        rec.dateKey,
        'Cloturee',
        rec.shopName,
        rec.sellerName,
        String(rec.totalItems),
        String(Math.round(rec.totalSales * 100) / 100),
        String(Math.round(convertFromHTG(rec.totalSales, '$HT') * 100) / 100),
        String(Math.round(rec.totalExpenses * 100) / 100),
        String(Math.round(convertFromHTG(rec.totalExpenses, '$HT') * 100) / 100),
        String(Math.round(rec.expectedCash * 100) / 100),
        rec.countedCash !== null ? String(rec.countedCash) : '',
        rec.cashDifference !== null ? String(rec.cashDifference) : '',
        rec.cashDifference !== null
          ? String(Math.round(convertFromHTG(rec.cashDifference, '$HT') * 100) / 100)
          : '',
        rec.note,
      ]);
    }

    const csv =
      '\uFEFF' +
      [headers.map(escapeCsv).join(';'), ...rows.map((r) => r.map(escapeCsv).join(';'))].join(
        '\n',
      );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zolo-boutik-admin-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Rapport CSV (HTG & $HT) téléchargé !');
  };

  // Déverrouillage PIN si activé
  if (hasPin && !unlocked) {
    return (
      <div className="card stack-sm admin-lock-card">
        <div className="admin-lock-icon">
          <Lock size={24} />
        </div>
        <h2 className="section-title" style={{ textAlign: 'center' }}>
          Espace Admin / Patron verrouillé
        </h2>
        <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>
          Entre le code PIN Patron à 4 chiffres pour accéder aux statistiques et à la gestion de
          l'équipe.
        </p>

        {pinError && <div className="alert-box danger">{pinError}</div>}

        <form
          className="stack-xs"
          onSubmit={(e) => {
            e.preventDefault();
            if (pinInput.trim() === settings.adminPin?.trim()) {
              setUnlocked(true);
              setPinInput('');
              setPinError(null);
            } else {
              setPinError('Code PIN incorrect.');
            }
          }}
        >
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            className="input input-lg admin-pin-input"
            placeholder="••••"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            autoFocus
            required
          />
          <button type="submit" className="btn btn-primary btn-full btn-lg">
            <Unlock size={16} /> Déverrouiller Admin
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="stack-md">
      {/* En-tête Admin & sélecteur de période */}
      <div className="admin-hero-card">
        <div className="row-between">
          <div className="row-gap-xs">
            <span className="admin-badge-icon">
              <ShieldCheck size={18} />
            </span>
            <div>
              <div className="admin-hero-title">Tableau de bord Admin</div>
              <div className="admin-hero-sub">
                {activeShop?.name || settings.shopName} •{' '}
                {currentUserRole === 'owner' ? 'Propriétaire' : 'Administrateur'}
              </div>
            </div>
          </div>

          <div className="row-gap-xs">
            {hasPin && (
              <button
                type="button"
                className="btn-admin-pill"
                onClick={() => setUnlocked(false)}
                title="Verrouiller l'espace Admin"
              >
                <Lock size={13} /> Verrouiller
              </button>
            )}
            <button
              type="button"
              className="btn-admin-pill"
              onClick={handleExportCsv}
              title="Exporter en CSV pour Excel"
            >
              <Download size={13} /> CSV
            </button>
          </div>
        </div>

        <div className="admin-period-tabs" role="tablist" aria-label="Période d'analyse">
          {(
            [
              { id: 'today', label: "Aujourd'hui" },
              { id: '7d', label: '7 jours' },
              { id: '30d', label: '30 jours' },
              { id: 'all', label: 'Tout' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              className={`admin-period-btn ${period === item.id ? 'active' : ''}`}
              onClick={() => setPeriod(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs en double devise (HTG & $HT) */}
      <div className="grid-2">
        <div className="stat-card">
          <span className="muted tiny">Chiffre d'affaires</span>
          <strong className="stat-value text-primary">
            {formatMoney(kpis.totalRevenue, currency)}
          </strong>
          <span className="muted tiny">= {formatMoney(kpis.totalRevenue, otherCurrency)}</span>
        </div>

        <div className="stat-card">
          <span className="muted tiny">Volume & Moyenne</span>
          <strong className="stat-value">{kpis.totalItems} articles</strong>
          <span className="muted tiny">
            Moy. {formatMoney(kpis.avgPerDay, currency)} / jour
          </span>
        </div>

        <div className="stat-card">
          <span className="muted tiny">Sorties / Dépenses</span>
          <strong className="stat-value text-danger">
            {formatMoney(kpis.totalExpenses, currency)}
          </strong>
          <span className="muted tiny">= {formatMoney(kpis.totalExpenses, otherCurrency)}</span>
        </div>

        <div className="stat-card">
          <span className="muted tiny">Écart de caisse cumulé</span>
          <strong
            className={`stat-value ${
              !kpis.hasDiffData || Math.abs(kpis.totalDiff) < 0.01
                ? 'text-primary'
                : kpis.totalDiff < 0
                  ? 'text-danger'
                  : 'text-warn'
            }`}
          >
            {!kpis.hasDiffData
              ? '—'
              : Math.abs(kpis.totalDiff) < 0.01
                ? `0 ${currency}`
                : `${kpis.totalDiff > 0 ? '+' : ''}${formatMoney(kpis.totalDiff, currency)}`}
          </strong>
          <span className="muted tiny">
            {kpis.hasDiffData
              ? `= ${formatMoney(kpis.totalDiff, otherCurrency)}`
              : 'Aucune caisse comptée'}
          </span>
        </div>
      </div>

      {/* Ventes du jour par vendeuse */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <UserCheck size={17} className="text-primary" />
            <span>Ventes par vendeuse (Aujourd'hui)</span>
          </h2>
          <span className="muted tiny">{currentDay.sales.length} saisies</span>
        </div>

        {sellerStats.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Aucune vente enregistrée aujourd'hui pour le moment.
          </p>
        ) : (
          <div className="stack-xs">
            {sellerStats.map((s) => {
              const pct =
                todayTotals.totalSales > 0
                  ? Math.round((s.totalAmount / todayTotals.totalSales) * 100)
                  : 0;
              return (
                <div key={s.seller} className="admin-seller-row">
                  <div className="row-between small">
                    <strong>{s.seller}</strong>
                    <span>
                      <strong>{formatMoney(s.totalAmount, currency)}</strong>{' '}
                      <span className="muted tiny">
                        ({formatMoney(s.totalAmount, otherCurrency)})
                      </span>
                    </span>
                  </div>
                  <div className="admin-bar-track">
                    <div className="admin-bar-fill" style={{ width: `${Math.max(4, pct)}%` }} />
                  </div>
                  <div className="row-between tiny muted">
                    <span>
                      {s.totalItems} articles • {s.salesCount} ventes
                    </span>
                    <span>{pct}% du jour</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Top Produits & Alertes Stock */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <TrendingUp size={17} className="text-primary" />
            <span>Top produits vendus</span>
          </h2>
          <Award size={16} className="muted" />
        </div>

        {topProducts.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Pas encore de ventes sur cette période.
          </p>
        ) : (
          <div className="stack-xs">
            {topProducts.map((item, idx) => (
              <div key={item.name} className="admin-rank-row">
                <span className="admin-rank-num">{idx + 1}</span>
                <div className="flex-1" style={{ minWidth: 0 }}>
                  <div className="admin-rank-name">{item.name}</div>
                  <div className="tiny muted">{item.qty} unités vendues</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong className="small">{formatMoney(item.amount, currency)}</strong>
                  <div className="tiny muted">{formatMoney(item.amount, otherCurrency)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Alertes Stock bas / Rupture */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <AlertTriangle
              size={17}
              className={stockAlerts.length > 0 ? 'text-warn' : 'text-primary'}
            />
            <span>Alertes Stock ({stockAlerts.length})</span>
          </h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onGoToStock}>
            <Package size={14} /> Voir stock
          </button>
        </div>

        {stockAlerts.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Tous les produits suivis ont un niveau de stock suffisant.
          </p>
        ) : (
          <div className="stack-xs">
            {stockAlerts.slice(0, 8).map(({ product, remaining }) => (
              <div key={product.id} className="admin-stock-alert-row">
                <span className="small">
                  <strong>{product.name}</strong>
                </span>
                <span className={`stock-pill ${remaining <= 0 ? 'danger' : 'warn'}`}>
                  {remaining <= 0 ? 'Rupture (0)' : `Reste ${remaining}`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Contrôle des caisses clôturées */}
      {history.length > 0 && (
        <div className="card stack-sm">
          <h2 className="section-title">Derniers bilans de caisse</h2>
          <div className="stack-xs">
            {history.slice(0, 5).map((rec) => (
              <div key={rec.id} className="admin-audit-row">
                <div>
                  <strong className="small">{formatDateFr(rec.dateKey)}</strong>
                  <div className="tiny muted">
                    {rec.sellerName ? `Par ${rec.sellerName} • ` : ''}
                    {formatMoney(rec.totalSales, currency)} ({formatMoney(rec.totalSales, otherCurrency)})
                  </div>
                </div>
                <span
                  className={`stock-pill ${
                    rec.cashDifference === null
                      ? ''
                      : Math.abs(rec.cashDifference) < 0.01
                        ? 'ok'
                        : rec.cashDifference < 0
                          ? 'danger'
                          : 'warn'
                  }`}
                >
                  {rec.cashDifference === null
                    ? 'Non compté'
                    : Math.abs(rec.cashDifference) < 0.01
                      ? 'Exact'
                      : rec.cashDifference < 0
                        ? `-${formatMoney(Math.abs(rec.cashDifference), currency)}`
                        : `+${formatMoney(rec.cashDifference, currency)}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Gestion de l'équipe & Code boutique */}
      <div className="card stack-sm">
        <div className="row-between">
          <h2 className="section-title row-gap-xs">
            <Users size={17} className="text-primary" />
            <span>Gestion de l'équipe ({members.length})</span>
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={() => {
              onRefreshMembers();
              onNotify('Liste des membres actualisée.');
            }}
            title="Actualiser les membres"
          >
            <RefreshCw size={15} />
          </button>
        </div>

        {teamError && <div className="alert-box danger">{teamError}</div>}

        {activeShop && (
          <div className="sub-card row-between">
            <div>
              <span className="tiny muted">Code d'accès boutique</span>
              <div className="invite-code-value" style={{ fontSize: 17 }}>
                {activeShop.inviteCode}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busyAction === 'regen'}
              onClick={async () => {
                if (
                  !window.confirm(
                    "Générer un nouveau code boutique ? L'ancien code ne fonctionnera plus pour les nouvelles connexions.",
                  )
                ) {
                  return;
                }
                setTeamError(null);
                setBusyAction('regen');
                const res = await onRegenerateInviteCode(activeShop.id);
                setBusyAction(null);
                if (res.error) setTeamError(res.error);
                else if (res.code) onNotify(`Nouveau code généré : ${res.code}`);
              }}
            >
              <KeyRound size={14} />{' '}
              {busyAction === 'regen' ? 'En cours…' : 'Changer le code'}
            </button>
          </div>
        )}

        <div className="stack-xs">
          {members.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              Aucun membre chargé. Vérifie ta connexion internet pour synchroniser l'équipe.
            </p>
          ) : (
            members.map((m) => {
              const isSelf = m.userId === currentUserId;
              const isOwner = m.role === 'owner';
              const isMemberAdmin = m.role === 'admin';
              const canModify = Boolean(activeShop) && !isSelf && !isOwner;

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
                        {isOwner ? 'Propriétaire' : isMemberAdmin ? 'Admin' : 'Vendeuse'}
                      </span>
                    </div>
                  </div>

                  {canModify && activeShop && (
                    <div className="row-gap-xs">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyAction === m.userId}
                        onClick={async () => {
                          setTeamError(null);
                          setBusyAction(m.userId);
                          const nextRole: ShopMemberRole = isMemberAdmin ? 'member' : 'admin';
                          const res = await onUpdateMemberRole(
                            activeShop.id,
                            m.userId,
                            nextRole,
                          );
                          setBusyAction(null);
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
                        disabled={busyAction === m.userId}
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
                          setBusyAction(m.userId);
                          const res = await onRemoveMember(activeShop.id, m.userId);
                          setBusyAction(null);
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
      </div>

      {/* Sécurité Code PIN Admin */}
      <div className="card stack-sm">
        <div className="row-between">
          <div>
            <h2 className="section-title row-gap-xs">
              <Lock size={16} className="text-primary" />
              <span>Code PIN Patron (cet appareil)</span>
            </h2>
            <span className="tiny muted">
              {hasPin
                ? 'Actif — verrouille l’onglet Admin sur ce téléphone.'
                : 'Désactivé — protège l’accès Admin avec un code à 4 chiffres.'}
            </span>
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
            className="sub-card stack-xs"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = newPinInput.trim();
              if (clean.length < 4) return;
              onUpdateSettings({ adminPin: clean });
              setShowPinConfig(false);
              setNewPinInput('');
              onNotify('Code PIN Admin enregistré !');
            }}
          >
            <label className="field-label" htmlFor="admin-new-pin">
              Nouveau code PIN (4 à 6 chiffres)
            </label>
            <div className="row-gap-xs">
              <input
                id="admin-new-pin"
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
                Enregistrer
              </button>
              {hasPin && (
                <button
                  type="button"
                  className="btn btn-danger-outline btn-sm"
                  onClick={() => {
                    onUpdateSettings({ adminPin: '' });
                    setShowPinConfig(false);
                    onNotify('Code PIN Admin désactivé.');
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
  );
};
