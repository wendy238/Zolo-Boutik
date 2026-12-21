import React, { useEffect, useRef, useState } from 'react';
import type { CurrencyCode } from '../types';
import {
  convertFromHTG,
  convertToHTG,
  formatMoney,
  getOtherCurrency,
} from '../utils/format';

interface CurrencyAmountInputProps {
  id?: string;
  valueHTG: number | null;
  onChangeHTG: (nextHTG: number | null) => void;
  defaultCurrency: CurrencyCode;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  required?: boolean;
  min?: number;
  emptyWhenZero?: boolean;
  showEquivalent?: boolean;
  autoFocus?: boolean;
  lockCurrency?: boolean;
}

function formatInputValue(amountHTG: number | null, currency: CurrencyCode, emptyWhenZero: boolean): string {
  if (amountHTG === null) return '';
  if (emptyWhenZero && amountHTG === 0) return '';
  const converted = convertFromHTG(amountHTG, currency);
  const rounded = Math.round(converted * 100) / 100;
  return String(rounded);
}

/**
 * Champ montant bilingue (HTG / $HT) : permet de saisir en Gourdes ou en Dollars HT
 * (1 $HT = 5 HTG) tout en conservant la valeur canonique en HTG.
 */
export const CurrencyAmountInput: React.FC<CurrencyAmountInputProps> = ({
  id,
  valueHTG,
  onChangeHTG,
  defaultCurrency,
  placeholder,
  className = '',
  inputClassName = 'input',
  required = false,
  min = 0,
  emptyWhenZero = false,
  showEquivalent = false,
  autoFocus = false,
  lockCurrency = false,
}) => {
  const [unit, setUnit] = useState<CurrencyCode>(defaultCurrency);
  const unitRef = useRef<CurrencyCode>(defaultCurrency);
  const [focused, setFocused] = useState(false);
  const [rawText, setRawText] = useState<string>(() =>
    formatInputValue(valueHTG, defaultCurrency, emptyWhenZero),
  );

  // Suivre la devise active si l'utilisateur la change globalement
  useEffect(() => {
    unitRef.current = defaultCurrency;
    setUnit(defaultCurrency);
    if (!focused) {
      setRawText(formatInputValue(valueHTG, defaultCurrency, emptyWhenZero));
    }
  }, [defaultCurrency]); // eslint-disable-line react-hooks/exhaustive-deps

  // Synchroniser quand valueHTG change de l'extérieur (ex: compteur de billets)
  useEffect(() => {
    if (!focused) {
      setRawText(formatInputValue(valueHTG, unit, emptyWhenZero));
    }
  }, [valueHTG, unit, focused, emptyWhenZero]);

  const handleTextChange = (next: string) => {
    setRawText(next);
    const cleaned = next.replace(',', '.').trim();
    if (cleaned === '') {
      onChangeHTG(emptyWhenZero ? 0 : null);
      return;
    }
    const num = parseFloat(cleaned);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(min, num);
      onChangeHTG(Math.round(convertToHTG(clamped, unitRef.current) * 100) / 100);
    }
  };

  const handleSelectUnit = (nextUnit: CurrencyCode) => {
    if (nextUnit === unit) return;
    unitRef.current = nextUnit;
    setUnit(nextUnit);
    if (valueHTG !== null && !(emptyWhenZero && valueHTG === 0)) {
      setRawText(formatInputValue(valueHTG, nextUnit, emptyWhenZero));
    }
  };

  const otherUnit = getOtherCurrency(unit);
  const hasValidAmount = valueHTG !== null && valueHTG > 0;

  return (
    <div className={`currency-amount-wrap ${className}`}>
      <div className="currency-input-box">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          step="any"
          className={inputClassName}
          placeholder={placeholder ?? (unit === '$HT' ? '15' : '75')}
          value={rawText}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setRawText(formatInputValue(valueHTG, unitRef.current, emptyWhenZero));
          }}
          onChange={(e) => handleTextChange(e.target.value)}
          required={required}
          autoFocus={autoFocus}
        />
        {lockCurrency ? (
          <span className="unit-single-badge" aria-label={`Devise : ${defaultCurrency}`}>
            {defaultCurrency}
          </span>
        ) : (
          <div className="unit-mini-switch" role="group" aria-label="Devise du champ">
            <button
              type="button"
              className={`unit-mini-btn ${unit === 'HTG' ? 'active' : ''}`}
              onClick={() => handleSelectUnit('HTG')}
            >
              HTG
            </button>
            <button
              type="button"
              className={`unit-mini-btn ${unit === '$HT' ? 'active' : ''}`}
              onClick={() => handleSelectUnit('$HT')}
            >
              $HT
            </button>
          </div>
        )}
      </div>
      {!lockCurrency && showEquivalent && hasValidAmount && valueHTG !== null && (
        <div className="currency-equiv-hint">
          = {formatMoney(valueHTG, otherUnit)}
        </div>
      )}
    </div>
  );
};
