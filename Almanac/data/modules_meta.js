/**
 * Almanac Module & Topic Registry
 * Compartmentalized metadata for the Main Hub and Anki Flashcard Customizer.
 */
window.ALMANAC_MODULES = [
  {
    id: "BT4013",
    code: "BT4013",
    title: "Financial Time Series",
    subtitle: "Tsay (3rd Ed.) — Stationarity, ARMA/SARIMA, Unit Roots & ARCH/GARCH Volatility",
    href: "bt4013.html",
    badgeColor: "text-amber-800 bg-amber-50 border-amber-200",
    topics: [
      { id: "bt-foundations", label: "1. Foundations & Stylized Facts" },
      { id: "bt-rw-ma-ar", label: "2. Random Walks, MA & AR Models" },
      { id: "bt-unit-roots", label: "3. Unit Roots & ADF Tests" },
      { id: "bt-arma-sarima", label: "4. ARMA, SARIMA & Forecasting" },
      { id: "bt-arch-garch", label: "5. ARCH & GARCH Volatility" },
      { id: "bt-application", label: "6. Application: Quant & Valuation" },
    ],
  },
  {
    id: "IS4226",
    code: "IS4226",
    title: "Systematic Trading & Backtesting",
    subtitle: "yfinance, Factor Models, Technical Signals, Vectorized & Event-Based Backtesting",
    href: "is4226.html",
    badgeColor: "text-cyan-800 bg-cyan-50 border-cyan-200",
    topics: [
      { id: "is-data-risk", label: "1. Market Data, Risk & Returns" },
      { id: "is-factor-models", label: "2. Factor Models (CAPM & FF)" },
      { id: "is-strategies", label: "3. Strategies & Technical Signals" },
      { id: "is-vectorized", label: "4. Vectorized Backtesting & Ratios" },
      { id: "is-event-based", label: "5. Event-Based Execution & Costs" },
      { id: "is-application", label: "6. Application: Multi-Asset Valuation" },
    ],
  },
];
