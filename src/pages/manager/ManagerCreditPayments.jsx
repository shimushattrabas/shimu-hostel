import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CreditCard,
  Plus,
  WalletCards,
  X,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import { getDateKeyInTimeZone } from "../meals/mealDate";
import styles from "../../css/ManagerCreditPayments.module.css";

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

function SummaryCard({ label, value, Icon, tone }) {
  return (
    <article className={`${styles.summaryCard} ${styles[tone]}`}>
      <span className={styles.summaryIcon}><Icon size={19} /></span>
      <span className={styles.summaryLabel}>{label}</span>
      <strong className={styles.summaryValue}>{value}</strong>
    </article>
  );
}

function PaymentForm({ category, remaining, markets, saving, error, onCancel, onSave }) {
  const [date, setDate] = useState(getDateKeyInTimeZone());
  const [amount, setAmount] = useState("");
  const [marketId, setMarketId] = useState("");
  const [idempotencyKey] = useState(createRequestKey);
  const marketOptions = markets.filter((market) => (
    (market.categories?.[category.id]?.totalCredit || 0) > 0
  ));
  const afterPayment = Math.max(0, Number(remaining) - (Number(amount) || 0));

  const submit = (event) => {
    event.preventDefault();
    onSave({
      category: category.id,
      date,
      amount,
      marketId: marketId || undefined,
      idempotencyKey,
    });
  };

  return (
    <form className={styles.paymentForm} onSubmit={submit}>
      <div className={styles.remainingCallout}>
        <span>Outstanding before payment</span>
        <strong>{formatMoney(remaining)}</strong>
      </div>
      <div className={styles.formFields}>
        <label className={styles.formField}>
          <span>Payment date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        <label className={styles.formField}>
          <span>Payment amount</span>
          <span className={styles.amountInput}>
            <span>৳</span>
            <input
              type="number"
              min="0.01"
              max={remaining}
              step="0.01"
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </span>
        </label>
        {marketOptions.length > 0 && (
          <label className={`${styles.formField} ${styles.marketField}`}>
            <span>Related market <small>Optional</small></span>
            <select value={marketId} onChange={(event) => setMarketId(event.target.value)}>
              <option value="">Not linked to a specific market</option>
              {marketOptions.map((market) => (
                <option key={market.id} value={market.id}>
                  {formatDate(market.date)}{market.title ? ` · ${market.title}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className={styles.afterPayment}>
        <span>Remaining after payment</span>
        <strong>{formatMoney(afterPayment)}</strong>
      </div>
      {error && <p className={styles.inlineError} role="alert">{error}</p>}
      <div className={styles.formActions}>
        <button type="button" className={styles.cancelButton} onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button
          type="submit"
          className={styles.saveButton}
          disabled={saving || !amount || Number(amount) <= 0 || Number(amount) > Number(remaining)}
        >
          {saving ? "Saving..." : "Save Payment"}
        </button>
      </div>
    </form>
  );
}

function ManagerCreditPayments({ apiBase = "/api/manager", onBack }) {
  const [dashboard, setDashboard] = useState(null);
  const [markets, setMarkets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeCategory, setActiveCategory] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async () => {
    const [creditData, expenseData] = await Promise.all([
      apiRequest(`${apiBase}/credit-payments`),
      apiRequest(`${apiBase}/meal-expenses`),
    ]);
    setDashboard(creditData);
    setMarkets(expenseData.markets || []);
    setLoadError("");
  }, [apiBase]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    loadData()
      .catch((error) => {
        if (active) setLoadError(error.message || "Unable to load credit payments.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadData]);

  const savePayment = async (payment) => {
    if (saving || !activeCategory) return;
    const amount = Number(payment.amount);
    const remaining = Number(dashboard?.categories?.[activeCategory]?.remaining || 0);
    if (!payment.date || !Number.isFinite(amount) || amount <= 0 || amount > remaining) {
      setFormError(amount > remaining
        ? "Payment cannot exceed the remaining outstanding credit."
        : "Enter a valid payment date and amount.");
      return;
    }
    setSaving(true);
    setFormError("");
    setNotice("");
    try {
      await apiRequest(`${apiBase}/credit-payments`, {
        method: "POST",
        body: payment,
      });
      setActiveCategory("");
      setNotice("Credit payment saved. Meal balance has been updated.");
    } catch (error) {
      setFormError(error.message || "Unable to save this credit payment.");
      setSaving(false);
      return;
    }
    try {
      await loadData();
    } catch (error) {
      setLoadError(`Payment was saved, but updated totals could not be loaded: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const openForm = (categoryId) => {
    setActiveCategory(categoryId);
    setFormError("");
    setNotice("");
  };

  const closeForm = () => {
    if (saving) return;
    setActiveCategory("");
    setFormError("");
  };

  const summary = dashboard?.summary;

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headingCopy}>
          <span className={styles.eyebrow}>MEAL FINANCES</span>
          <h1>Credit Payments <span>/ বাকি পরিশোধ</span></h1>
          <p>Record payments against outstanding market credit.</p>
        </div>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={16} />
          Manager menu
        </button>
      </header>

      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {loadError && <p className={styles.errorState} role="alert">{loadError}</p>}

      <section className={styles.summaryGrid} aria-label="Credit payment summary">
        <SummaryCard
          label="Total Outstanding Credit"
          value={summary ? formatMoney(summary.totalCredit) : "—"}
          Icon={CreditCard}
          tone="outstanding"
        />
        <SummaryCard
          label="Total Credit Paid"
          value={summary ? formatMoney(summary.totalPaid) : "—"}
          Icon={WalletCards}
          tone="paid"
        />
        <SummaryCard
          label="Remaining Outstanding Credit"
          value={summary ? formatMoney(summary.totalOutstanding) : "—"}
          Icon={CreditCard}
          tone="remaining"
        />
      </section>
      <p className={styles.balanceNote}>
        Payments reduce outstanding credit and meal balance by the amount paid. Original market purchases remain unchanged.
      </p>

      <section className={styles.categoryGrid} aria-label="Outstanding credit by category">
        {CATEGORIES.map((category) => {
          const totals = dashboard?.categories?.[category.id];
          const isOpen = activeCategory === category.id;
          const payments = totals?.payments || [];
          return (
            <article className={`${styles.categoryCard} ${isOpen ? styles.categoryOpen : ""}`} key={category.id}>
              <div className={styles.categoryHeading}>
                <div className={styles.categoryTitle}>
                  <h2>{category.label}</h2>
                  <span>{category.bangla}</span>
                </div>
                <button
                  type="button"
                  className={styles.addButton}
                  aria-label={`Add ${category.label} credit payment`}
                  aria-expanded={isOpen}
                  disabled={saving || !Number(totals?.remaining)}
                  onClick={() => (isOpen ? closeForm() : openForm(category.id))}
                >
                  {isOpen ? <X size={18} /> : <Plus size={18} />}
                </button>
              </div>
              <div className={styles.categoryAmounts}>
                <div>
                  <span>Total credit</span>
                  <strong>{formatMoney(totals?.totalCredit)}</strong>
                </div>
                <div>
                  <span>Paid</span>
                  <strong>{formatMoney(totals?.totalPaid)}</strong>
                </div>
                <div className={styles.categoryRemaining}>
                  <span>Remaining</span>
                  <strong>{formatMoney(totals?.remaining)}</strong>
                </div>
              </div>
              {isOpen && (
                <PaymentForm
                  key={category.id}
                  category={category}
                  remaining={totals?.remaining || 0}
                  markets={markets}
                  saving={saving}
                  error={formError}
                  onCancel={closeForm}
                  onSave={savePayment}
                />
              )}
              <div className={styles.paymentHistory}>
                <h3>Payment history <span>{payments.length}</span></h3>
                {loading ? (
                  <div className={styles.historyState}>Loading payments...</div>
                ) : payments.length ? (
                  <ul>
                    {payments.map((payment) => (
                      <li key={payment.id}>
                        <div>
                          <strong>{formatDate(payment.date)}</strong>
                          {payment.marketId && (
                            <small>
                              {markets.find((market) => market.id === payment.marketId)?.title || "Linked market"}
                            </small>
                          )}
                        </div>
                        <span>
                          Paid <strong>{formatMoney(payment.amount)}</strong>
                        </span>
                        <span>
                          Remaining <strong>{formatMoney(payment.remainingAfterPayment)}</strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className={styles.historyState}>
                    {loading ? "Loading payments..." : "No payments recorded for this category."}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </section>
      {!loading && !dashboard && !loadError && (
        <div className={styles.emptyState}>No credit payment data is available.</div>
      )}
    </section>
  );
}

export default ManagerCreditPayments;
