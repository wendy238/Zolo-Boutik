import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  PackagePlus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { CategoryId, Product, SaleEntry } from '../types';
import { CATEGORIES, CATEGORY_MAP, formatHTG } from '../utils/format';
import { searchProducts } from '../utils/parser';
import { computeSoldByProductId } from '../utils/summary';
import { CategoryIcon } from './CategoryIcon';

interface StockTabProps {
  products: Product[];
  sales: SaleEntry[];
  onAddProduct: (input: {
    name: string;
    aliases: string[];
    category: CategoryId;
    price: number;
    openingStock: number | null;
    lowStockThreshold: number;
  }) => void;
  onUpdateProduct: (
    id: string,
    patch: Partial<
      Pick<
        Product,
        'name' | 'aliases' | 'category' | 'price' | 'openingStock' | 'lowStockThreshold'
      >
    >,
  ) => void;
  onRestockProduct: (id: string, qty: number) => void;
  onDeleteProduct: (id: string) => void;
  onClearCatalog: () => void;
  onRestoreDefaultCatalog: () => void;
  onNotify: (msg: string) => void;
}

export const StockTab: React.FC<StockTabProps> = ({
  products,
  sales,
  onAddProduct,
  onUpdateProduct,
  onRestockProduct,
  onDeleteProduct,
  onClearCatalog,
  onRestoreDefaultCatalog,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'low'>('all');

  // Modal ajout / édition produit
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showProductModal, setShowProductModal] = useState(false);
  const [name, setName] = useState('');
  const [aliases, setAliases] = useState('');
  const [category, setCategory] = useState<CategoryId>('boissons');
  const [price, setPrice] = useState('');
  const [trackStock, setTrackStock] = useState(true);
  const [openingStock, setOpeningStock] = useState('20');
  const [lowThreshold, setLowThreshold] = useState('5');

  // Modal réapprovisionnement rapide
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [restockQty, setRestockQty] = useState('12');

  const soldByProduct = useMemo(() => computeSoldByProductId(sales), [sales]);

  const lowStockCount = useMemo(() => {
    return products.filter((p) => {
      if (p.openingStock === null) return false;
      const sold = soldByProduct[p.id] || 0;
      const rem = p.openingStock + p.restockedToday - sold;
      return rem <= p.lowStockThreshold;
    }).length;
  }, [products, soldByProduct]);

  const filteredProducts = useMemo(() => {
    let list = search.trim() ? searchProducts(search, products) : products;
    if (filterMode === 'low') {
      list = list.filter((p) => {
        if (p.openingStock === null) return false;
        const sold = soldByProduct[p.id] || 0;
        return p.openingStock + p.restockedToday - sold <= p.lowStockThreshold;
      });
    }
    return [...list].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  }, [products, search, filterMode, soldByProduct]);

  const openNewProduct = () => {
    setEditingProduct(null);
    setName('');
    setAliases('');
    setCategory('boissons');
    setPrice('');
    setTrackStock(true);
    setOpeningStock('20');
    setLowThreshold('5');
    setShowProductModal(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setAliases(p.aliases.join(', '));
    setCategory(p.category);
    setPrice(String(p.price));
    setTrackStock(p.openingStock !== null);
    setOpeningStock(p.openingStock !== null ? String(p.openingStock) : '20');
    setLowThreshold(String(p.lowStockThreshold));
    setShowProductModal(true);
  };

  const handleSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = parseFloat(price);
    if (!name.trim() || Number.isNaN(numPrice) || numPrice < 0) return;

    const aliasList = aliases
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean);
    const parsedStock = trackStock ? Math.max(0, parseInt(openingStock, 10) || 0) : null;
    const parsedThreshold = Math.max(0, parseInt(lowThreshold, 10) || 5);

    if (editingProduct) {
      onUpdateProduct(editingProduct.id, {
        name: name.trim(),
        aliases: aliasList,
        category,
        price: numPrice,
        openingStock: parsedStock,
        lowStockThreshold: parsedThreshold,
      });
      onNotify(`« ${name.trim()} » mis à jour.`);
    } else {
      onAddProduct({
        name: name.trim(),
        aliases: aliasList,
        category,
        price: numPrice,
        openingStock: parsedStock,
        lowStockThreshold: parsedThreshold,
      });
      onNotify(`« ${name.trim()} » ajouté au catalogue.`);
    }
    setShowProductModal(false);
  };

  const handleConfirmRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;
    const qty = parseInt(restockQty, 10);
    if (Number.isNaN(qty) || qty <= 0) return;
    onRestockProduct(restockTarget.id, qty);
    onNotify(`+${qty} ajouté au stock de ${restockTarget.name}.`);
    setRestockTarget(null);
  };

  return (
    <div className="stack-md">
      {/* Recherche + Nouveau produit */}
      <div className="search-row">
        <div className="input-icon-wrap flex-1">
          <Search size={17} className="input-icon" />
          <input
            type="text"
            className="input with-icon"
            placeholder="Rechercher dans le catalogue…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="input-clear"
              onClick={() => setSearch('')}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <button type="button" className="btn btn-primary btn-icon-text" onClick={openNewProduct}>
          <Plus size={17} />
          <span>Produit</span>
        </button>
      </div>

      {/* Filtres */}
      <div className="row-between">
        <div className="row-gap-xs">
          <button
            type="button"
            className={`pill ${filterMode === 'all' ? 'active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            Tous ({products.length})
          </button>
          <button
            type="button"
            className={`pill ${filterMode === 'low' ? 'active' : ''} ${
              lowStockCount > 0 ? 'pill-warn' : ''
            }`}
            onClick={() => setFilterMode('low')}
          >
            <AlertCircle size={13} /> Stock bas ({lowStockCount})
          </button>
        </div>
      </div>

      {/* Liste des produits */}
      {filteredProducts.length === 0 ? (
        <div className="empty-card">
          <p className="empty-title">
            {filterMode === 'low' ? 'Aucun produit en stock bas !' : 'Catalogue vide'}
          </p>
          <p className="muted">
            {filterMode === 'low'
              ? 'Tous tes articles suivis ont encore du stock disponible.'
              : 'Ajoute les produits de la boutique avec leurs prix en HTG.'}
          </p>
          {filterMode === 'all' && (
            <div className="row-gap" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={openNewProduct}>
                <Plus size={16} /> Ajouter un produit
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onRestoreDefaultCatalog();
                  onNotify('Produits d’exemple rechargés.');
                }}
              >
                <RotateCcw size={15} /> Pack d’exemple
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="stack-xs">
          {filteredProducts.map((product) => {
            const cat = CATEGORY_MAP[product.category];
            const sold = soldByProduct[product.id] || 0;
            const remaining =
              product.openingStock !== null
                ? product.openingStock + product.restockedToday - sold
                : null;
            const isOut = remaining !== null && remaining <= 0;
            const isLow =
              remaining !== null && remaining > 0 && remaining <= product.lowStockThreshold;

            return (
              <div key={product.id} className="stock-card">
                <div className="stock-card-main">
                  <div className="row-gap-xs">
                    <span
                      className="cat-chip"
                      style={{ backgroundColor: cat.bg, color: cat.color }}
                    >
                      <CategoryIcon category={product.category} size={16} />
                    </span>
                    <div>
                      <div className="stock-name">{product.name}</div>
                      <div className="muted tiny">
                        <strong className="text-primary">{formatHTG(product.price)}</strong>
                        {product.aliases.length > 0 && (
                          <span> • Mots-clés: {product.aliases.slice(0, 3).join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="stock-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => {
                        setRestockTarget(product);
                        setRestockQty('12');
                      }}
                      title="Réapprovisionner (ajouter du stock)"
                    >
                      <PackagePlus size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => openEditProduct(product)}
                      title="Modifier prix / stock"
                    >
                      <Edit3 size={16} />
                    </button>
                  </div>
                </div>

                {remaining !== null ? (
                  <div className="stock-metrics-bar">
                    <span>
                      Départ : <strong>{product.openingStock}</strong>
                      {product.restockedToday > 0 && (
                        <span className="text-primary"> (+{product.restockedToday})</span>
                      )}
                    </span>
                    <span>
                      Vendu : <strong>{sold}</strong>
                    </span>
                    <span
                      className={`stock-pill ${
                        isOut ? 'danger' : isLow ? 'warn' : 'ok'
                      }`}
                    >
                      Reste : {remaining}
                    </span>
                  </div>
                ) : (
                  <div className="stock-metrics-bar muted tiny">
                    <span>Stock non suivi</span>
                    <span>
                      Vendu aujourd'hui : <strong>{sold}</strong>
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Outils catalogue */}
      {products.length > 0 && (
        <div className="card row-between">
          <span className="muted tiny">
            Astuce : tu peux modifier les produits d’exemple ou tout vider pour partir de zéro.
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm danger-text"
            onClick={() => {
              if (
                window.confirm(
                  'Vider tout le catalogue de produits ? (Tu pourras toujours ajouter les tiens ou recharger les exemples.)',
                )
              ) {
                onClearCatalog();
                onNotify('Catalogue vidé.');
              }
            }}
          >
            Tout vider
          </button>
        </div>
      )}

      {/* Modal Ajouter / Modifier un produit */}
      {showProductModal && (
        <div className="modal-backdrop" onClick={() => setShowProductModal(false)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editingProduct ? 'Modifier le produit' : 'Nouveau produit'}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowProductModal(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveProduct} className="stack-sm">
              <div>
                <label className="field-label" htmlFor="prod-name">
                  Nom du produit
                </label>
                <input
                  id="prod-name"
                  type="text"
                  className="input"
                  placeholder="Ex: Cola Couronne, Dlo sachet, Spaghetti…"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="grid-2">
                <div>
                  <label className="field-label" htmlFor="prod-price">
                    Prix unitaire (HTG)
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    className="input"
                    placeholder="75"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="prod-cat">
                    Catégorie
                  </label>
                  <select
                    id="prod-cat"
                    className="input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CategoryId)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="field-label" htmlFor="prod-aliases">
                  Mots-clés de recherche (séparés par virgule)
                </label>
                <input
                  id="prod-aliases"
                  type="text"
                  className="input"
                  placeholder="Ex: cola, kola, gazeuse"
                  value={aliases}
                  onChange={(e) => setAliases(e.target.value)}
                />
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={trackStock}
                  onChange={(e) => setTrackStock(e.target.checked)}
                />
                <span>Suivre le stock de ce produit</span>
              </label>

              {trackStock && (
                <div className="grid-2">
                  <div>
                    <label className="field-label" htmlFor="prod-stock">
                      Stock de départ
                    </label>
                    <input
                      id="prod-stock"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      className="input"
                      value={openingStock}
                      onChange={(e) => setOpeningStock(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="prod-low">
                      Alerte stock bas (≤)
                    </label>
                    <input
                      id="prod-low"
                      type="number"
                      inputMode="numeric"
                      min="0"
                      className="input"
                      value={lowThreshold}
                      onChange={(e) => setLowThreshold(e.target.value)}
                    />
                  </div>
                </div>
              )}

              <div className="row-gap" style={{ marginTop: 4 }}>
                {editingProduct && (
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    onClick={() => {
                      if (window.confirm(`Supprimer « ${editingProduct.name} » du catalogue ?`)) {
                        onDeleteProduct(editingProduct.id);
                        setShowProductModal(false);
                        onNotify('Produit supprimé.');
                      }
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
                <button type="submit" className="btn btn-primary flex-1 btn-lg">
                  {editingProduct ? 'Enregistrer les modifications' : 'Ajouter au catalogue'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Réapprovisionnement */}
      {restockTarget && (
        <div className="modal-backdrop" onClick={() => setRestockTarget(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Réapprovisionner : {restockTarget.name}</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setRestockTarget(null)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleConfirmRestock} className="stack-sm">
              <p className="muted small">
                Ajoute des unités livrées aujourd'hui (ex: une caisse de 12 ou 24).
              </p>
              <div className="quick-qty-grid">
                {[6, 12, 24, 30, 48, 60].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={`quick-qty-btn ${restockQty === String(n) ? 'active' : ''}`}
                    onClick={() => setRestockQty(String(n))}
                  >
                    +{n}
                  </button>
                ))}
              </div>
              <div>
                <label className="field-label" htmlFor="restock-qty">
                  Quantité reçue
                </label>
                <input
                  id="restock-qty"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  className="input"
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary btn-full btn-lg">
                Ajouter +{parseInt(restockQty, 10) || 0} au stock
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
