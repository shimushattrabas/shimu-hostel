import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Edit3, Save, Undo2, Wheat } from "lucide-react";

import { apiRequest } from "../../api/client";
import RiceQuantitySelect from "../../components/common/RiceQuantitySelect";
import styles from "../../css/WeeklySetup.module.css";

const WEEKDAYS = [
  ["saturday", "Saturday"],
  ["sunday", "Sunday"],
  ["monday", "Monday"],
  ["tuesday", "Tuesday"],
  ["wednesday", "Wednesday"],
  ["thursday", "Thursday"],
  ["friday", "Friday"],
];
const SLOTS = [
  ["breakfast", "Breakfast"],
  ["lunch", "Lunch"],
  ["dinner", "Dinner"],
];

const defaultMealRows = () => WEEKDAYS.map(([day]) => ({
  day,
  breakfast: true,
  lunch: true,
  dinner: true,
}));

const defaultRiceRows = () => WEEKDAYS.map(([day]) => ({
  day,
  breakfast: 1,
  lunch: 1,
  dinner: 1,
}));

const normalizeRows = (rows, fallback) => {
  const byDay = new Map((Array.isArray(rows) ? rows : []).map((row) => [row.day, row]));
  return WEEKDAYS.map(([day]) => ({
    day,
    ...Object.fromEntries(SLOTS.map(([slot]) => [
      slot,
      byDay.has(day) ? byDay.get(day)[slot] : fallback[slot],
    ])),
  }));
};

