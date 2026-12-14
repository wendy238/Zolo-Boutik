import type { CategoryId, CategoryMeta } from '../types';

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'boissons',
    label: 'Boissons & Jus',
    shortLabel: 'Boissons',
    color: '#0369A1',
    bg: '#E0F2FE',
  },
  {
    id: 'alimentaire',
    label: 'Alimentaire',
    shortLabel: 'Alimentaire',
    color: '#B45309',
    bg: '#FEF3C7',
  },
  {
    id: 'snacks',
    label: 'Snacks & Biscuits',
    shortLabel: 'Snacks',
    color: '#BE185D',
    bg: '#FCE7F3',
  },
  {
    id: 'hygiene',
    label: 'Hygiène & Maison',
    shortLabel: 'Hygiène',
    color: '#0F766E',
    bg: '#CCFBF1',
  },
  {
    id: 'autres',
    label: 'Autres',
    shortLabel: 'Autres',
    color: '#475569',
    bg: '#F1F5F9',
  },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, c) => {
    acc[c.id] = c;
    return acc;
  },
  {} as Record<CategoryId, CategoryMeta>,
);

export function formatHTG(amount: number, showCurrency = true): string {
  const rounded = Math.round(amount * 100) / 100;
  const isWhole = Math.abs(rounded - Math.round(rounded)) < 0.001;
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  })
    .format(rounded)
    .replace(/\u202f/g, ' ');
  return showCurrency ? `${formatted} HTG` : formatted;
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatDateFr(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateKey;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatTimeFr(iso: string): string {
  try {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return '';
  }
}

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
