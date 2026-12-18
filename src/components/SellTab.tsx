import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Minus,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CategoryId, CurrencyCode, Product, SaleEntry } from '../types';
import {
  CATEGORIES,
  CATEGORY_MAP,
  formatMoney,
  formatTimeFr,
  getOtherCurrency,
} from '../utils/format';
import { searchProducts } from '../utils/parser';
import { computeSoldByProductId } from '../utils/summary';
import { CategoryIcon } from './CategoryIcon';
import { CurrencyAmountInput } from './CurrencyAmountInput';

interface SellTabProps {
  products: Product[];
  sales: SaleEntry[];
  currency: CurrencyCode;
  onAddProductSale: (
    product: Product,
    quantity: number,
    source: SaleEntry['source'],
    overridePrice?: number,
  ) => void;
  onAddCustomSale: (params: {
    name: string;
    unitPrice: number;
    quantity: number;
    category: CategoryId;
    saveToCatalog: boolean;
  }) => void;
  onRemoveSale: (saleId: string) => void;
  onUpdateSaleQuantity: (saleId: string, qty: number) => void;
  onAddFirstProduct: () => void;
}

export const SellTab: React.FC<SellTabProps> = ({
  products,
  sales,
  currency,
  onAddProductSale,
  onAddCustomSale,
  onRemoveSale,
  onUpdateSaleQuantity,
  onAddFirstProduct,
}) => {
  const otherCurrency = getOtherCurrency(currency);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryId | 'all'>('all');
  const [showJournal, setShowJournal] = useState(false);

  // Modal quantité personnalisée
  const [qtyModalProduct, setQtyModalProduct] = useState<Product | null>(null);
  const [qtyModalValue, setQtyModalValue] = useState('2');
  const [qtyModalPriceHTG, setQtyModalPriceHTG] = useState<number | null>(null);

  // Modal produit ponctuel
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customPriceHTG, setCustomPriceHTG] = useState<number | null>(null);
  const [customQty, setCustomQty] = useState('1');
  const [customCategory, setCustomCategory] = useState<CategoryId>('autres');
  const [customSaveToCatalog, setCustomSaveToCatalog] = useState(true);

  // Flash visuel au clic sur un produit
  const [justTappedId, setJustTappedId] = useState<string | null>(null);

  const soldByProduct = useMemo(() => computeSoldByProductId(sales), [sales]);

  const filteredProducts = useMemo(() => {
    const byCat =
      selectedCategory === 'all'
        ? products
        : products.filter((p) => p.category === selectedCategory);
    return search.trim() ? searchProducts(search, byCat) : byCat;
  }, [products, selectedCategory, search]);

  const handleTapProduct = (product: Product) => {
    onAddProductSale(product, 1, 'tap');
    setJustTappedId(product.id);
    window.setTimeout(() => {
      setJustTappedId((curr) => (curr === product.id ? null : curr));
    }, 260);
  };

  const openQtyModal = (e: React.MouseEvent, product: Product) => {
    e.stopPropagation();
    setQtyModalProduct(product);
    setQtyModalValue('2');
    setQtyModalPriceHTG(product.price);
  };

  const confirmQtyModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!qtyModalProduct) return;
    const qty = Math.max(1, parseInt(qtyModalValue, 10) || 1);
    onAddProductSale(
      qtyModalProduct,
      qty,
      'tap',
      qtyModalPriceHTG !== null && qtyModalPriceHTG > 0 ? qtyModalPriceHTG : undefined,
    );
    setQtyModalProduct(null);
  };

  const confirmCustomSale = (e: React.FormEvent) => {
    e.preventDefault();
    const price = customPriceHTG ?? 0;
    const qty = Math.max(1, parseInt(customQty, 10) || 1);
    if (!customName.trim() || price <= 0) return;

    onAddCustomSale({
      name: customName.trim(),
      unitPrice: price,
      quantity: qty,
      category: customCategory,
      saveToCatalog: customSaveToCatalog,
    });
    setCustomName('');
    setCustomPriceHTG(null);
    setCustomQty('1');
    setShowCustomModal(false);
  };

  return (
    <div className="stack-md">
      {products.length === 0 ? (
        <div className="empty-card empty-welcome">
          <div className="empty-icon-circle">
            <PackagePlus size={26} />
          </div>
          <p className="empty-title">Ta boutique est prête !</p>
          <p className="muted small" style={{ maxWidth: 320, margin: 0 }}>
            Ajoute tes propres produits avec leurs prix en Gourdes (HTG) ou en Dollars HT ($HT)
            pour commencer à enregistrer tes ventes en 1 clic.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            style={{ marginTop: 6 }}
            onClick={onAddFirstProduct}
          >
            <Plus size={17} /> Ajouter mon premier produit
          </button>
        </div>
      ) : (
        <>
          {/* Barre de recherche + Produit ponctuel */}
          <div className="search-row">
            <div className="input-icon-wrap flex-1">
              <Search size={17} className="input-icon" />
              <input
                type="text"
                className="input with-icon"
                placeholder="Chercher un produit…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="input-clear"
                  onClick={() => setSearch('')}
                  aria-label="Effacer"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-icon-text"
              onClick={() => setShowCustomModal(true)}
            >
              <Plus size={17} />
              <span>Autre</span>
            </button>
          </div>

          {/* Filtres catégories */}
          <div className="pill-scroll">
            <button
              type="button"
              className={`pill ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              Tout ({products.length})
            </button>
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`pill ${selectedCategory === cat.id ? 'active' : ''}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                <CategoryIcon category={cat.id} size={14} />
                <span>{cat.shortLabel}</span>
              </button>
            ))}
          </div>

          {/* Grille 1-Clic */}
          {filteredProducts.length === 0 ? (
            <div className="empty-card">
              <p className="empty-title">Aucun produit trouvé</p>
              <p className="muted">
                Ajoute ce produit pour l'enregistrer dans ta boutique.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setCustomName(search.trim());
                  setShowCustomModal(true);
                }}
              >
                <Plus size={16} /> Ajouter « {search.trim() || 'un produit'} »
              </button>
            </div>
          ) : (
            <div className="product-grid">
              {filteredProducts.map((product) => {
                const cat = CATEGORY_MAP[product.category];
                const soldToday = soldByProduct[product.id] || 0;
                const remaining =
                  product.openingStock !== null
                    ? product.openingStock + product.restockedToday - soldToday
                    : null;
                const isLow =
                  remaining !== null && remaining <= product.lowStockThreshold && remaining > 0;
                const isOut = remaining !== null && remaining <= 0;

                return (
                  <div
                    key={product.id}
                    role="button"
                    tabIndex={0}
                    className={`product-card ${justTappedId === product.id ? 'tapped' : ''}`}
                    onClick={() => handleTapProduct(product)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleTapProduct(product);
                      }
                    }}
                  >
                    <div className="product-card-top">
                      <span
                        className="cat-chip"
                        style={{ backgroundColor: cat.bg, color: cat.color }}
                      >
                        <CategoryIcon category={product.category} size={16} />
                      </span>
                      <div className="product-card-actions">
                        {soldToday > 0 && (
                          <span className="sold-badge" title="Vendus aujourd'hui">
                            ×{soldToday}
                          </span>
                        )}
                        <button
                          type="button"
                          className="qty-trigger-btn"
                          onClick={(e) => openQtyModal(e, product)}
                          title="Saisir plusieurs unités"
                        >
                          +N
                        </button>
                      </div>
                    </div>

                    <div className="product-name">{product.name}</div>

                    <div className="product-card-bottom">
                      <div className="product-price-wrap">
                        <span className="product-price">
                          {formatMoney(product.price, currency)}
                        </span>
                        <span className="product-price-alt">
                          {formatMoney(product.price, otherCurrency)}
                        </span>
                      </div>
                      {remaining !== null && (
                        <span
                          className={`stock-mini ${
                            isOut ? 'danger' : isLow ? 'warn' : ''
                          }`}
                        >
                          Reste {remaining}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Journal chronologique des dernières ventes (dépliable) */}
      <div className="card">
        <button
          type="button"
          className="collapse-header"
          onClick={() => setShowJournal((v) => !v)}
        >
          <div>
            <strong>Journal du jour</strong>
            <span className="muted small">
              {' '}
              — {sales.length} saisie{sales.length > 1 ? 's' : ''} enregistrée
              {sales.length > 1 ? 's' : ''}
            </span>
          </div>
          {showJournal ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showJournal && (
          <div className="journal-list">
            {sales.length === 0 ? (
              <p className="muted small" style={{ paddingTop: 8 }}>
                Aucune vente saisie pour le moment.
              </p>
            ) : (
              sales.map((sale) => (
                <div key={sale.id} className="journal-row">
                    <div className="journal-info">
                      <div className="journal-name">{sale.productName}</div>
                      <div className="muted tiny">
                        {formatTimeFr(sale.timestamp)} • {formatMoney(sale.unitPrice, currency)} / u
                        {sale.soldBy ? ` • Par ${sale.soldBy}` : ''}
                      </div>
                    </div>
                    <div className="journal-controls">
                      <div className="stepper">
                        <button
                          type="button"
                          onClick={() => onUpdateSaleQuantity(sale.id, sale.quantity - 1)}
                          aria-label="Diminuer"
                        >
                          <Minus size={13} />
                        </button>
                        <span>{sale.quantity}</span>
                        <button
                          type="button"
                          onClick={() => onUpdateSaleQuantity(sale.id, sale.quantity + 1)}
                          aria-label="Augmenter"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                      <strong className="journal-total">
                        {formatMoney(sale.quantity * sale.unitPrice, currency, false)}
                      </strong>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => onRemoveSale(sale.id)}
                      aria-label="Supprimer cette ligne"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Modal Quantité multiple */}
      {qtyModalProduct && (
        <div className="modal-backdrop" onClick={() => setQtyModalProduct(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{qtyModalProduct.name}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setQtyModalProduct(null)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={confirmQtyModal} className="stack-sm">
              <div>
                <span className="field-label">Quantité rapide</span>
                <div className="quick-qty-grid">
                  {[2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`quick-qty-btn ${qtyModalValue === String(n) ? 'active' : ''}`}
                      onClick={() => setQtyModalValue(String(n))}
                    >
                      ×{n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid-2">
                <div>
                  <label className="field-label" htmlFor="modal-qty">
                    Quantité
                  </label>
                  <input
                    id="modal-qty"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    className="input"
                    value={qtyModalValue}
                    onChange={(e) => setQtyModalValue(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="modal-price">
                    Prix unitaire
                  </label>
                  <CurrencyAmountInput
                    id="modal-price"
                    valueHTG={qtyModalPriceHTG}
                    onChangeHTG={setQtyModalPriceHTG}
                    defaultCurrency={currency}
                    min={0}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-full btn-lg">
                Ajouter {Math.max(1, parseInt(qtyModalValue, 10) || 1)} ×{' '}
                {formatMoney(
                  Math.max(1, parseInt(qtyModalValue, 10) || 1) *
                    (qtyModalPriceHTG !== null && qtyModalPriceHTG > 0
                      ? qtyModalPriceHTG
                      : qtyModalProduct.price),
                  currency,
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Produit ponctuel */}
      {showCustomModal && (
        <div className="modal-backdrop" onClick={() => setShowCustomModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Vente rapide (hors catalogue)</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowCustomModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={confirmCustomSale} className="stack-sm">
              <div>
                <label className="field-label" htmlFor="custom-name">
                  Nom du produit
                </label>
                <input
                  id="custom-name"
                  type="text"
                  className="input"
                  placeholder="Ex: Jus Passion, Beurre, Café…"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="grid-2">
                <div>
                  <label className="field-label" htmlFor="custom-price">
                    Prix unitaire
                  </label>
                  <CurrencyAmountInput
                    id="custom-price"
                    valueHTG={customPriceHTG}
                    onChangeHTG={setCustomPriceHTG}
                    defaultCurrency={currency}
                    min={0}
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="custom-qty">
                    Quantité
                  </label>
                  <input
                    id="custom-qty"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    className="input"
                    value={customQty}
                    onChange={(e) => setCustomQty(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="custom-cat">
                  Catégorie
                </label>
                <select
                  id="custom-cat"
                  className="input"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as CategoryId)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={customSaveToCatalog}
                  onChange={(e) => setCustomSaveToCatalog(e.target.checked)}
                />
                <span>Enregistrer aussi dans mon catalogue pour demain</span>
              </label>

              <button type="submit" className="btn btn-primary btn-full btn-lg">
                Enregistrer la vente
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
