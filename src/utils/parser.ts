import type { Product } from '../types';
import { HT_DOLLAR_RATE, normalizeText } from './format';

export interface ParsedLine {
  raw: string;
  quantity: number;
  queryText: string;
  matchedProduct: Product | null;
  confidence: 'exact' | 'good' | 'fuzzy' | 'none';
  explicitPrice: number | null;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array(b.length + 1);
  const curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

export function findBestProductMatch(
  query: string,
  products: Product[],
): { product: Product | null; confidence: ParsedLine['confidence']; score: number } {
  const q = normalizeText(query);
  if (!q) return { product: null, confidence: 'none', score: 0 };

  const qTokens = q.split(' ').filter(Boolean);
  let best: { product: Product | null; confidence: ParsedLine['confidence']; score: number } = {
    product: null,
    confidence: 'none',
    score: 0,
  };

  for (const product of products) {
    const candidates = [product.name, ...product.aliases].map(normalizeText).filter(Boolean);

    for (const cand of candidates) {
      let score = 0;
      let confidence: ParsedLine['confidence'] = 'none';

      if (cand === q) {
        score = 100;
        confidence = 'exact';
      } else if (cand.startsWith(q)) {
        score = 88 - Math.min(10, (cand.length - q.length) * 0.4);
        confidence = 'good';
      } else if (cand.includes(q) && q.length >= 2) {
        score = 78;
        confidence = 'good';
      } else if (q.includes(cand) && cand.length >= 3) {
        score = 72;
        confidence = 'good';
      } else {
        const candTokens = cand.split(' ').filter(Boolean);
        let tokenMatches = 0;
        for (const qt of qTokens) {
          if (
            candTokens.some(
              (ct) =>
                ct === qt ||
                (qt.length >= 2 && ct.startsWith(qt)) ||
                (qt.length >= 4 && levenshtein(qt, ct) <= 1),
            )
          ) {
            tokenMatches++;
          }
        }
        if (tokenMatches > 0) {
          score = 50 + (tokenMatches / qTokens.length) * 25;
          confidence = tokenMatches === qTokens.length ? 'good' : 'fuzzy';
        } else if (q.length >= 4) {
          const dist = levenshtein(q, cand);
          const maxDist = q.length >= 7 ? 2 : 1;
          if (dist <= maxDist) {
            score = 62 - dist * 8;
            confidence = 'fuzzy';
          }
        }
      }

      if (score > best.score) {
        best = { product, confidence, score };
      }
    }
  }

  return best;
}

export function searchProducts(query: string, products: Product[]): Product[] {
  const q = normalizeText(query);
  if (!q) return products;

  return products
    .map((product) => ({
      product,
      score: findBestProductMatch(q, [product]).score,
    }))
    .filter((item) => item.score >= 45)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.product);
}

/**
 * Analyse une ligne de fiche papier mélangée, ex:
 * - "2 cola" -> qty 2, query "cola"
 * - "cola 3" -> qty 3, query "cola"
 * - "3x dlo" ou "dlo x4" -> qty 3 ou 4
 * - "savon 100g" ou "2 savon 100" -> produit inconnu avec prix explicite 100 HTG
 */
export function parseSingleEntry(rawInput: string, products: Product[]): ParsedLine | null {
  const raw = rawInput.trim();
  if (!raw) return null;

  let working = raw;
  let quantity = 1;
  let explicitPrice: number | null = null;

  // 1. Extraire un prix explicite avec suffixe $ht / g / htg / gdes (ex: "75g", "100 htg", "15 $ht", "@75")
  const explicitDollarHtRegex = /\b(\d+(?:[.,]\d+)?)\s*(?:\$ht|ht\$|dollars?\s*ht)\b/i;
  const dollarHtMatch = working.match(explicitDollarHtRegex);
  if (dollarHtMatch) {
    const val = parseFloat(dollarHtMatch[1].replace(',', '.'));
    if (!Number.isNaN(val) && val > 0) {
      explicitPrice = val * HT_DOLLAR_RATE;
      working = working.replace(dollarHtMatch[0], ' ').trim();
    }
  }

  const explicitPriceRegex = /(?:@\s*(\d+(?:[.,]\d+)?)|\b(\d+(?:[.,]\d+)?)\s*(?:htg|gdes?|g)\b)/i;
  const priceMatch = explicitPrice === null ? working.match(explicitPriceRegex) : null;
  if (priceMatch) {
    const val = parseFloat((priceMatch[1] || priceMatch[2]).replace(',', '.'));
    if (!Number.isNaN(val) && val > 0) {
      explicitPrice = val;
      working = working.replace(priceMatch[0], ' ').trim();
    }
  }

  // 2. Quantité au début : "3 cola", "3x cola", "3 * cola"
  const leadingQty = working.match(/^(\d+)\s*(?:x|\*)?\s+(.+)$/i);
  if (leadingQty) {
    const q = parseInt(leadingQty[1], 10);
    if (q > 0 && q < 10000) {
      quantity = q;
      working = leadingQty[2].trim();
    }
  } else {
    // 3. Quantité explicite à la fin avec x ou * : "cola x3", "cola * 2"
    const trailingExplicitQty = working.match(/^(.+?)\s*(?:x|\*)\s*(\d+)$/i);
    if (trailingExplicitQty) {
      const q = parseInt(trailingExplicitQty[2], 10);
      if (q > 0 && q < 10000) {
        quantity = q;
        working = trailingExplicitQty[1].trim();
      }
    }
  }

  // 4. Vérifier s'il reste un nombre à la fin (ex: "cola 3" ou "savon 100")
  const trailingNumber = working.match(/^(.+?)\s+(\d+(?:[.,]\d+)?)$/);
  if (trailingNumber) {
    const textPart = trailingNumber[1].trim();
    const numVal = parseFloat(trailingNumber[2].replace(',', '.'));
    const fullMatch = findBestProductMatch(working, products);
    const textMatch = findBestProductMatch(textPart, products);

    // Si le texte sans le nombre correspond bien à un produit du catalogue (ex: "cola 3"),
    // et mieux que la chaîne entière (contrairement à "Eau 500ml"):
    if (textMatch.product && textMatch.score >= fullMatch.score) {
      if (quantity === 1 && Number.isInteger(numVal) && numVal > 0 && numVal < 500) {
        quantity = numVal;
        working = textPart;
      } else if (explicitPrice === null && numVal > 0) {
        explicitPrice = numVal;
        working = textPart;
      }
    } else if (!textMatch.product && !fullMatch.product && explicitPrice === null && numVal > 0) {
      // Produit inconnu avec un prix à la fin : "2 savon bleu 125" ou "savon bleu 125"
      explicitPrice = numVal;
      working = textPart;
    }
  }

  const best = findBestProductMatch(working, products);

  return {
    raw,
    quantity,
    queryText: working,
    matchedProduct: best.score >= 50 ? best.product : null,
    confidence: best.score >= 50 ? best.confidence : 'none',
    explicitPrice,
  };
}

/**
 * Analyse un bloc de texte multi-lignes (ou séparé par virgules / points-virgules)
 */
export function parseBulkSheet(text: string, products: Product[]): ParsedLine[] {
  const rawSegments = text
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedLine[] = [];
  for (const seg of rawSegments) {
    const parsed = parseSingleEntry(seg, products);
    if (parsed) results.push(parsed);
  }
  return results;
}
