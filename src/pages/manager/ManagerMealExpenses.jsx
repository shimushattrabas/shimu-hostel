import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  CircleDollarSign,
  CreditCard,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  WalletCards,
  X,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import { getDateKeyInTimeZone } from "../meals/mealDate";
import styles from "../../css/ManagerMealExpenses.module.css";

const CATEGORIES = [
  { id: "raw-market", label: "Raw Market", bangla: "কাঁচাবাজার" },
  { id: "grocery-market", label: "Grocery Market", bangla: "মুদি বাজার" },
  { id: "fish-meat", label: "Fish and Meat", bangla: "মাছ-মাংস" },
  { id: "other", label: "Other Expenses", bangla: "অন্যান্য খরচ" },
];

const formatMoney = (value) => `৳${Number(value || 0).toLocaleString("en-BD", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;

const formatDate = (dateKey) => {
  if (!dateKey) return "Date unavailable";
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const createRequestKey = () => (
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(16).slice(2)}`
);

const createLocalItemId = () => `new-${createRequestKey()}`;

function SummaryCard({ label, value, Icon, tone }) {
  return (
    <article className={`${styles.summaryCard} ${styles[tone]}`}>
      <span className={styles.summaryIcon}><Icon size={19} /></span>
      <span className={styles.summaryLabel}>{label}</span>
      <strong className={styles.summaryValue}>{value}</strong>
    </article>
  );
}