function WeeklySetupPage({ mode, onBack, isDemoPreview = false }) {
  const isMealSetup = mode === "meal";
  const [saved, setSaved] = useState({
    weeklyMeals: defaultMealRows(),
    weeklyRice: defaultRiceRows(),
  });
  const [draft, setDraft] = useState(saved);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const rowsKey = isMealSetup ? "weeklyMeals" : "weeklyRice";
  const rows = draft[rowsKey];
  const riceValuesValid = isMealSetup || rows.every((row) => SLOTS.every(([slot]) => (
    Number.isFinite(row[slot]) && row[slot] >= 0
  )));
  const isDirty = useMemo(
    () => JSON.stringify(saved[rowsKey]) !== JSON.stringify(draft[rowsKey]),
    [draft, rowsKey, saved]
  );

  useEffect(() => {
    let active = true;
    if (isDemoPreview) {
      setLoading(false);
      setError("Sign in to view and save your weekly meal preferences.");
      return () => { active = false; };
    }

    apiRequest("/api/member/meal-settings")
      .then((data) => {
        if (!active) return;
        const next = {
          weeklyMeals: normalizeRows(data.weeklyMeals, { breakfast: true, lunch: true, dinner: true }),
          weeklyRice: normalizeRows(data.weeklyRice, { breakfast: 1, lunch: 1, dinner: 1 }),
        };
        setSaved(next);
        setDraft(next);
      })
      .catch((err) => {
        if (active) setError(err?.data?.message || err.message || "Unable to load weekly setup.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [isDemoPreview]);

  useEffect(() => {
    if (!editing || !isDirty) return undefined;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [editing, isDirty]);

  const handleBack = () => {
    if (editing && isDirty && !window.confirm("Discard your unsaved weekly setup changes?")) return;
    onBack();
  };

  const updateValue = (day, slot, value) => {
    setDraft((current) => ({
      ...current,
      [rowsKey]: current[rowsKey].map((row) => row.day === day
        ? { ...row, [slot]: value }
        : row),
    }));
    setNotice("");
    setError("");
  };

  const beginEdit = () => {
    setDraft(saved);
    setEditing(true);
    setError("");
    setNotice("");
  };

  const cancelEdit = () => {
    if (isDirty && !window.confirm("Discard your unsaved changes?")) return;
    setDraft(saved);
    setEditing(false);
    setError("");
  };

  const save = async () => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const data = await apiRequest("/api/member/meal-settings", {
        method: "PUT",
        body: {
          weeklyMeals: isMealSetup ? draft.weeklyMeals : saved.weeklyMeals,
          weeklyRice: isMealSetup ? saved.weeklyRice : draft.weeklyRice,
        },
      });
      const next = {
        weeklyMeals: normalizeRows(data.weeklyMeals, { breakfast: true, lunch: true, dinner: true }),
        weeklyRice: normalizeRows(data.weeklyRice, { breakfast: 1, lunch: 1, dinner: 1 }),
      };
      setSaved(next);
      setDraft(next);
      setEditing(false);
      setNotice("Weekly setup saved. Future daily requests will use these defaults.");
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to save weekly setup.");
    } finally {
      setSaving(false);
    }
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
        <button type="button" className={styles.backButton} onClick={handleBack}>
          <ArrowLeft size={16} />
          Back to Settings
        </button>
        <div className={styles.headingRow}>
          <span className={styles.headingIcon}>{isMealSetup ? <Check size={21} /> : <Wheat size={21} />}</span>
          <div className={styles.headingCopy}>
            <span className={styles.eyebrow}>PERSONAL MEAL PREFERENCES</span>
            <h2>{isMealSetup ? "Daily Meal Setup" : "Daily Rice Setup"}</h2>
            <p>
              {isMealSetup
                ? "Choose your recurring meal requests for each day of the week."
                : "Set your usual rice quantity for each meal and weekday."}
            </p>
          </div>
          {!loading && !isDemoPreview && !editing && (
            <button type="button" className={styles.editButton} onClick={beginEdit}>
              <Edit3 size={15} />
              Edit
            </button>
          )}
        </div>
      </header>

      {error && <div className={styles.error} role="alert">{error}</div>}
      {notice && <div className={styles.notice} role="status">{notice}</div>}
      {loading ? (
        <div className={styles.stateCard} role="status">Loading your saved weekly setup…</div>
      ) : (
        <>
          <div className={styles.dayList}>
            {rows.map((row) => {
              const label = WEEKDAYS.find(([day]) => day === row.day)?.[1] || row.day;
              return (
                <article className={styles.dayCard} key={row.day}>
                  <h3>{label}</h3>
                  <div className={styles.slotGrid}>
                    {SLOTS.map(([slot, slotLabel]) => (
                      <div className={styles.slot} key={slot}>
                        <span className={styles.slotLabel}>{slotLabel}</span>
                        {isMealSetup ? (
                          <button
                            type="button"
                            className={`${styles.mealToggle} ${row[slot] ? styles.on : ""}`}
                            aria-pressed={Boolean(row[slot])}
                            disabled={!editing}
                            onClick={() => updateValue(row.day, slot, !row[slot])}
                          >
                            {row[slot] ? "ON" : "OFF"}
                          </button>
                        ) : editing ? (
                          <div className={styles.quantityField}>
                            <RiceQuantitySelect
                              label={`${label} ${slotLabel} rice quantity`}
                              value={row[slot]}
                              onChange={(value) => updateValue(row.day, slot, value)}
                              selectClassName={styles.quantitySelect}
                              customInputClassName={styles.customQuantityInput}
                            />
                          </div>
                        ) : (
                          <strong className={styles.quantityValue}>{row[slot]} <small>quantity</small></strong>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
          {!isMealSetup && (
            <p className={styles.helperNote}>
              Rice quantities apply when the corresponding meal is ON. A quantity of zero means no rice.
            </p>
          )}
          {!riceValuesValid && (
            <p className={styles.error} role="alert">Rice quantities must be valid numbers zero or greater.</p>
          )}

          {editing && (
            <div className={styles.actions}>
              <button type="button" className={styles.cancelButton} onClick={cancelEdit} disabled={saving}>
                <Undo2 size={15} />
                Cancel
              </button>
              <button
                type="button"
                className={styles.saveButton}
                onClick={save}
                disabled={saving || !isDirty || !riceValuesValid}
              >
                {saving ? <span className={styles.spinner} /> : <Save size={15} />}
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          )}
        </>
      )}
    </motion.section>
  );
}

export default WeeklySetupPage;
