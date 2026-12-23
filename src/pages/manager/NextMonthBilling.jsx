import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Calculator, Minus, Pencil, Plus, Save, X } from "lucide-react";

import { apiRequest } from "../../api/client";
import profileFallback from "../../assets/profile.png";
import styles from "../../css/NextMonthBilling.module.css";

const BUSINESS_TIME_ZONE = "Asia/Dhaka";
const CHARGE_FIELDS = [
  { field: "wifiAmount", label: "WiFi" },
  { field: "electricityAmount", label: "Electricity" },
  { field: "gasAmount", label: "Gas" },
  { field: "khalaAmount", label: "Khala" },
  { field: "otherAmount", label: "Other" },
  { field: "feastMealAmount", label: "Feast Meal" },
];
const MINIMUM_MEAL_FIELD = { field: "minimumMealCount", label: "Minimum Meal" };
const ALL_EDIT_FIELDS = [...CHARGE_FIELDS, MINIMUM_MEAL_FIELD];

const getMonthKey = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}`;
};

const getNextMonthKey = () => {
  const [year, month] = getMonthKey().split("-").map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 7);
};

const getMonthLabel = (month) => {
  if (!month) return "Next month";
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatMoney = (value) => `৳${Number(value || 0).toLocaleString("en-BD", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;

const toMinorUnits = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const scaled = amount * 100;
  const minor = Math.round(scaled);
  return Math.abs(scaled - minor) <= 1e-7 ? minor : null;
};

const resolveProfileImage = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:5000" : "")
  ).replace(/\/+$/, "");
  return apiBase ? `${apiBase}${value.startsWith("/") ? "" : "/"}${value}` : value;
};

