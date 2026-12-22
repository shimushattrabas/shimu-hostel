import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Edit3, LockKeyhole, Power, PowerOff, Save, Undo2 } from "lucide-react";

import { apiRequest } from "../../api/client";
import RiceQuantitySelect from "../../components/common/RiceQuantitySelect";
import MealActionPage from "./MealActionPage";
import styles from "../../css/Meals.module.css";

const MEAL_LABELS = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

const formatDate = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

const getSlotKey = ({ date, mealSlot }) => `${date}:${mealSlot}`;

function UpcomingMealRequests({
  config,
  mode,
  onBack,
  apiBase = "/api/member",
  compact = false,
  showBack = true,
  enabled = true,
}) {
  const reduceMotion = useReducedMotion();
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState("");
  const [editingKey, setEditingKey] = useState("");
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedKey, setSelectedKey] = useState("");
  const [pause, setPause] = useState({ active: false });

  const loadSlots = useCallback(async (showLoading = true) => {
    if (!enabled) return;
    if (showLoading) setLoading(true);
    setError("");
    setLoadError("");
    try {
      const data = await apiRequest(`${apiBase}/meal-requests/upcoming`);
      setSlots(data.slots || []);
      setPause(data.pause || { active: false });
    } catch (err) {
      const message = err?.data?.message || err.message || "Unable to load upcoming meal requests.";
      setError(message);
      setLoadError(message);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [apiBase, enabled]);

  useEffect(() => {
    if (enabled) {
      loadSlots();
    } else {
      setLoading(false);
    }
  }, [enabled, loadSlots]);

  const visibleSlots = useMemo(() => (
    mode === "on"
      ? slots.filter((slot) => slot.status === "off" && slot.weeklyMealCount > 0)
      : slots
  ), [mode, slots]);

  const closeEditor = () => {
    setEditingKey("");
    setDraft(null);
  };

  const beginEdit = (slot) => {
    setError("");
    setSuccess("");
    setEditingKey(getSlotKey(slot));
    setDraft({
      mealOn: slot.mealCount > 0,
      riceOn: slot.riceCount > 0,
      riceCount: slot.riceCount,
    });
  };

  const saveSlot = async (slot, changes) => {
    const key = getSlotKey(slot);
    setSavingKey(key);
    setError("");
    setSuccess("");
    try {
      const data = await apiRequest(`${apiBase}/meal-requests`, {
        method: "PUT",
        body: {
          date: slot.date,
          slots: {
            [slot.mealSlot]: changes,
          },
        },
      });
      const saved = data.request?.slots?.[slot.mealSlot];
      setSlots((current) => current.map((item) => (
        getSlotKey(item) === key
          ? {
            ...item,
            mealCount: saved?.mealCount ?? changes.mealCount,
            riceCount: saved?.riceCount ?? changes.riceCount,
            source: saved?.source || "manual",
            status: (saved?.mealCount ?? changes.mealCount) > 0 ? "on" : "off",
          }
          : item
      )));
      setSuccess(`${MEAL_LABELS[slot.mealSlot]} request saved for ${formatDate(slot.date)}.`);
      closeEditor();
      await loadSlots(false);
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to save this meal request.");
    } finally {
      setSavingKey("");
    }
  };

  const handleQuickAction = (slot) => {
    const turningOn = mode === "on";
    if (!slot || (turningOn ? slot.status !== "off" : slot.status !== "on")) return;
    if (turningOn && !slot.globallyPaused) {
      const confirmed = window.confirm(
        `Turn ON ${MEAL_LABELS[slot.mealSlot]} for ${formatDate(slot.date)} using your saved weekly meal and rice setup?`
      );
      if (!confirmed) return;
      saveSlot(slot, {
        mealCount: slot.weeklyMealCount,
        riceCount: slot.weeklyRiceCount,
      });
      return;
    }
    const confirmed = window.confirm(
      turningOn
        ? "Resume meals starting from this selected meal? Your saved weekly meal and rice setup will apply again."
        : "Turn off meals starting from this selected meal? Your future meal requests will remain OFF until you turn them ON again."
    );
    if (!confirmed) return;
    setSavingKey(getSlotKey(slot));
    setError("");
    setSuccess("");
    apiRequest(`${apiBase}/meal-pause`, {
      method: "PUT",
      body: { action: turningOn ? "on" : "off", date: slot.date, mealSlot: slot.mealSlot },
    }).then(async (data) => {
      setPause(data.pause || { active: turningOn ? false : true });
      setSuccess(
        turningOn
          ? `Meals resumed starting ${formatDate(slot.date)}.`
          : `Meal pause started from ${formatDate(slot.date)}.`
      );
      await loadSlots(false);
    }).catch((err) => {
      setError(err?.data?.message || err.message || "Unable to update meal pause.");
    }).finally(() => setSavingKey(""));
  };

  const handleSaveDraft = (slot) => {
    if (!draft || !Number.isFinite(draft.riceCount) || draft.riceCount < 0) {
      setError("Enter a valid rice quantity of zero or greater.");
      return;
    }
    saveSlot(slot, {
      mealCount: draft.mealOn ? 1 : 0,
      riceCount: draft.mealOn && draft.riceOn ? draft.riceCount : 0,
    });
  };

  return (
    <MealActionPage config={config} onBack={onBack} compact={compact} showBack={showBack}>
      <div className={styles.upcomingRequests}>
        {!enabled ? (
          <div className={styles.todayState} role="note">Meal actions are available only for your assigned block.</div>
        ) : (
          <>
        {error && !loadError && <p className={styles.requestFeedbackError} role="alert">{error}</p>}
        {success && <p className={styles.requestFeedbackSuccess} role="status">{success}</p>}
        {(mode === "off" || mode === "on") && (
          <p className={styles.requestFeedbackSuccess} role="status">
            {pause.active
              ? `Meal pause is active${pause.startDate ? ` from ${formatDate(pause.startDate)}` : ""}.`
              : slots.some((slot) => slot.globallyPaused)
                ? `Meal pause remains in effect until ${formatDate(pause.resumeFrom)}.`
                : "Meals are currently active."}
          </p>
        )}

        {loading ? (
          <div className={styles.todayState} role="status">Loading upcoming meal slots…</div>
        ) : loadError ? (
          <div className={styles.todayState} role="alert">
            <p className={styles.todayStateTitle}>Could not load upcoming meal slots</p>
            <p>{loadError}</p>
            <button type="button" className={styles.todayRetryButton} onClick={() => loadSlots()}>
              Retry
            </button>
          </div>
        ) : mode === "on" && visibleSlots.length === 0 ? (
          <div className={styles.mealRequestsEmpty}>
            <Power size={22} />
            <strong>No eligible OFF meals</strong>
            <span>Meals turned off in your saved weekly setup cannot be restored from here.</span>
          </div>
        ) : visibleSlots.length === 0 ? (
          <div className={styles.mealRequestsEmpty}>
            <Check size={22} />
            <strong>No upcoming meal slots</strong>
            <span>There are no editable meal slots in the current request window.</span>
          </div>
        ) : (
          <div className={styles.upcomingSlotList}>
            {visibleSlots.map((slot) => {
              const key = getSlotKey(slot);
              const isEditing = editingKey === key;
              const isSaving = savingKey === key;
              const canEdit = slot.editable && !savingKey;
              const isSelected = selectedKey === key;
              return (
                <article
                  className={`${styles.upcomingSlotCard} ${isSelected ? styles.upcomingSlotSelected : ""}`}
                  key={key}
                  onClick={() => mode !== "change" && setSelectedKey(key)}
                  role={mode !== "change" ? "button" : undefined}
                  tabIndex={mode !== "change" ? 0 : undefined}
                >
                  <div className={styles.upcomingSlotHeading}>
                    <div>
                      <strong>{MEAL_LABELS[slot.mealSlot]}</strong>
                      <span>{formatDate(slot.date)}</span>
                    </div>
                    <span className={`${styles.mealRequestStatus} ${slot.status === "on" ? styles.mealRequestOn : styles.mealRequestOff}`}>
                      {slot.status.toUpperCase()}
                    </span>
                  </div>

                  <div className={styles.upcomingSlotMeta}>
                    <span>Weekly setup: {slot.weeklyMealCount > 0 ? "ON" : "OFF"} · {slot.weeklyRiceCount} rice</span>
                    <span className={slot.editable ? styles.mealEditable : styles.mealLocked}>
                      {slot.editable ? "Editable" : (
                        <><LockKeyhole size={12} /> {slot.lockStatus === "confirmed" ? "Confirmed" : "Locked"}</>
                      )}
                    </span>
                  </div>

                  <AnimatePresence mode="wait" initial={false}>
                    {mode === "change" && isEditing ? (
                    <motion.div
                      key="request-editor"
                      className={styles.requestEditor}
                      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -5 }}
                      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -5 }}
                      transition={{ duration: reduceMotion ? 0.1 : 0.16 }}
                    >
                      <label className={styles.requestMealToggle}>
                        <input
                          type="checkbox"
                          checked={draft.mealOn}
                          onChange={(event) => setDraft((current) => ({
                            ...current,
                            mealOn: event.target.checked,
                            riceCount: event.target.checked
                              ? (current.riceCount || slot.weeklyRiceCount)
                              : 0,
                          }))}
                        />
                        <span>Meal requested</span>
                      </label>
                      {draft.mealOn && (
                        <label className={styles.requestMealToggle}>
                          <input
                            type="checkbox"
                            checked={draft.riceOn}
                            onChange={(event) => setDraft((current) => ({
                              ...current,
                              riceOn: event.target.checked,
                              riceCount: event.target.checked ? (current.riceCount || slot.weeklyRiceCount) : 0,
                            }))}
                          />
                          <span>Rice requested</span>
                        </label>
                      )}
                      {draft.mealOn && draft.riceOn && (
                        <label className={styles.requestRiceField}>
                          <span>Rice quantity</span>
                          <RiceQuantitySelect
                            label={`${MEAL_LABELS[slot.mealSlot]} rice quantity`}
                            value={draft.riceCount}
                            onChange={(riceCount) => setDraft((current) => ({ ...current, riceCount }))}
                            selectClassName={styles.requestRiceSelect}
                            customInputClassName={styles.requestCustomRice}
                          />
                        </label>
                      )}
                      <div className={styles.requestEditorActions}>
                        <button type="button" onClick={closeEditor} disabled={isSaving}>
                          <Undo2 size={14} /> Cancel
                        </button>
                        <button type="button" onClick={() => handleSaveDraft(slot)} disabled={isSaving}>
                          <Save size={14} /> {isSaving ? "Saving…" : "Save"}
                        </button>
                      </div>
                    </motion.div>
                    ) : (
                    <motion.div
                      key="request-summary"
                      className={styles.upcomingSlotFooter}
                      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 5 }}
                      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
                      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 5 }}
                      transition={{ duration: reduceMotion ? 0.1 : 0.16 }}
                    >
                      <span>
                        Current request: {slot.mealCount > 0 ? `${slot.mealCount} meal · ${slot.riceCount} rice` : "OFF"}
                      </span>
                      {mode === "change" ? (
                        <button
                          type="button"
                          className={styles.mealActionButton}
                          onClick={() => beginEdit(slot)}
                          disabled={!canEdit}
                        >
                          <Edit3 size={14} /> Edit request
                        </button>
                      ) : mode === "off" ? (
                        <button
                          type="button"
                          className={styles.mealActionButton}
                          onClick={() => handleQuickAction(slot)}
                          disabled={!canEdit || pause.active || slot.status === "off"}
                        >
                          <PowerOff size={14} /> {isSaving ? "Saving…" : "Turn OFF"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={styles.mealActionButton}
                          onClick={() => handleQuickAction(slot)}
                          disabled={!canEdit}
                        >
                          <Power size={14} /> {isSaving ? "Saving…" : "Turn ON"}
                        </button>
                      )}
                    </motion.div>
                    )}
                  </AnimatePresence>
                </article>
              );
            })}
          </div>
        )}
          </>
        )}
      </div>
    </MealActionPage>
  );
}

export default UpcomingMealRequests;
