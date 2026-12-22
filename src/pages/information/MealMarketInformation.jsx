import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  ReceiptText,
  WalletCards,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import styles from "../../css/MealMarketInformation.module.css";

const CATEGORIES = [
  { id: "raw-market", label: "Raw Market / Vegetables & Fresh Groceries", bengali: "কাঁচা বাজার" },
  { id: "grocery-market", label: "Grocery / Daily Essentials", bengali: "মুদি বাজার" },
  { id: "fish-meat", label: "Fish / Meat", bengali: "মাছ / মাংস" },
  { id: "other", label: "Others", bengali: "অন্যান্য" },
];

const SUMMARY_CARDS = [
  { key: "totalDeposited", label: "Total Meal Fund Deposited", icon: WalletCards, tone: "deposited" },
  { key: "totalMealExpenses", label: "Total Meal Expenses", icon: ReceiptText, tone: "expenses" },
  { key: "remainingExpenses", label: "Remaining / Unpaid Expenses", icon: Clock3, tone: "outstanding" },
  { key: "remainingMealFundBalance", label: "Remaining Meal Fund Balance", icon: CircleDollarSign, tone: "balance" },
];

const formatMoney = (value) => `৳${Number(value).toLocaleString("en-BD", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;

const formatDate = (dateKey) => {
  if (!dateKey) return "Date unavailable";
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, 12));
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

function SummaryCard({ item, value, reduceMotion, index }) {
  const Icon = item.icon;
  return (
    <motion.article
      className={`${styles.summaryCard} ${styles[item.tone]}`}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0.12 : 0.28,
        delay: reduceMotion ? 0 : index * 0.045,
        ease: "easeOut",
      }}
      whileHover={reduceMotion ? undefined : { y: -2 }}
    >
      <span className={styles.summaryIcon}><Icon size={18} aria-hidden="true" /></span>
      <span className={styles.summaryLabel}>{item.label}</span>
      <strong className={styles.summaryValue}>{formatMoney(value)}</strong>
    </motion.article>
  );
}

function CategoryCard({ category, data, reduceMotion, index }) {
  return (
    <motion.article
      className={styles.categoryCard}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0.12 : 0.25,
        delay: reduceMotion ? 0 : index * 0.04,
        ease: "easeOut",
      }}
      whileHover={reduceMotion ? undefined : { y: -2 }}
    >
      <span className={styles.categoryName}>{category.label}</span>
      <span className={styles.categoryBengali}>{category.bengali}</span>
      {category.id === "fish-meat" && (
        <small className={styles.categoryNote}>Combined in existing records</small>
      )}
      <strong>{formatMoney(data?.total ?? 0)}</strong>
    </motion.article>
  );
}

function MarketHistoryCard({ market, reduceMotion, index }) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const items = CATEGORIES.flatMap((category) => (
    (market.categories?.[category.id]?.items || []).map((item) => ({
      ...item,
      category,
    }))
  ));

  return (
    <motion.article
      layout={!reduceMotion}
      className={styles.marketCard}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0.12 : 0.28,
        delay: reduceMotion ? 0 : Math.min(index * 0.04, 0.3),
        ease: "easeOut",
      }}
      whileHover={reduceMotion ? undefined : { y: -2 }}
    >
      <motion.button
        className={styles.marketHeader}
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((current) => !current)}
        whileTap={reduceMotion ? undefined : { scale: 0.995 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
      >
        <span className={styles.marketDateIcon}><ReceiptText size={18} /></span>
        <span className={styles.marketTitle}>
          <strong>{formatDate(market.date)}</strong>
          <span>{market.title || "Market purchase"}</span>
        </span>
        <span className={styles.marketAmount}>
          <small>Market total</small>
          <strong>{formatMoney(market.totalAmount)}</strong>
        </span>
        <span className={`${styles.expandIcon} ${expanded ? styles.expanded : ""}`}>
          <ChevronDown size={17} aria-hidden="true" />
        </span>
      </motion.button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id={detailsId}
            className={styles.marketDetails}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.12 : 0.28, ease: "easeInOut" }}
          >
            <div className={styles.marketBreakdown}>
              <span>Cash <strong>{formatMoney(market.totalCashExpenses)}</strong></span>
              <span>Credit <strong>{formatMoney(market.totalCreditExpenses)}</strong></span>
            </div>

            {items.length > 0 && (
              <div className={styles.marketItems}>
                {items.map((item, indexInMarket) => (
                  <div className={styles.marketItem} key={item.id || `${market.id}-${indexInMarket}`}>
                    <div className={styles.marketItemTop}>
                      <span className={styles.itemCategory}>
                        {item.category.label}
                        <small>{item.category.bengali}</small>
                      </span>
                      <strong>{formatMoney(Number(item.cashAmount) + Number(item.creditAmount))}</strong>
                    </div>
                    <span className={styles.itemSplit}>
                      <span>Cash <strong>{formatMoney(item.cashAmount)}</strong></span>
                      <span>Credit <strong>{formatMoney(item.creditAmount)}</strong></span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

export default function MealMarketInformation({ onBack }) {
  const reduceMotion = useReducedMotion();
  const [information, setInformation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadInformation = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const result = await apiRequest("/api/member/meal-market-information");
      setInformation(result);
    } catch (error) {
      setLoadError(error?.data?.message || error.message || "Unable to load meal market information.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInformation();
  }, [loadInformation]);

  const markets = useMemo(() => (
    [...(information?.markets || [])].sort((left, right) => (
      right.date.localeCompare(left.date) ||
      String(right.createdAt || "").localeCompare(String(left.createdAt || ""))
    ))
  ), [information]);

  return (
    <main className={styles.page}>
      <header className={styles.pageHeader}>
        <button className={styles.backButton} type="button" onClick={onBack}>
          <ArrowLeft size={16} />
          Information
        </button>
        <div className={styles.headingCopy}>
          <span className={styles.eyebrow}>MEAL FINANCES</span>
          <h1>Meal Expenses &amp; Market Information</h1>
          <p>Recorded meal fund totals and market purchases.</p>
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.p
            key="loading"
            className={styles.state}
            role="status"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            Loading meal market information...
          </motion.p>
        ) : loadError ? (
          <motion.div
            key="error"
            className={styles.errorState}
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: reduceMotion ? 0.12 : 0.22 }}
          >
            <p>{loadError}</p>
            <button type="button" className={styles.retryButton} onClick={loadInformation}>Try again</button>
          </motion.div>
        ) : information ? (
          <motion.div
            key="loaded"
            className={styles.content}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.12 : 0.2 }}
          >
            <section className={styles.summaryGrid} aria-label="Meal fund financial summary">
              {SUMMARY_CARDS.map((item, index) => (
                <SummaryCard
                  key={item.key}
                  item={item}
                  value={information.summary[item.key]}
                  reduceMotion={reduceMotion}
                  index={index}
                />
              ))}
            </section>
            <p className={styles.balanceNote}>
              Balance follows the existing meal fund calculation: deposited funds minus cash expenses and credit payments already made.
              Unpaid expenses show recorded outstanding credit.
            </p>

            <section className={styles.categoriesSection} aria-labelledby="expense-categories-heading">
              <div className={styles.sectionHeading}>
                <span className={styles.eyebrow}>CATEGORY TOTALS</span>
                <h2 id="expense-categories-heading">Market expense categories</h2>
              </div>
              <div className={styles.categoryGrid}>
                {CATEGORIES.map((category, index) => (
                  <CategoryCard
                    key={category.id}
                    category={category}
                    data={information.categories?.[category.id]}
                    reduceMotion={reduceMotion}
                    index={index}
                  />
                ))}
              </div>
            </section>

            <section className={styles.historySection} aria-labelledby="market-history-heading">
              <div className={styles.sectionHeading}>
                <span className={styles.eyebrow}>PURCHASE HISTORY</span>
                <h2 id="market-history-heading">Market purchases</h2>
              </div>
              {markets.length ? (
                <div className={styles.marketList}>
                  {markets.map((market, index) => (
                    <MarketHistoryCard
                      key={market.id}
                      market={market}
                      reduceMotion={reduceMotion}
                      index={index}
                    />
                  ))}
                </div>
              ) : (
                <p className={styles.emptyState}>No market purchases have been recorded.</p>
              )}
            </section>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </main>
  );
}