function MemberAvatar({ record }) {
  const [failed, setFailed] = useState(false);
  const image = resolveProfileImage(record.profileImage);
  useEffect(() => setFailed(false), [image]);
  return (
    <img
      className={styles.memberAvatar}
      src={!failed && image ? image : profileFallback}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const recordStamp = (records) => JSON.stringify(records.map((record) => ({
  id: record.id,
  wifiAmount: record.wifiAmount,
  electricityAmount: record.electricityAmount,
  gasAmount: record.gasAmount,
  khalaAmount: record.khalaAmount,
  otherAmount: record.otherAmount,
  feastMealAmount: record.feastMealAmount,
  minimumMealCount: record.minimumMealCount,
  notes: record.notes,
})));

function NextMonthBilling({ apiBase = "/api/manager", onBack, preparedBy }) {
  const reduceMotion = useReducedMotion();
  const [billingMonth] = useState(getNextMonthKey);
  const [records, setRecords] = useState([]);
  const [authorizedBlocks, setAuthorizedBlocks] = useState([]);
  const [currentPreparedBy, setCurrentPreparedBy] = useState("");
  const [blockFilter, setBlockFilter] = useState("all");
  const [editingId, setEditingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [notice, setNotice] = useState("");
  const savedStamp = useRef("");
  const [bulk, setBulk] = useState({
    field: "wifiAmount",
    scope: "both",
    method: "same",
    amount: "",
  });
  const [bulkOpen, setBulkOpen] = useState(false);

  const loadBilling = useCallback(async () => {
    setLoading(true);
    setPageError("");
    setValidationError("");
    try {
      const result = await apiRequest(
        `${apiBase}/next-month-billing?month=${encodeURIComponent(billingMonth)}`
      );
      const nextRecords = (result.members || []).map((member) => ({
        ...member,
        wifiAmount: member.wifiAmount ?? 0,
        electricityAmount: member.electricityAmount ?? 0,
        gasAmount: member.gasAmount ?? 0,
        khalaAmount: member.khalaAmount ?? 0,
        otherAmount: member.otherAmount ?? 0,
        feastMealAmount: member.feastMealAmount ?? 0,
        minimumMealCount: member.minimumMealCount ?? 0,
        notes: member.notes ?? "",
      }));
      setRecords(nextRecords);
      setAuthorizedBlocks(result.authorizedBlocks || []);
      setCurrentPreparedBy(result.preparedBy || "");
      setEditingId("");
      savedStamp.current = recordStamp(nextRecords);
    } catch (error) {
      setPageError(error?.data?.message || error.message || "Unable to load billing data.");
      savedStamp.current = "";
    } finally {
      setLoading(false);
    }
  }, [apiBase, billingMonth]);

  useEffect(() => {
    loadBilling();
  }, [loadBilling]);

  const totals = useMemo(() => Object.fromEntries(CHARGE_FIELDS.map(({ field }) => [
    field,
    records.reduce((sum, record) => sum + (Number(record[field]) || 0), 0),
  ])), [records]);
  const grandTotal = CHARGE_FIELDS.reduce((sum, { field }) => sum + (totals[field] || 0), 0);
  const hasUnsavedChanges = Boolean(savedStamp.current) && recordStamp(records) !== savedStamp.current;

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const visibleRecords = useMemo(() => {
    return records.filter((record) => (
      blockFilter === "all" || record.block === blockFilter
    ));
  }, [records, blockFilter]);

  const changeRecord = (memberId, field, value) => {
    setRecords((current) => current.map((record) => (
      record.id === memberId ? { ...record, [field]: value } : record
    )));
    setNotice("");
  };

  const getRecordTotal = (record) => CHARGE_FIELDS.reduce(
    (sum, { field }) => sum + (Number(record[field]) || 0),
    0
  );

  const saveRecords = async (nextRecords, successMessage) => {
    setSaving(true);
    setValidationError("");
    setNotice("");
    try {
      await apiRequest(`${apiBase}/next-month-billing`, {
        method: "PUT",
        body: {
          billingMonth,
          records: nextRecords.map((record) => ({
            memberId: record.id,
            wifiAmount: Number(record.wifiAmount || 0),
            electricityAmount: Number(record.electricityAmount || 0),
            gasAmount: Number(record.gasAmount || 0),
            khalaAmount: Number(record.khalaAmount || 0),
            otherAmount: Number(record.otherAmount || 0),
            feastMealAmount: Number(record.feastMealAmount || 0),
            minimumMealCount: Number(record.minimumMealCount || 0),
            notes: record.notes || "",
          })),
        },
      });
      savedStamp.current = recordStamp(nextRecords);
      setEditingId("");
      setNotice(successMessage);
      return true;
    } catch (error) {
      setValidationError(error?.data?.message || error.message || "Unable to save billing changes.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const saveMember = async (record) => {
    for (const { field } of CHARGE_FIELDS) {
      const minor = toMinorUnits(record[field]);
      if (minor === null) {
        setValidationError("Every charge must be a valid non-negative BDT amount with up to two decimal places.");
        return;
      }
    }
    const minimumMealCount = Number(record.minimumMealCount);
    if (!Number.isSafeInteger(minimumMealCount) || minimumMealCount < 0) {
      setValidationError("Minimum Meal must be a non-negative whole number.");
      return;
    }
    await saveRecords(records, `Billing saved for ${record.name}.`);
  };

  const applyBulk = async () => {
    const targets = records.filter((record) => (
      bulk.scope === "both" ||
      record.block === bulk.scope
    ));
    if (!targets.length) {
      setValidationError("No active members exist in the selected block.");
      return;
    }
    const targetIds = new Set(targets.map((record) => record.id));
    let next = records.map((record) => ({ ...record }));

    if (bulk.field === "minimumMealCount") {
      const mealCount = Number(bulk.amount);
      if (!Number.isSafeInteger(mealCount) || mealCount < 0) {
        setValidationError("Minimum Meal must be a non-negative whole number.");
        return;
      }
      next = next.map((record) => (
        targetIds.has(record.id) ? { ...record, minimumMealCount: mealCount } : record
      ));
    } else {
      const amountMinor = toMinorUnits(bulk.amount);
      if (amountMinor === null) {
        setValidationError("Enter a valid non-negative bulk amount with up to two decimal places.");
        return;
      }
      if (bulk.method === "equal") {
      const base = Math.floor(amountMinor / targets.length);
      const remainder = amountMinor % targets.length;
      next = next.map((record) => {
        if (!targetIds.has(record.id)) return record;
        const index = targets.findIndex((target) => target.id === record.id);
        return { ...record, [bulk.field]: (base + (index < remainder ? 1 : 0)) / 100 };
      });
      } else {
        next = next.map((record) => (
          targetIds.has(record.id) ? { ...record, [bulk.field]: amountMinor / 100 } : record
        ));
      }
    }

    setRecords(next);
    const saved = await saveRecords(next, "Bulk billing setup saved.");
    if (saved) {
      setBulk({
        field: "wifiAmount",
        scope: "both",
        method: "same",
        amount: "",
      });
      setBulkOpen(false);
    }
  };

  const leavePage = () => {
    if (hasUnsavedChanges && !window.confirm("Leave this page and discard unsaved billing changes?")) return;
    onBack?.();
  };

  if (loading) {
    return <section className={styles.page}><div className={styles.state}>Loading next month billing…</div></section>;
  }

  if (pageError) {
    return (
      <section className={styles.page}>
        <div className={styles.stateError} role="alert">
          <strong>Could not load billing data</strong>
          <span>{pageError}</span>
          <button type="button" onClick={loadBilling}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div className={styles.headerTop}>
          <div>
            <span className={styles.eyebrow}>MANAGER FINANCE</span>
            <h1>Next Month Billing</h1>
            <p>Monthly Basics prepared for each active hostel member.</p>
          </div>
          <button type="button" className={styles.backButton} onClick={leavePage}>
            <ArrowLeft size={16} /> Manager menu
          </button>
        </div>
        <div className={styles.contextBar}>
          <label>
            <span>Billing month</span>
            <input type="month" value={billingMonth} readOnly aria-readonly="true" />
          </label>
          <div><span>Prepared by</span><strong>{preparedBy || currentPreparedBy || "Current Manager"}</strong></div>
          <div><span>Preparing for</span><strong>{getMonthLabel(billingMonth)}</strong></div>
        </div>
      </header>

      <section className={styles.summarySection} aria-label="Billing totals">
        <article className={`${styles.summaryCard} ${styles.grandTotal}`}>
          <span>Overall total</span>
          <strong>{formatMoney(grandTotal)}</strong>
          <small>All Monthly Basics</small>
        </article>
        {CHARGE_FIELDS.map(({ field, label }) => (
          <article className={styles.summaryCard} key={field}>
            <span>{label} total</span>
            <strong>{formatMoney(totals[field])}</strong>
            <small>Block A {formatMoney(records.filter((record) => record.block === "A").reduce((sum, record) => sum + (Number(record[field]) || 0), 0))} · Block B {formatMoney(records.filter((record) => record.block === "B").reduce((sum, record) => sum + (Number(record[field]) || 0), 0))}</small>
          </article>
        ))}
      </section>

      <motion.section className={styles.panel} layout transition={{ layout: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>Bulk billing setup</h2>
            <p>Apply one billing type to a block, or to both blocks at once.</p>
          </div>
          <motion.button
            type="button"
            className={styles.expandIcon}
            aria-expanded={bulkOpen}
            title={bulkOpen ? "Collapse bulk billing setup" : "Expand bulk billing setup"}
            onClick={() => setBulkOpen((open) => !open)}
            whileTap={reduceMotion ? undefined : { scale: 0.88 }}
            animate={{ rotate: bulkOpen ? 180 : 0 }}
            transition={{ duration: 0.22, type: "spring", stiffness: 260, damping: 22 }}
          >
            {bulkOpen ? <Minus size={18} /> : <Plus size={18} />}
          </motion.button>
        </div>
        <motion.div
          className={styles.bulkCollapse}
          animate={{
            gridTemplateRows: bulkOpen ? "1fr" : "0fr",
            opacity: bulkOpen ? 1 : 0,
          }}
          transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className={styles.bulkCollapseInner}>
            <div className={styles.bulkGrid}>
          <label>
            <span>Billing type</span>
            <select value={bulk.field} onChange={(event) => setBulk((current) => ({ ...current, field: event.target.value }))}>
              {ALL_EDIT_FIELDS.map(({ field, label }) => <option value={field} key={field}>{label}</option>)}
            </select>
          </label>
          <label>
            <span>Member block</span>
            <select value={bulk.scope} onChange={(event) => setBulk((current) => ({ ...current, scope: event.target.value }))}>
              <option value="A">Block A</option>
              <option value="B">Block B</option>
              <option value="both">Both blocks</option>
            </select>
          </label>
          <label>
            <span>Distribution</span>
            <select value={bulk.method} onChange={(event) => setBulk((current) => ({ ...current, method: event.target.value }))}>
              {bulk.field === "minimumMealCount"
                ? <option value="same">Same meal count for everyone</option>
                : <>
                    <option value="same">Same amount for everyone</option>
                    <option value="equal">Equal share of total balance</option>
                  </>}
            </select>
          </label>
          <label>
            <span>{bulk.field === "minimumMealCount" ? "Minimum meal count" : "Balance amount (BDT)"}</span>
            <span className={bulk.field === "minimumMealCount" ? styles.countInput : styles.bulkMoney}>
              {bulk.field !== "minimumMealCount" && <b>৳</b>}
              <input
                type="number"
                min="0"
                step={bulk.field === "minimumMealCount" ? "1" : "0.01"}
                value={bulk.amount}
                onChange={(event) => setBulk((current) => ({ ...current, amount: event.target.value }))}
              />
            </span>
          </label>
          <button type="button" className={styles.applyButton} disabled={saving} onClick={applyBulk}>
            <Calculator size={16} /> Apply & Save
          </button>
            </div>
          </div>
        </motion.div>
      </motion.section>

      <section className={styles.panel}>
        <div className={styles.sectionHeading}>
          <div>
            <h2>Member-wise charges</h2>
            <p>Block A and Block B members are listed separately. Edit each member to set or change amounts.</p>
          </div>
        </div>
        <div className={styles.tableTools}>
          <label className={styles.filterBox}>
            <span>Block</span>
            <select value={blockFilter} onChange={(event) => setBlockFilter(event.target.value)}>
              <option value="all">All assigned blocks</option>
              {authorizedBlocks.map((block) => <option value={block} key={block}>Block {block}</option>)}
            </select>
          </label>
        </div>

        {["A", "B"].filter((block) => blockFilter === "all" || blockFilter === block).map((block) => {
          const blockRecords = visibleRecords.filter((record) => record.block === block);
          if (!blockRecords.length) return null;
          return (
            <motion.div
              className={styles.blockTable}
              key={block}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className={styles.blockHeading}>
                <strong>Block {block}</strong>
                <span>{blockRecords.length} active member{blockRecords.length === 1 ? "" : "s"}</span>
              </div>
              <div className={styles.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>Member</th>
                      {CHARGE_FIELDS.map(({ field, label }) => <th key={field}>{label}</th>)}
                      <th>Minimum Meal</th>
                      <th>Total</th>
                      <th>Notes</th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                    {blockRecords.map((record, rowIndex) => {
                      const editing = editingId === record.id;
                      return (
                        <motion.tr
                          key={record.id}
                          initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.18, delay: reduceMotion ? 0 : Math.min(rowIndex * 0.025, 0.18) }}
                        >
                          <td>
                            <div className={styles.memberIdentity}>
                              <MemberAvatar record={record} />
                              <span>
                                <strong>{record.name}</strong>
                                <small>{record.memberId} · Room {record.room}</small>
                              </span>
                            </div>
                          </td>
                          {CHARGE_FIELDS.map(({ field, label }) => (
                            <td key={field}>
                              {editing ? (
                                <span className={styles.moneyInput}>
                                  <b>৳</b>
                                  <input type="number" min="0" step="0.01" value={record[field]} aria-label={`${label} for ${record.name}`} onChange={(event) => changeRecord(record.id, field, event.target.value)} />
                                </span>
                              ) : (
                                <span className={styles.readAmount}>{formatMoney(record[field])}</span>
                              )}
                            </td>
                          ))}
                          <td>
                            {editing ? (
                              <span className={styles.countInput}>
                                <input
                                  type="number"
                                  min="0"
                                  value={record.minimumMealCount}
                                  step="1"
                                  aria-label={`Minimum Meal for ${record.name}`}
                                  onChange={(event) => changeRecord(record.id, "minimumMealCount", event.target.value)}
                                />
                              </span>
                            ) : (
                              <span className={styles.readAmount}>{record.minimumMealCount}</span>
                            )}
                          </td>
                          <td className={styles.memberTotal}>{formatMoney(getRecordTotal(record))}</td>
                          <td>
                            {editing ? (
                              <input className={styles.notesInput} type="text" maxLength="500" value={record.notes || ""} onChange={(event) => changeRecord(record.id, "notes", event.target.value)} placeholder="Optional notes" />
                            ) : (
                              <span className={record.notes ? styles.noteText : styles.noNote}>{record.notes || "No notes"}</span>
                            )}
                          </td>
                          <td className={styles.actionsCell}>
                            {editing ? (
                              <div className={styles.editActions}>
                                <button type="button" className={styles.saveIcon} title={`Save ${record.name}`} aria-label={`Save ${record.name}`} disabled={saving} onClick={() => saveMember(record)}>
                                  <Save size={17} />
                                </button>
                                <button type="button" className={styles.cancelIcon} title="Cancel editing" aria-label="Cancel editing" onClick={() => { setEditingId(""); loadBilling(); }}>
                                  <X size={17} />
                                </button>
                              </div>
                            ) : (
                              <button type="button" className={styles.editIcon} title={`Edit ${record.name}`} aria-label={`Edit ${record.name}`} onClick={() => setEditingId(record.id)}>
                                <Pencil size={17} />
                              </button>
                            )}
                          </td>
                        </motion.tr>
                      );
                    })}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </motion.div>
          );
        })}

        {!visibleRecords.length && (
          <div className={styles.emptyState}>No active members match this search or block filter.</div>
        )}
      </section>

      {(validationError || notice) && (
        <div className={validationError ? styles.validationError : styles.successNotice} role={validationError ? "alert" : "status"}>
          {validationError || notice}
        </div>
      )}
      {hasUnsavedChanges && <div className={styles.unsavedWarning}>Unsaved changes</div>}
    </section>
  );
}

export default NextMonthBilling;
