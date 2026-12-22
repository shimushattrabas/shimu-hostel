import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronDown,
  Clock3,
  Edit3,
  RefreshCw,
  Save,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import RiceQuantitySelect from "../../components/common/RiceQuantitySelect";
import styles from "../../css/ManagerCheckIns.module.css";

const MEAL_LABELS = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

const resolveImageUrl = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:5000" : "")
  ).replace(/\/+$/, "");
  return apiBase ? `${apiBase}${value.startsWith("/") ? "" : "/"}${value}` : value;
};

function MemberAvatar({ entry }) {
  const [failed, setFailed] = useState(false);
  const image = resolveImageUrl(entry.profileImage);

  useEffect(() => setFailed(false), [image]);

  if (!image || failed) {
    return <span className={styles.avatarFallback} aria-hidden="true">{entry.name?.trim().charAt(0).toUpperCase() || "M"}</span>;
  }
  return (
    <img
      className={styles.avatar}
      src={image}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const formatDate = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatQuantity = (value) => Number(value || 0).toLocaleString("en", {
  maximumFractionDigits: 4,
});

const getCheckInTitle = (checkIn) => (
  checkIn.activityType === "meal"
    ? `${MEAL_LABELS[checkIn.mealSlot] || "Meal"} Check-in`
    : `${checkIn.activityType || "Activity"} Check-in`
);

const entrySignature = (entries) => JSON.stringify(entries.map((entry) => ({
  userId: entry.userId,
  actual: entry.actual,
})));

const getTotals = (entries, key) => entries.reduce((totals, entry) => {
  for (const field of ["mealCount", "riceCount", "guestMealCount", "guestRiceCount"]) {
    totals[field] += Number(entry[key]?.[field] || 0);
  }
  if (entry[key]?.mealCount > 0) totals.members += 1;
  return totals;
}, { members: 0, mealCount: 0, riceCount: 0, guestMealCount: 0, guestRiceCount: 0 });

function ManagerCheckIns({ onBack }) {
  const [checkIns, setCheckIns] = useState([]);
  const [active, setActive] = useState(null);
  const [draftEntries, setDraftEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingDetailId, setLoadingDetailId] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmingId, setConfirmingId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadCheckIns = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/manager/check-ins");
      setCheckIns(data.checkIns || []);
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to load pending check-ins.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCheckIns();
  }, [loadCheckIns]);

  const isDirty = useMemo(
    () => Boolean(active && entrySignature(active.entries) !== entrySignature(draftEntries)),
    [active, draftEntries]
  );
  const actualValuesValid = draftEntries.every(({ actual }) => (
    Number.isInteger(actual.mealCount) &&
    actual.mealCount >= 0 &&
    Number.isFinite(actual.riceCount) &&
    actual.riceCount >= 0 &&
    (actual.mealCount > 0 || actual.riceCount === 0) &&
    Number.isInteger(actual.guestMealCount) &&
    actual.guestMealCount >= 0 &&
    actual.guestMealCount <= 5 &&
    Number.isFinite(actual.guestRiceCount) &&
    actual.guestRiceCount >= 0 &&
    (actual.guestMealCount > 0 || actual.guestRiceCount === 0)
  ));
  const liveTotals = useMemo(() => getTotals(draftEntries, "actual"), [draftEntries]);

  const closeDetails = () => {
    if (isDirty && !window.confirm("Discard unsaved check-in corrections?")) return false;
    setActive(null);
    setDraftEntries([]);
    setError("");
    return true;
  };

  const openCheckIn = async (id) => {
    if (loadingDetailId) return;
    if (active?.id === id) {
      closeDetails();
      return;
    }
    if (active && !closeDetails()) return;

    setLoadingDetailId(id);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest(`/api/manager/check-ins/${id}`);
      setActive(data.checkIn);
      setDraftEntries([...data.checkIn.entries].sort((a, b) => {
        const aTime = a.requestCreatedAt ? new Date(a.requestCreatedAt).getTime() : 0;
        const bTime = b.requestCreatedAt ? new Date(b.requestCreatedAt).getTime() : 0;
        return aTime === bTime ? 0 : aTime - bTime;
      }));
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to open this check-in.");
    } finally {
      setLoadingDetailId("");
    }
  };

  const updateEntry = (userId, field, value, related = {}) => {
    setDraftEntries((current) => current.map((entry) => (
      entry.userId === userId
        ? {
          ...entry,
          actual: {
            ...entry.actual,
            [field]: value,
            ...related,
            ...(field === "mealCount" && value === 0 ? { riceCount: 0 } : {}),
            ...(field === "guestMealCount" && value === 0 ? { guestRiceCount: 0 } : {}),
          },
        }
        : entry
    )));
    setNotice("");
  };

  const saveChanges = async () => {
    if (!active || !isDirty || !actualValuesValid) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest(`/api/manager/check-ins/${active.id}`, {
        method: "PUT",
        body: {
          updatedAt: active.updatedAt,
          entries: draftEntries.map(({ userId, actual }) => ({ userId, actual })),
        },
      });
      setActive(data.checkIn);
      setDraftEntries(data.checkIn.entries);
      setNotice("Corrections saved. Review the totals, then confirm the check-in.");
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to save check-in corrections.");
    } finally {
      setSaving(false);
    }
  };

  const confirmCheckIn = async () => {
    if (!active || isDirty || !actualValuesValid ||
      !window.confirm("Confirm this check-in and add its actual values to meal records?")) return;
    setConfirming(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/manager/check-ins/${active.id}/confirm`, { method: "POST" });
      setCheckIns((current) => current.filter((item) => item.id !== active.id));
      setActive(null);
      setDraftEntries([]);
      setNotice("Check-in confirmed. Actual meal records and audit history were saved.");
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to confirm this check-in.");
    } finally {
      setConfirming(false);
    }
  };

  const confirmFromCard = async (checkIn) => {
    if (!window.confirm(`Confirm ${getCheckInTitle(checkIn)} for Block ${checkIn.block}?`)) return;
    if (active && !closeDetails()) return;
    setConfirmingId(checkIn.id);
    setError("");
    setNotice("");
    try {
      await apiRequest(`/api/manager/check-ins/${checkIn.id}/confirm`, { method: "POST" });
      setCheckIns((current) => current.filter((item) => item.id !== checkIn.id));
      setNotice(`${getCheckInTitle(checkIn)} confirmed.`);
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to confirm this check-in.");
    } finally {
      setConfirmingId("");
    }
  };

  const navigateBack = () => {
    if (active && !closeDetails()) return;
    onBack?.();
  };

  return (
    <motion.section
      className={styles.page}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
    >
      <header className={styles.header}>
        <div className={styles.listHeading}>
          <div className={styles.headingCopy}>
            <span className={styles.eyebrow}>MANAGER WORKSPACE</span>
            <h1>Meal Check-ins</h1>
            <p>
              Review requests and confirm actual meals served. Breakfast opens after 8:30 AM,
              lunch after 12:30 PM, and dinner after 6:00 PM (Asia/Dhaka).
            </p>
          </div>
          <div className={styles.headingActions}>
            <button type="button" className={styles.refreshButton} onClick={loadCheckIns} disabled={loading}>
              <RefreshCw size={15} className={loading ? styles.spinning : ""} />
              Refresh
            </button>
            {onBack && (
              <button type="button" className={styles.backButton} onClick={navigateBack}>
                <ArrowLeft size={15} />
                Back
              </button>
            )}
          </div>
        </div>
      </header>

      {error && <div className={styles.error} role="alert">{error}</div>}
      {notice && <div className={styles.notice} role="status">{notice}</div>}
      {loading ? (
        <div className={styles.emptyState} role="status">
          <Clock3 size={19} />
          <span>Loading pending check-ins…</span>
        </div>
      ) : checkIns.length === 0 ? (
        <div className={styles.emptyState} role="status">
          <CheckCheck size={21} />
          <strong>No pending check-ins</strong>
          <span>All caught up! Scheduled check-ins will appear here when they become available.</span>
        </div>
      ) : (
        <div className={styles.checkInList}>
          {checkIns.map((checkIn) => {
            const expanded = active?.id === checkIn.id;
            const detailLoading = loadingDetailId === checkIn.id;
            const mealTheme = styles[`theme${checkIn.mealSlot?.charAt(0).toUpperCase()}${checkIn.mealSlot?.slice(1)}`] || "";
            return (
              <article className={`${styles.checkInCard} ${mealTheme}`} key={checkIn.id}>
                <div className={styles.checkInTop}>
                  <button
                    type="button"
                    className={styles.summaryButton}
                    onClick={() => openCheckIn(checkIn.id)}
                    disabled={Boolean(loadingDetailId)}
                    aria-expanded={expanded}
                    aria-controls={`check-in-detail-${checkIn.id}`}
                  >
                    <span className={styles.checkInMain}>
                      <span className={styles.checkInTitleRow}>
                        <strong>{getCheckInTitle(checkIn)} · Block {checkIn.block}</strong>
                        <span className={styles.pendingBadge}>
                          {checkIn.status === "confirmed" ? "Confirmed" : "Pending"}
                        </span>
                      </span>
                      <small>{formatDate(checkIn.date)}</small>
                      <span className={styles.checkInSummary}>
                        <span className={styles.summaryMetric}>
                          <strong>Expected meals</strong>
                          <b>{formatQuantity(checkIn.expectedTotals.meals + checkIn.expectedTotals.guestMeals)}</b>
                        </span>
                        <span className={styles.summaryMetric}>
                          <strong>Expected rice</strong>
                          <b>{formatQuantity(checkIn.expectedTotals.rice + checkIn.expectedTotals.guestRice)}</b>
                        </span>
                      </span>
                    </span>
                    <ChevronDown className={`${styles.expandIcon} ${expanded ? styles.expanded : ""}`} size={17} />
                  </button>
                  <div className={styles.checkInActions}>
                    <button
                      type="button"
                      className={styles.editButton}
                      onClick={() => openCheckIn(checkIn.id)}
                      disabled={Boolean(loadingDetailId) || confirmingId === checkIn.id}
                    >
                      <Edit3 size={14} />
                      {detailLoading ? "Loading…" : expanded ? "Close details" : "Edit Data"}
                    </button>
                    {!expanded && (
                      <button
                        type="button"
                        className={styles.checkInConfirmButton}
                        onClick={() => confirmFromCard(checkIn)}
                        disabled={Boolean(confirmingId) || Boolean(active)}
                      >
                        <Check size={14} />
                        {confirmingId === checkIn.id ? "Confirming…" : "Confirm"}
                      </button>
                    )}
                  </div>
                </div>

                <AnimatePresence initial={false}>
                  {expanded && active && (
                    <motion.div
                      id={`check-in-detail-${checkIn.id}`}
                      className={styles.detailPanel}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: "easeOut" }}
                    >
                      <div className={styles.detailHeading}>
                        <div>
                          <strong>{getCheckInTitle(active)} · Block {active.block}</strong>
                          <span>{formatDate(active.date)}</span>
                        </div>
                        <button type="button" className={styles.collapseButton} onClick={closeDetails}>
                          <ChevronDown size={14} className={styles.expanded} />
                          Close details
                        </button>
                      </div>

                      <section className={styles.totalsCard} aria-label="Meal check-in totals">
                        <div><span>Members served</span><strong>{liveTotals.members}</strong></div>
                        <div><span>Meals</span><strong>{formatQuantity(liveTotals.mealCount)}</strong></div>
                        <div><span>Rice</span><strong>{formatQuantity(liveTotals.riceCount)}</strong></div>
                        <div><span>Guest meals</span><strong>{formatQuantity(liveTotals.guestMealCount)}</strong></div>
                        <div><span>Guest rice</span><strong>{formatQuantity(liveTotals.guestRiceCount)}</strong></div>
                      </section>

                      {draftEntries.length === 0 ? (
                        <div className={styles.zeroMembersState}>
                          No active members are assigned to this block. You can confirm this scheduled check-in without creating meal records.
                        </div>
                      ) : (
                        <div className={styles.memberList}>
                          {draftEntries.map((entry) => (
                            <article className={styles.memberCard} key={entry.userId}>
                              <div className={styles.memberHeading}>
                                <div className={styles.memberIdentity}>
                                  <MemberAvatar entry={entry} />
                                  <div className={styles.memberCopy}>
                                    <strong>{entry.name}</strong>
                                    <span>{entry.memberId} · Room {entry.room || "—"}</span>
                                  </div>
                                </div>
                                {entry.actualLocked ? (
                                  <span className={styles.lockedBadge}><CheckCheck size={13} /> Already recorded</span>
                                ) : entry.expected.mealCount > 0 ? (
                                  <span className={styles.pendingBadge}>Pending</span>
                                ) : (
                                  <span className={styles.unavailableBadge}>Meal off</span>
                                )}
                              </div>
                              <div className={styles.valuesGrid}>
                                <div className={styles.expectedValues}>
                                  <span className={styles.valueLabel}>Expected</span>
                                  <p>Meals <strong>{entry.expected.mealCount}</strong></p>
                                  <p>Rice <strong>{formatQuantity(entry.expected.riceCount)}</strong></p>
                                  <p>Guest meals <strong>{entry.expected.guestMealCount}</strong></p>
                                  <p>Guest rice <strong>{formatQuantity(entry.expected.guestRiceCount)}</strong></p>
                                </div>
                                <div className={styles.actualValues}>
                                  <span className={styles.mealTypeLabel}>{MEAL_LABELS[active.mealSlot] || "Meal"}</span>
                                  <label className={[
                                    styles.checkControl,
                                    entry.actual.mealCount > 0 ? styles.checkControlChecked : "",
                                    entry.actualLocked
                                      ? styles.checkControlUnavailable
                                      : !(entry.expected.mealCount > 0)
                                        ? styles.checkControlOff
                                        : "",
                                  ].join(" ")}>
                                    <input
                                      type="checkbox"
                                      checked={entry.actual.mealCount > 0}
                                      disabled={entry.actualLocked || saving || confirming}
                                      onChange={(event) => updateEntry(
                                        entry.userId,
                                        "mealCount",
                                        event.target.checked ? Math.max(entry.expected.mealCount || 1, 1) : 0,
                                        event.target.checked ? { riceCount: entry.expected.riceCount || 0 } : {}
                                      )}
                                    />
                                    <span>{entry.actualLocked ? "Already recorded" : "Meal served"}</span>
                                  </label>
                                  {entry.actual.mealCount > 0 && (
                                    <div className={styles.controlField}>
                                      <span>Rice quantity</span>
                                      <RiceQuantitySelect
                                        label={`${MEAL_LABELS[active.mealSlot] || "Meal"} rice quantity for ${entry.name}`}
                                        value={entry.actual.riceCount}
                                        disabled={entry.actualLocked || saving || confirming}
                                        onChange={(value) => updateEntry(entry.userId, "riceCount", value)}
                                        selectClassName={styles.quantitySelect}
                                        customInputClassName={styles.customQuantityInput}
                                      />
                                    </div>
                                  )}

                                  <label className={[
                                    styles.checkControl,
                                    entry.actual.guestMealCount > 0 ? styles.checkControlChecked : "",
                                    entry.actualLocked ? styles.checkControlUnavailable : "",
                                  ].join(" ")}>
                                    <input
                                      type="checkbox"
                                      checked={entry.actual.guestMealCount > 0}
                                      disabled={entry.actualLocked || saving || confirming}
                                      onChange={(event) => updateEntry(
                                        entry.userId,
                                        "guestMealCount",
                                        event.target.checked ? Math.max(entry.actual.guestMealCount, 1) : 0
                                      )}
                                    />
                                    <span>Guest meal</span>
                                  </label>
                                  {entry.actual.guestMealCount > 0 && (
                                    <div className={styles.guestControls}>
                                      <label className={styles.controlField}>
                                        <span>Guest meals</span>
                                        <select
                                          aria-label={`Guest meals for ${entry.name}`}
                                          className={styles.quantitySelect}
                                          value={entry.actual.guestMealCount}
                                          disabled={entry.actualLocked || saving || confirming}
                                          onChange={(event) => updateEntry(entry.userId, "guestMealCount", Number(event.target.value))}
                                        >
                                          {[1, 2, 3, 4, 5].map((quantity) => (
                                            <option key={quantity} value={quantity}>{quantity}</option>
                                          ))}
                                        </select>
                                      </label>
                                      <div className={styles.controlField}>
                                        <span>Guest rice quantity</span>
                                        <RiceQuantitySelect
                                          label={`Guest rice quantity for ${entry.name}`}
                                          value={entry.actual.guestRiceCount}
                                          disabled={entry.actualLocked || saving || confirming}
                                          onChange={(value) => updateEntry(entry.userId, "guestRiceCount", value)}
                                          selectClassName={styles.quantitySelect}
                                          customInputClassName={styles.customQuantityInput}
                                        />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}

                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.saveButton}
                          onClick={saveChanges}
                          disabled={!isDirty || !actualValuesValid || saving || confirming}
                        >
                          <Save size={15} />
                          {saving ? "Saving…" : "Save corrections"}
                        </button>
                        <button
                          type="button"
                          className={styles.confirmButton}
                          onClick={confirmCheckIn}
                          disabled={isDirty || !actualValuesValid || saving || confirming}
                        >
                          <Check size={15} />
                          {confirming ? "Confirming…" : "Confirm check-in"}
                        </button>
                      </div>
                      {!actualValuesValid ? (
                        <p className={styles.reviewNote}>Enter valid quantities before saving or confirming.</p>
                      ) : isDirty ? (
                        <p className={styles.reviewNote}>Save corrections before confirming this check-in.</p>
                      ) : null}
                    </motion.div>
                  )}
                </AnimatePresence>
              </article>
            );
          })}
        </div>
      )}
    </motion.section>
  );
}

export default ManagerCheckIns;
