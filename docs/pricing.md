# Market pricing (LMSR)

Every market is priced by its own logarithmic market scoring rule (LMSR) market maker. There is no order book: traders always trade against the market's market-maker account. Implementation: `supabase/functions/_shared/lmsr.ts` (100% test coverage, `lmsr.test.ts`).

## State

| Symbol | Meaning | Stored |
|---|---|---|
| $q_i$ | outstanding shares of outcome $i$ sold by the market maker | `outcomes.q` (double precision, never rounded) |
| $q^0_i$ | initial share vector (sets the opening price) | `outcomes.initial_q` |
| $b$ | liquidity parameter, fixed for the market's life | `markets.b` (NULL → `DEFAULT_B = 25`) |
| $p_i$ | price / implied probability of outcome $i$ | **never stored**, derived on read |

## Formulas

Cost function and prices:

$$C(q) = b \ln \sum_j e^{q_j / b} \qquad p_i = \frac{e^{q_i/b}}{\sum_j e^{q_j/b}}$$

Both are computed with the log-sum-exp shift ($m = \max_j q_j$) so large $q$ never overflows:

$$C(q) = m + b \ln \sum_j e^{(q_j - m)/b}$$

### Trades

Buying $\Delta$ shares of $i$ costs $C(q + \Delta e_i) - C(q)$. Because $\sum_j e^{q_j/b} = e^{q_i/b}/p_i$, this collapses to a form that only needs the current price:

$$\text{cost}(\Delta) = b \ln\!\left(1 + p_i\,(e^{\Delta/b} - 1)\right)$$

$$\text{proceeds}(\Delta) = -\,b \ln\!\left(1 + p_i\,(e^{-\Delta/b} - 1)\right)$$

The UI takes a **token amount** $A$ for buys (Polymarket-style). Inverting the cost formula gives the shares in closed form:

$$\Delta(A) = b \ln\!\left(1 + \frac{e^{A/b} - 1}{p_i}\right)$$

The code uses `log1p`/`expm1` for these so tiny trades stay accurate, and switches to algebraically equal factored forms once $\Delta/b > 1$ (or $A/b > 1$) so huge trades and saturated prices never overflow:

$$\text{cost} = \Delta + b\ln\!\left(p_i + (1-p_i)e^{-\Delta/b}\right) \qquad \Delta(A) = A + b\left(\ln\!\left(1-(1-p_i)e^{-A/b}\right) - \ln p_i\right)$$

$1 - p_i$ is summed from the other outcomes' prices rather than subtracted, so it keeps precision when $p_i \approx 1$.

### Opening price

Default $q^0 = 0$ gives uniform prices $1/N$. A binary market can open at YES price $p$ with $q^0_{yes} = b \ln\frac{p}{1-p}$, $q^0_{no} = 0$.

## Rounding (PLAN.md ADR-005)

```mermaid
flowchart LR
  A[Buy: amount A in whole cents] -->|closed form| S[Δ shares, exact float]
  S --> Q[q_i += Δ exact]
  A --> L1[ledger: user −A, market +A]
  X[Sell: Δ shares] -->|proceeds formula| P[exact proceeds]
  P -->|floor to cent| L2[ledger: market −P, user +P]
  X --> Q2[q_i −= Δ exact]
```

- Buys: the trader pays exactly $A$ (validated to whole cents); no rounding needed.
- Sells: proceeds are floored to the cent — rounding never favors the trader.
- Payouts: `round(shares, 2)` per winning position.
- Prices are always derived from exact $q$, never from rounded trade prices.

## Sizing intuition for $b = 25$

| Quantity | Value |
|---|---|
| Max market-maker loss, binary opened at 0.50 | $b \ln 2 \approx 17.33$ tokens |
| Max market-maker loss, $N$ outcomes opened uniform | $b \ln N$ |
| Max market-maker loss, any opening vector $q^0$ | $-b \ln \min_i p_i(q^0)$ — e.g. opened at YES 0.70 → $-25\ln 0.3 \approx 30.10$; at the 0.01/0.99 limits → ≈ 115 |
| Price move per share near 0.5 | $\approx 1/(4b) = 0.01$ |
| Spend 10 tokens on YES at 0.50 | buys ≈ 17.1 shares, YES → ≈ 0.665 |
| Spend 25 tokens on YES at 0.50 | buys ≈ 37.2 shares, YES → ≈ 0.82 |

> The PRD's "Δ/(4b)" rule of thumb is per **share**; per token the move near 0.5 is roughly twice that because a token buys ~2 shares at 0.50.

## Charts

There is no price-snapshot table (PRD §9). `priceHistory(q0, b, trades)` replays trades from `initial_q` and yields a price point per trade.
