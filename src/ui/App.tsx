import { useEffect, useMemo, useState } from 'preact/hooks';
import { STORES } from '../adapters/registry';
import { LIKELY_MATCH_BELOW } from '../core/match';
import { bestSavings } from '../core/ranking';
import type { AdapterResult, DetectedProduct, Mode, Offer, StoreId } from '../core/types';
import { money } from './format';

export type StartCompare = (
  product: DetectedProduct,
  mode: Mode,
  onResult: (result: AdapterResult) => void,
  onDone: () => void,
) => () => void;

export interface AppProps {
  product: DetectedProduct;
  startCompare: StartCompare;
  /** Start a lookup without a click (PLAN.md section 6.4 auto check). */
  autoStart: boolean;
  mode: Mode;
}

type Phase = 'idle' | 'loading' | 'done';

const storeName = (id: StoreId) => STORES.find((s) => s.id === id)?.displayName ?? id;

export function App({ product, startCompare, autoStart, mode }: AppProps) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [results, setResults] = useState<AdapterResult[]>([]);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [cancel, setCancel] = useState<(() => void) | null>(null);

  const start = () => {
    if (phase !== 'idle') return;
    setPhase('loading');
    setResults([]);
    const stop = startCompare(
      product,
      mode,
      (result) => setResults((prev) => [...prev.filter((r) => r.store !== result.store), result]),
      () => setPhase('done'),
    );
    setCancel(() => stop);
  };

  useEffect(() => {
    if (autoStart) start();
  }, []);
  useEffect(() => () => cancel?.(), [cancel]);

  const offers = useMemo(() => results.flatMap((r) => r.offers), [results]);
  const savings = useMemo(() => bestSavings(product, offers), [product, offers]);

  if (hidden) return null;

  const onPillClick = () => {
    setOpen((o) => !o);
    start();
  };

  return (
    <div class="ezc-root">
      {open && (
        <Popup
          product={product}
          phase={phase}
          results={results}
          offers={offers}
          onClose={() => setOpen(false)}
        />
      )}
      <div class="ezc-pill-row">
        <button
          type="button"
          class="ezc-pill"
          aria-expanded={open}
          aria-controls="ezc-popup"
          onClick={onPillClick}
        >
          {phase === 'loading' && <span class="ezc-spinner" aria-hidden="true" />}
          <span>{pillLabel(phase, savings, offers.length, noStoresAvailable(phase, results))}</span>
        </button>
        <button
          type="button"
          class="ezc-hide"
          aria-label="Hide ezCompare on this page"
          onClick={() => {
            cancel?.();
            setHidden(true);
          }}
        >
          ×
        </button>
      </div>
    </div>
  );
}

/** True once a lookup has finished and no store could be checked at all. */
function noStoresAvailable(phase: Phase, results: AdapterResult[]): boolean {
  return phase === 'done' && results.every((r) => r.status === 'disabled');
}

export function pillLabel(
  phase: Phase,
  savings: ReturnType<typeof bestSavings>,
  offerCount: number,
  noStores = false,
): string {
  if (phase === 'idle') return 'Compare prices';
  if (noStores) return 'No stores to check yet';
  if (savings?.amount != null && savings.amount > 0) {
    return `Save ${money(savings.amount)} at ${storeName(savings.offer.store)}`;
  }
  if (savings && savings.amount === null) {
    return `${money(savings.offer.totalCost)} at ${storeName(savings.offer.store)}`;
  }
  if (phase === 'loading') return 'Checking stores…';
  return offerCount > 0 ? 'Best price here' : 'No other offers found';
}

interface PopupProps {
  product: DetectedProduct;
  phase: Phase;
  results: AdapterResult[];
  offers: Offer[];
  onClose: () => void;
}

function Popup({ product, phase, results, offers, onClose }: PopupProps) {
  const sorted = useMemo(() => [...offers].sort((a, b) => a.totalCost - b.totalCost), [offers]);
  const problems = results
    .filter((r) => r.status !== 'ok')
    .sort((a, b) => storeName(a.store).localeCompare(storeName(b.store)));

  return (
    <section id="ezc-popup" class="ezc-popup" aria-label="ezCompare price comparison">
      <header class="ezc-header">
        {product.imageUrl && (
          <img
            class="ezc-thumb"
            src={product.imageUrl}
            alt=""
            onError={(e) => ((e.currentTarget as HTMLImageElement).hidden = true)}
          />
        )}
        <h2 class="ezc-title">{product.title}</h2>
        <button type="button" class="ezc-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
      </header>
      <ul class="ezc-offers" aria-live="polite" aria-busy={phase === 'loading'}>
        <li class="ezc-offer ezc-current">
          <span class="ezc-store">This page</span>
          <span class="ezc-total">
            {product.price === null ? 'Price unknown' : money(product.price)}
          </span>
        </li>
        {sorted.map((offer) => (
          <OfferRow key={offer.url} offer={offer} pagePrice={product.price} />
        ))}
        {phase === 'loading' && <li class="ezc-status-line">Checking stores…</li>}
        {phase === 'done' && sorted.length === 0 && (
          <li class="ezc-status-line">
            {noStoresAvailable(phase, results)
              ? 'None of the other stores can be checked yet.'
              : 'No matching offers found at other stores.'}
          </li>
        )}
      </ul>
      {problems.length > 0 && (
        <footer class="ezc-footer">
          {problems.map((r) => (
            <div key={r.store}>
              {storeName(r.store)}: {r.message ?? statusText(r.status)}
            </div>
          ))}
        </footer>
      )}
    </section>
  );
}

function OfferRow({ offer, pagePrice }: { offer: Offer; pagePrice: number | null }) {
  const diff = pagePrice === null ? null : Math.round((pagePrice - offer.totalCost) * 100) / 100;
  return (
    <li class="ezc-offer">
      <a class="ezc-link" href={offer.url} target="_blank" rel="noopener noreferrer">
        <span class="ezc-store">{storeName(offer.store)}</span>
        <span class="ezc-total">{money(offer.totalCost)}</span>
        <span class="ezc-detail">
          {money(offer.price)}
          {offer.shipping === 0 && ' + free shipping'}
          {offer.shipping !== null && offer.shipping > 0 && ` + ${money(offer.shipping)} shipping`}
          {offer.shipping === null && ' + shipping unknown'}
        </span>
        <span class="ezc-badges">
          {offer.matchConfidence < LIKELY_MATCH_BELOW && (
            <span class="ezc-badge">Likely match</span>
          )}
          {offer.inStock === false && <span class="ezc-badge">Out of stock</span>}
          {diff !== null && diff > 0 && <span class="ezc-save">Save {money(diff)}</span>}
        </span>
      </a>
    </li>
  );
}

function statusText(status: AdapterResult['status']): string {
  switch (status) {
    case 'no_results':
      return 'No match';
    case 'blocked':
      return 'Blocked, try later';
    case 'timeout':
      return 'Took too long';
    case 'disabled':
      return 'Not available';
    case 'error':
      return "Couldn't check";
    default:
      return '';
  }
}