function MarketForm({ market, saving, error, onCancel, onSave }) {
  const [date, setDate] = useState(market?.date || getDateKeyInTimeZone());
  const [title, setTitle] = useState(market?.title || "");
  const [items, setItems] = useState(() => (market?.items || []).map((item) => ({
    id: item.id || createLocalItemId(),
    category: item.category,
    cashAmount: String(item.cashAmount),
    creditAmount: String(item.creditAmount),
  })));
  const [activeCategory, setActiveCategory] = useState("");
  const [cashAmount, setCashAmount] = useState("");
  const [creditAmount, setCreditAmount] = useState("");
  const draftTotal = (Number(cashAmount) || 0) + (Number(creditAmount) || 0);

  const openItemForm = (categoryId) => {
    setActiveCategory(categoryId);
    setCashAmount("");
    setCreditAmount("");
  };

  const addItem = (categoryId) => {
    const cash = Number(cashAmount);
    const credit = Number(creditAmount);
    if (!Number.isFinite(cash) || !Number.isFinite(credit) || cash < 0 || credit < 0 ||
      Math.round(cash * 100) + Math.round(credit * 100) === 0) return;
    setItems((current) => [...current, {
      id: createLocalItemId(),
      category: categoryId,
      cashAmount: String(cash),
      creditAmount: String(credit),
    }]);
    setActiveCategory("");
    setCashAmount("");
    setCreditAmount("");
  };

  const removeItem = (itemId) => setItems((current) => current.filter((item) => item.id !== itemId));

  const totalsFor = (categoryId) => items
    .filter((item) => item.category === categoryId)
    .reduce((totals, item) => {
      totals.cash += Math.round(Number(item.cashAmount) * 100);
      totals.credit += Math.round(Number(item.creditAmount) * 100);
      return totals;
    }, { cash: 0, credit: 0 });

  const submit = (event) => {
    event.preventDefault();
    if (!items.length) return;
    onSave({
      date,
      title,
      items: items.map(({ id, category, cashAmount: cash, creditAmount: credit }) => ({
        ...(id.startsWith("new-") ? {} : { id }),
        category,
        cashAmount: cash,
        creditAmount: credit,
      })),
      ...(market ? {} : { idempotencyKey: createRequestKey() }),
    });
  };

  return (
    <form className={styles.marketForm} onSubmit={submit}>
      <div className={styles.marketFields}>
        <label className={styles.formField}>
          <span>Market date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className={`${styles.formField} ${styles.noteField}`}>
          <span>Market title or note <small>Optional</small></span>
          <input
            type="text"
            maxLength="120"
            placeholder="e.g. Morning market"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
      </div>

      <div className={styles.subcategoryList}>
        {CATEGORIES.map((category) => {
          const categoryItems = items.filter((item) => item.category === category.id);
          const totals = totalsFor(category.id);
          const isOpen = activeCategory === category.id;
          return (
            <section className={styles.subcategory} key={category.id}>
              <div className={styles.subcategoryHeading}>
                <div>
                  <h3>{category.label}</h3>
                  <span>{category.bangla}</span>
                </div>
                <div className={styles.subcategoryActions}>
                  <span className={styles.subcategoryTotal}>
                    {formatMoney((totals.cash + totals.credit) / 100)}
                  </span>
                  <button
                    type="button"
                    className={styles.subcategoryPlus}
                    aria-label={`Add ${category.label} item`}
                    aria-expanded={isOpen}
                    disabled={saving}
                    onClick={() => (isOpen ? setActiveCategory("") : openItemForm(category.id))}
                  >
                    {isOpen ? <X size={17} /> : <Plus size={17} />}
                  </button>
                </div>
              </div>

              {categoryItems.length > 0 && (
                <ul className={styles.formItemList}>
                  {categoryItems.map((item) => (
                    <li key={item.id}>
                      <span>
                        Cash {formatMoney(item.cashAmount)} <i>·</i> Credit {formatMoney(item.creditAmount)}
                      </span>
                      <strong>{formatMoney(Number(item.cashAmount) + Number(item.creditAmount))}</strong>
                      <button
                        type="button"
                        aria-label={`Remove ${category.label} item`}
                        disabled={saving}
                        onClick={() => removeItem(item.id)}
                      >
                        <X size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {isOpen && (
                <div className={styles.itemEntry}>
                  <label className={styles.formField}>
                    <span>Cash expense</span>
                    <span className={styles.moneyInput}>
                      <span>৳</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={cashAmount}
                        onChange={(event) => setCashAmount(event.target.value)}
                      />
                    </span>
                  </label>
                  <label className={styles.formField}>
                    <span>Credit expense</span>
                    <span className={styles.moneyInput}>
                      <span>৳</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={creditAmount}
                        onChange={(event) => setCreditAmount(event.target.value)}
                      />
                    </span>
                  </label>
                  <div className={styles.itemTotal}>
                    <span>Item total</span>
                    <strong>{formatMoney(draftTotal)}</strong>
                  </div>
                  <button
                    type="button"
                    className={styles.addItemButton}
                    disabled={saving || draftTotal <= 0}
                    onClick={() => addItem(category.id)}
                  >
                    <Plus size={15} /> Add to market
                  </button>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {error && <p className={styles.inlineError} role="alert">{error}</p>}
      <div className={styles.formActions}>
        <button type="button" className={styles.cancelButton} onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className={styles.saveButton} disabled={saving || items.length === 0}>
          {saving ? "Saving..." : market ? "Update Market" : "Save Market"}
        </button>
      </div>
    </form>
  );
}

function MarketCard({ market, expanded, busy, onToggle, onEdit, onDelete }) {
  const categoryTotals = CATEGORIES.map((category) => ({
    ...category,
    total: market.categories?.[category.id]?.total || 0,
  }));
  return (
    <article className={styles.marketCard}>
      <div className={styles.marketCardHeading}>
        <button
          type="button"
          className={styles.marketToggle}
          aria-expanded={expanded}
          onClick={onToggle}
        >
          <span className={`${styles.expandIcon} ${expanded ? styles.expanded : ""}`}>
            <ChevronDown size={18} />
          </span>
          <span className={styles.marketHeadingCopy}>
            <strong>{formatDate(market.date)}</strong>
            <small>
              {market.title || (market.isLegacy ? "Previous expense records" : "Market entry")}
              {market.isLegacy && <span className={styles.legacyTag}>Existing record</span>}
            </small>
          </span>
          <span className={styles.marketTotal}>
            <small>Market total</small>
            <strong>{formatMoney(market.totalAmount)}</strong>
          </span>
        </button>
        {!market.isLegacy && (
          <div className={styles.marketActions}>
            <button type="button" aria-label="Edit market entry" disabled={busy} onClick={onEdit}>
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className={styles.deleteButton}
              aria-label="Delete market entry"
              disabled={busy}
              onClick={onDelete}
            >
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
      {expanded && (
        <div className={styles.marketDetails}>
          <div className={styles.marketCategoryTotals}>
            {categoryTotals.map((category) => (
              <div key={category.id}>
                <span>{category.label}</span>
                <strong>{formatMoney(category.total)}</strong>
              </div>
            ))}
          </div>
          <div className={styles.marketCashCredit}>
            <span>Cash <strong>{formatMoney(market.totalCashExpenses)}</strong></span>
            <span>Credit <strong>{formatMoney(market.totalCreditExpenses)}</strong></span>
            <span>Overall market expense <strong>{formatMoney(market.totalAmount)}</strong></span>
          </div>
          <div className={styles.marketItemGroups}>
            {CATEGORIES.map((category) => {
              const items = market.categories?.[category.id]?.items || [];
              if (!items.length) return null;
              return (
                <section key={category.id}>
                  <h4>{category.label} <span>{category.bangla}</span></h4>
                  {items.map((item, index) => (
                    <div className={styles.savedItem} key={item.id || `${category.id}-${index}`}>
                      <span>Item {index + 1}</span>
                      <span>Cash {formatMoney(item.cashAmount)}</span>
                      <span>Credit {formatMoney(item.creditAmount)}</span>
                      <strong>{formatMoney(Number(item.cashAmount) + Number(item.creditAmount))}</strong>
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}

function ManagerMealExpenses({ apiBase = "/api/manager", onBack }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [marketFormOpen, setMarketFormOpen] = useState(false);
  const [editingMarket, setEditingMarket] = useState(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [expandedMarketId, setExpandedMarketId] = useState("");
  const [notice, setNotice] = useState("");

  const loadExpenses = useCallback(async () => {
    const data = await apiRequest(`${apiBase}/meal-expenses`);
    setDashboard(data);
    setLoadError("");
    return data;
  }, [apiBase]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    loadExpenses()
      .catch((error) => {
        if (active) setLoadError(error.message || "Unable to load market expenses.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadExpenses]);

  const openNewMarket = () => {
    setEditingMarket(null);
    setMarketFormOpen(true);
    setFormError("");
    setNotice("");
  };

  const editMarket = (market) => {
    setEditingMarket(market);
    setMarketFormOpen(true);
    setFormError("");
    setNotice("");
    setExpandedMarketId(market.id);
  };

  const closeMarketForm = () => {
    if (saving) return;
    setMarketFormOpen(false);
    setEditingMarket(null);
    setFormError("");
  };

  const saveMarket = async (market) => {
    if (saving) return;
    if (!market.date || !market.items.length) {
      setFormError("Choose a market date and add at least one expense item.");
      return;
    }
    setSaving(true);
    setFormError("");
    setNotice("");
    const isEditing = Boolean(editingMarket);
    const path = isEditing
      ? `${apiBase}/meal-markets/${encodeURIComponent(editingMarket.id)}`
      : `${apiBase}/meal-markets`;
    try {
      await apiRequest(path, {
        method: isEditing ? "PUT" : "POST",
        body: market,
      });
      setMarketFormOpen(false);
      setEditingMarket(null);
      setNotice(isEditing ? "Market entry updated." : "Market entry saved.");
    } catch (error) {
      setFormError(error.message || "Unable to save this market entry.");
      setSaving(false);
      return;
    }
    try {
      await loadExpenses();
    } catch (error) {
      setLoadError(`The market was saved, but updated totals could not be loaded: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const deleteMarket = async (market) => {
    if (deletingId || !window.confirm("Delete this market entry? Meal totals and cash balance will be recalculated.")) return;
    setDeletingId(market.id);
    setNotice("");
    try {
      await apiRequest(`${apiBase}/meal-markets/${encodeURIComponent(market.id)}`, { method: "DELETE" });
      setNotice("Market entry deleted.");
      if (expandedMarketId === market.id) setExpandedMarketId("");
    } catch (error) {
      setLoadError(error.message || "Unable to delete this market entry.");
      setDeletingId("");
      return;
    }
    try {
      await loadExpenses();
    } catch (error) {
      setLoadError(`The market was deleted, but updated totals could not be loaded: ${error.message}`);
    } finally {
      setDeletingId("");
    }
  };

  const summary = dashboard?.summary;
  const markets = dashboard?.markets || [];

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headingCopy}>
          <span className={styles.eyebrow}>MEAL FINANCES</span>
          <h1>Meal Expenses</h1>
          <p>Record market trips with cash and credit tracked separately.</p>
        </div>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={16} />
          Manager menu
        </button>
      </header>

      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {loadError && <p className={styles.errorState} role="alert">{loadError}</p>}

      <section className={styles.summaryGrid} aria-label="Meal expense summary">
        <SummaryCard label="Total Meal Expenses" value={summary ? formatMoney(summary.totalMealExpenses) : "—"} Icon={ReceiptText} tone="total" />
        <SummaryCard label="Total Cash Expenses" value={summary ? formatMoney(summary.totalCashExpenses) : "—"} Icon={WalletCards} tone="cash" />
        <SummaryCard label="Total Credit Expenses" value={summary ? formatMoney(summary.totalCreditExpenses) : "—"} Icon={CreditCard} tone="credit" />
        <SummaryCard label="Current Meal Balance" value={summary ? formatMoney(summary.currentMealBalance) : "—"} Icon={CircleDollarSign} tone="balance" />
      </section>
      <p className={styles.balanceNote}>
        Meal balance is recorded deposits minus cash expenses and credit payments actually made. Unpaid credit is not deducted.
      </p>

      <section className={styles.marketSection} aria-labelledby="market-section-title">
        <div className={styles.sectionHeading}>
          <div>
            <span className={styles.eyebrow}>PURCHASE HISTORY</span>
            <h2 id="market-section-title">Market Expenses <span> / বাজারের হিসাব</span></h2>
          </div>
          <button
            type="button"
            className={styles.addMarketButton}
            onClick={marketFormOpen ? closeMarketForm : openNewMarket}
            disabled={saving || Boolean(deletingId)}
          >
            {marketFormOpen ? <X size={19} /> : <Plus size={19} />}
            {marketFormOpen ? "Close" : "Add Market"}
          </button>
        </div>

        <section className={styles.categorySummary} aria-label="Category expense totals">
          {CATEGORIES.map((category) => (
            <div key={category.id}>
              <span>{category.label}</span>
              <strong>{formatMoney(dashboard?.categories?.[category.id]?.total)}</strong>
            </div>
          ))}
          <div className={styles.outstandingTotal}>
            <span>Credit outstanding</span>
            <strong>{summary ? formatMoney(summary.totalCreditExpenses) : "—"}</strong>
          </div>
        </section>

        {marketFormOpen && (
          <MarketForm
            key={editingMarket?.id || "new-market"}
            market={editingMarket}
            saving={saving}
            error={formError}
            onCancel={closeMarketForm}
            onSave={saveMarket}
          />
        )}

        <div className={styles.historyHeading}>
          <h3>Market history</h3>
          <span>{markets.length} {markets.length === 1 ? "market" : "markets"}</span>
        </div>
        {loading ? (
          <div className={styles.stateCard} role="status">Loading market history...</div>
        ) : markets.length ? (
          <div className={styles.marketList}>
            {markets.map((market) => (
              <div key={market.id}>
                <MarketCard
                  market={market}
                  expanded={expandedMarketId === market.id}
                  busy={saving || Boolean(deletingId)}
                  onToggle={() => setExpandedMarketId((current) => current === market.id ? "" : market.id)}
                  onEdit={() => editMarket(market)}
                  onDelete={() => deleteMarket(market)}
                />
              </div>
            ))}
          </div>
        ) : (
          <div className={styles.emptyState}>
            {loadError ? "Market history is unavailable until the dashboard can be loaded." : "No market entries yet. Add a market to record today's purchases."}
          </div>
        )}
      </section>
    </section>
  );
}

export default ManagerMealExpenses;
