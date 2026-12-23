import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Edit3, LockKeyhole, Save, Trash2 } from "lucide-react";

import { apiRequest } from "../../api/client";
import RiceQuantitySelect from "../../components/common/RiceQuantitySelect";
import MealActionPage from "./MealActionPage";
import { MEAL_SLOTS } from "./MealSlotPicker";
import { MEAL_PAGES } from "./mealPagesConfig";
import styles from "../../css/Meals.module.css";

const getMealLabel = (slot) => MEAL_SLOTS.find((meal) => meal.id === slot)?.label || slot;
const getRequestKey = ({ date, mealSlot }) => `${date}:${mealSlot}`;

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

function AddGuestMeal({ onBack, apiBase = "/api/member" }) {
  const reduceMotion = useReducedMotion();
  const [requests, setRequests] = useState([]);
  const [availableSlots, setAvailableSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [expandedKey, setExpandedKey] = useState("");
  const [editingKey, setEditingKey] = useState("");
  const [mealCount, setMealCount] = useState(1);
  const [riceCount, setRiceCount] = useState(1);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loadError, setLoadError] = useState("");

  const loadRequests = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError("");
    setLoadError("");
    try {
      const data = await apiRequest(`${apiBase}/meal-requests/guests`);
      setRequests(data.requests || []);
      setAvailableSlots(data.availableSlots || []);
    } catch (requestError) {
      const message = requestError?.data?.message || requestError.message || "Unable to load guest meal requests.";
      setError(message);
      setLoadError(message);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const toggleCard = (slot) => {
    const key = getRequestKey(slot);
    if (expandedKey === key) {
      setExpandedKey("");
      setEditingKey("");
      setError("");
      return;
    }
    setExpandedKey(key);
    setEditingKey("");
    setMealCount(1);
    setRiceCount(1);
    setError("");
    setSuccess("");
  };

  const openEdit = (request) => {
    const key = getRequestKey(request);
    setExpandedKey(key);
    setEditingKey(key);
    setMealCount(request.mealCount);
    setRiceCount(request.riceCount);
    setError("");
    setSuccess("");
  };

  const submitRequest = async (slot) => {
    if (!Number.isInteger(mealCount) || mealCount < 1 || mealCount > 5) {
      setError("Guest meal quantity must be a whole number from 1 to 5.");
      return;
    }
    if (!Number.isFinite(riceCount) || riceCount < 0) {
      setError("Enter a valid guest rice quantity.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`${apiBase}/meal-requests`, {
        method: "PUT",
        body: {
          date: slot.date,
          guests: {
            [slot.mealSlot]: {
              mealCount: Number(mealCount),
              riceCount: Number(riceCount),
            },
          },
        },
      });
      setSuccess(`${getMealLabel(slot.mealSlot)} guest request saved.`);
      setEditingKey("");
      setExpandedKey("");
      await loadRequests(false);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError.message || "Unable to save this guest meal request.");
      await loadRequests(false);
    } finally {
      setSaving(false);
    }
  };

  const removeRequest = async (request) => {
    if (!window.confirm("Remove this guest meal request?")) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`${apiBase}/meal-requests`, {
        method: "PUT",
        body: {
          date: request.date,
          guests: {
            [request.mealSlot]: { mealCount: 0, riceCount: 0 },
          },
        },
      });
      setSuccess(`${getMealLabel(request.mealSlot)} guest request removed.`);
      setExpandedKey("");
      setEditingKey("");
      await loadRequests(false);
    } catch (requestError) {
      setError(requestError?.data?.message || requestError.message || "Unable to remove this guest meal request.");
      await loadRequests(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <MealActionPage config={MEAL_PAGES.guest} onBack={onBack}>
      <section className={styles.guestRequests}>
        {error && <p className={styles.requestFeedbackError} role="alert">{error}</p>}
        {success && <p className={styles.requestFeedbackSuccess} role="status">{success}</p>}

        {loading ? (
          <div className={styles.todayState} role="status">Loading guest meal schedules…</div>
        ) : loadError ? (
          <div className={styles.todayState} role="alert">
            <p className={styles.todayStateTitle}>Could not load guest meal schedules</p>
            <p>{loadError}</p>
            <button type="button" className={styles.todayRetryButton} onClick={() => loadRequests()}>
              Retry
            </button>
          </div>
        ) : (
          <div className={styles.guestScheduleList}>
            {availableSlots.map((slot) => {
              const key = getRequestKey(slot);
              const request = requests.find((item) => getRequestKey(item) === key);
              const expanded = expandedKey === key;
              const isEditing = editingKey === key;

              return (
                <motion.article
                  layout
                  key={key}
                  className={`${styles.guestScheduleCard} ${expanded ? styles.guestScheduleExpanded : ""}`}
                  transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
                >
                  <button
                    type="button"
                    className={styles.guestScheduleSummary}
                    onClick={() => toggleCard(slot)}
                    aria-expanded={expanded}
                  >
                    <div>
                      <strong>{getMealLabel(slot.mealSlot)}</strong>
                      <span>{formatDate(slot.date)}</span>
                    </div>
                    <div className={styles.guestScheduleStatus}>
                      {request ? (
                        request.editable
                          ? <span className={styles.mealRequestOn}>PENDING</span>
                          : <span className={styles.mealRequestOff}><LockKeyhole size={12} /> LOCKED</span>
                      ) : (
                        <span>AVAILABLE</span>
                      )}
                      <ChevronDown className={expanded ? styles.guestChevronOpen : ""} size={18} />
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        className={styles.guestScheduleExpansion}
                        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
                      >
                        {request && !isEditing ? (
                          <div className={styles.guestSavedRequest}>
                            <div>
                              <span>Saved guest request</span>
                              <strong>{request.mealCount} guest {request.mealCount === 1 ? "meal" : "meals"} · {request.riceCount} rice</strong>
                            </div>
                            {request.editable && (
                              <div className={styles.guestRequestActions}>
                                <button type="button" onClick={() => openEdit(request)} disabled={saving}>
                                  <Edit3 size={14} /> Edit
                                </button>
                                <button type="button" className={styles.guestCancelButton} onClick={() => removeRequest(request)} disabled={saving}>
                                  <Trash2 size={14} /> Remove
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className={styles.guestFields}>
                            <label className={styles.guestField}>
                              <span>Guest Meal Quantity</span>
                              <select
                                value={mealCount}
                                onChange={(event) => setMealCount(Number(event.target.value))}
                                disabled={saving || (Boolean(request) && !request.editable)}
                              >
                                {[1, 2, 3, 4, 5].map((quantity) => (
                                  <option key={quantity} value={quantity}>{quantity}</option>
                                ))}
                              </select>
                            </label>
                            <label className={styles.guestField}>
                              <span>Guest Rice Quantity</span>
                              <RiceQuantitySelect
                                label="Guest rice quantity"
                                value={riceCount}
                                onChange={setRiceCount}
                                disabled={saving || (Boolean(request) && !request.editable)}
                                selectClassName={styles.requestRiceSelect}
                                customInputClassName={styles.requestCustomRice}
                              />
                            </label>
                            {(!request || request.editable) && (
                              <div className={styles.requestEditorActions}>
                                <button type="button" onClick={() => setExpandedKey("")} disabled={saving}>
                                  Collapse
                                </button>
                                <button type="submit" onClick={() => submitRequest(slot)} disabled={saving}>
                                  <Save size={14} /> {saving ? "Saving…" : "Confirm"}
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.article>
              );
            })}
          </div>
        )}
      </section>
    </MealActionPage>
  );
}

export default AddGuestMeal;
