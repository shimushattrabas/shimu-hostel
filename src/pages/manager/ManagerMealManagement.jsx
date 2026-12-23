import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  History,
  Pencil,
  Save,
  Utensils,
  UsersRound,
  X,
} from "lucide-react";

import { apiRequest, clearToken, getToken } from "../../api/client";
import UnderDevelopment from "../../components/common/UnderDevelopment";
import Meals from "../Meals";
import AllMemberMealStatus from "./AllMemberMealStatus";
import {
  getDateKeyInTimeZone,
  getCurrentMonthKey,
  getMonthLabel,
  isCurrentOrPastMonth,
} from "../meals/mealDate";
import styles from "../../css/ManagerMealManagement.module.css";

const OPTIONS = [
  {
    id: "personal",
    title: "Your Personal Meal Management",
    description: "Open the same meal tools members use to review their own meal information.",
    Icon: Utensils,
  },
  {
    id: "records",
    title: "Meal Records",
    description: "View this month's verified meal and rice records for active members.",
    Icon: History,
  },
  {
    id: "edit",
    title: "Edit Meal Records",
    description: "Review and update a member's meal and rice records by day.",
    Icon: Pencil,
  },
  {
    id: "members",
    title: "All Member Meal Status",
    description: "Browse members by block and manage meal availability and requests.",
    Icon: UsersRound,
  },
];

const EDITABLE_MEAL_SLOTS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
];

const POT_PRESETS = {
  "1": 1,
  "1.5": 1.5,
  "1.33": 4 / 3,
  "4/3": 4 / 3,
  "2": 2,
};

const getPotChoice = (value) => {
  if (!Number.isFinite(value)) return "1";
  if (Math.abs(value - 1) < 0.0001) return "1";
  if (Math.abs(value - 1.5) < 0.0001) return "1.5";
  if (Math.abs(value - (4 / 3)) < 0.0001) return "4/3";
  if (Math.abs(value - 2) < 0.0001) return "2";
  return "custom";
};

const createMealDraft = (slots) => Object.fromEntries(
  EDITABLE_MEAL_SLOTS.map(({ id }) => {
    const stored = slots?.[id];
    const verified = stored?.status === "verified";
    const mealCount = verified && Number.isFinite(stored.mealCount) ? stored.mealCount : 0;
    const riceCount = verified && Number.isFinite(stored.riceCount) ? stored.riceCount : 1;
    return [id, {
      meal: mealCount > 0 || (verified && riceCount > 0),
      mealCount: mealCount > 0 ? mealCount : (verified && riceCount > 0 ? 1 : 0),
      rice: verified && riceCount > 0,
      riceCount: riceCount > 0 ? riceCount : 1,
      quantityChoice: getPotChoice(riceCount > 0 ? riceCount : 1),
    }];
  })
);

const createDailyDraft = (member) => ({
  slots: createMealDraft(member.slots),
  guestMeals: member.guestMealCount,
  guestRice: member.guestRiceCount,
});

const createSlotPayload = (slots) => Object.fromEntries(EDITABLE_MEAL_SLOTS.map(({ id }) => [
  id,
  {
    meal: slots[id].meal,
    mealCount: slots[id].mealCount,
    rice: slots[id].meal && slots[id].rice,
    riceCount: slots[id].riceCount,
  },
]));

const formatDailyDate = (dateKey) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
};

const addDateDays = (dateKey, days) => {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
};

const buildCalendarDays = (dateKey) => {
  const [year, month] = dateKey.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
};

const formatCalendarMonth = (dateKey) => {
  const [year, month] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1, 12)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

const formatTotal = (value) => (
  value === null || value === undefined ? "Not recorded" : new Intl.NumberFormat("en").format(value)
);

const formatRiceTotal = (value) => (
  value === null || value === undefined
    ? "Not recorded"
    : new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value)
);

const resolveImageUrl = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:5000" : "")
  ).replace(/\/+$/, "");
  return apiBase ? `${apiBase}${value.startsWith("/") ? "" : "/"}${value}` : value;
};

function MemberAvatar({ member }) {
  const [failed, setFailed] = useState(false);
  const image = resolveImageUrl(member.profileImage);

  useEffect(() => setFailed(false), [image]);

  if (!image || failed) {
    return <span className={styles.avatarFallback} aria-hidden="true">{member.name?.trim().charAt(0).toUpperCase() || "M"}</span>;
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

function SummaryMetric({ label, value, detail }) {
  return (
    <div className={styles.summaryMetric}>
      <span>{label}</span>
      <div className={styles.summaryMetricValue}>
        <strong>{formatTotal(value)}</strong>
        {detail && <small>{detail}</small>}
      </div>
    </div>
  );
}

function MealCell({ value, guestValue, guestLabel, missing, future, status, label }) {
  const showZeroIndicator = !missing
    && !future
    && status === "verified"
    && (value === null || value === undefined || Number(value) === 0);
  const cellState = missing
    ? styles.missingCell
    : future
      ? styles.futureCell
      : status === "verified"
        ? value === null || value === undefined || Number(value) === 0
          ? styles.zeroMealCell
          : styles.verifiedCell
        : "";

  return (
    <td
      className={`${styles.recordCell} ${cellState}`}
      aria-label={`${label}: ${missing ? "not entered or not verified" : value ?? "verified zero"}${guestValue > 0 ? `, plus ${guestValue} ${guestLabel}` : ""}`}
    >
      {value !== null && value !== undefined ? <span>{value}</span> : null}
      {showZeroIndicator && (
        <span className={styles.zeroIndicator} role="img" aria-label="Verified zero" title="Verified zero" />
      )}
      {guestValue > 0 && <small className={styles.guestBreakdown}>+{guestValue} guest</small>}
      {missing && (
        <span
          className={styles.missingDot}
          role="img"
          aria-label="Record not entered or not verified"
          title="Record not entered / not verified"
        />
      )}
    </td>
  );
}

function MealRecords({ apiBase, onBack }) {
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthKey());
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [monthError, setMonthError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const requestId = useRef(0);

  const loadRecords = useCallback(async (month) => {
    const activeRequest = requestId.current + 1;
    requestId.current = activeRequest;
    setLoading(true);
    setError("");
    setUnauthorized(false);
    setData(null);

    if (!isCurrentOrPastMonth(month, getCurrentMonthKey())) {
      setError("Choose the current month or an earlier month.");
      setLoading(false);
      return;
    }

    try {
      if (!getToken()) {
        setUnauthorized(true);
        return;
      }
      const result = await apiRequest(
        `${apiBase}/meals/records?month=${encodeURIComponent(month)}`
      );
      if (!result?.success || !Array.isArray(result.members) || !Array.isArray(result.days)) {
        throw new Error(result?.message || "The meal records response was incomplete.");
      }
      if (requestId.current === activeRequest) setData(result);
    } catch (loadError) {
      if (requestId.current !== activeRequest) return;
      if (loadError.status === 401) {
        clearToken();
        setUnauthorized(true);
      } else {
        setError(loadError?.data?.message || loadError.message || "Unable to load meal records.");
      }
    } finally {
      if (requestId.current === activeRequest) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadRecords(selectedMonth);
  }, [loadRecords, selectedMonth]);

  const handleMonthChange = (event) => {
    const nextMonth = event.target.value;
    if (!isCurrentOrPastMonth(nextMonth, data?.meta?.currentMonth || getCurrentMonthKey())) {
      setMonthError("Future months cannot be viewed.");
      return;
    }
    setMonthError("");
    if (nextMonth !== selectedMonth) setSelectedMonth(nextMonth);
  };

  const monthLabel = data?.meta?.monthLabel || getMonthLabel(selectedMonth);
  const blockOrderLabel = data?.meta?.blockOrder
    ?.map((block) => `Block ${block}`)
    .join(" first, then ");

  return (
    <motion.section
      className={styles.page}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
    >
      <header className={styles.pageHeader}>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={16} />
          Meal Management
        </button>
        <div className={styles.pageTitleRow}>
          <span className={styles.pageIcon}><History size={21} /></span>
          <div>
            <span className={styles.eyebrow}>MONTHLY OVERVIEW</span>
            <h1>Meal Records</h1>
            <p>Verified meal and rice totals for active members.</p>
          </div>
        </div>
      </header>

      <section className={styles.summaryBox} aria-label={`${monthLabel} meal summary`}>
        <div className={styles.summaryHeading}>
          <div>
            <span className={styles.eyebrow}>OVERALL MONTHLY SUMMARY</span>
            <h2>{monthLabel}</h2>
          </div>
          <label className={styles.monthPicker}>
            <CalendarDays size={16} />
            <span className={styles.visuallyHidden}>Select records month</span>
            <input
              type="month"
              value={selectedMonth}
              max={data?.meta?.currentMonth || getCurrentMonthKey()}
              onChange={handleMonthChange}
            />
          </label>
        </div>

        {monthError && <p className={styles.inlineError} role="alert">{monthError}</p>}

        <div className={styles.overallSummary}>
          <SummaryMetric label="Total meals" value={data?.summary?.overall?.totalMeals} />
          <SummaryMetric label="Total rice" value={data?.summary?.overall?.totalRice} />
          <SummaryMetric label="Guest meals" value={data?.summary?.overall?.guestMeals} />
          <SummaryMetric label="Guest rice" value={data?.summary?.overall?.guestRice} />
        </div>

        <div className={styles.blockSummaries}>
          {["A", "B"].map((block) => (
            <section className={styles.blockSummary} key={block}>
              <h3>Block {block}</h3>
              <SummaryMetric label="Meals" value={data?.summary?.blocks?.[block]?.totalMeals} />
              <SummaryMetric label="Rice" value={data?.summary?.blocks?.[block]?.totalRice} />
              <SummaryMetric label="Guest meals" value={data?.summary?.blocks?.[block]?.guestMeals} />
              <SummaryMetric label="Guest rice" value={data?.summary?.blocks?.[block]?.guestRice} />
            </section>
          ))}
        </div>
        {blockOrderLabel && (
          <p className={styles.blockOrderNote}>
            Member order: {blockOrderLabel}
            {data?.meta?.blockOrderSource === "default" ? " (no manager block assignment)" : ""}
          </p>
        )}
      </section>

      <section className={styles.recordsBox} aria-label="Monthly member meal record grid">
        <div className={styles.recordsHeading}>
          <div>
            <span className={styles.eyebrow}>RECORD SHEET</span>
            <h2>{monthLabel} · {data?.daysInMonth || "--"} days</h2>
          </div>
          <div className={styles.legend} aria-label="Meal record color key">
            <span className={styles.legendItem}><span className={`${styles.legendSwatch} ${styles.blockASwatch}`} aria-hidden="true" />Block A</span>
            <span className={styles.legendItem}><span className={`${styles.legendSwatch} ${styles.blockBSwatch}`} aria-hidden="true" />Block B</span>
            <span className={styles.legendItem}><span className={`${styles.legendSwatch} ${styles.verifiedSwatch}`} aria-hidden="true" />Verified</span>
            <span className={styles.legendItem}><span className={styles.missingDot} aria-hidden="true" />Missing / unverified</span>
          </div>
        </div>

        {loading && <div className={styles.stateCard}>Loading monthly meal records...</div>}
        {!loading && unauthorized && (
          <div className={styles.stateCard} role="alert">Sign in with an authorized manager account to view these records.</div>
        )}
        {!loading && !unauthorized && error && (
          <div className={styles.stateCardError} role="alert">
            <p>{error}</p>
            <button type="button" className={styles.retryButton} onClick={() => loadRecords(selectedMonth)}>
              Try again
            </button>
          </div>
        )}
        {!loading && !unauthorized && !error && data && data.members.length === 0 && (
          <div className={styles.stateCard}>No active members are available for this month.</div>
        )}
        {!loading && !unauthorized && !error && data && data.members.length > 0 && (
          <div className={styles.tableScroller} tabIndex={0} aria-label="Scrollable meal records table">
            <table className={styles.recordsTable}>
              <thead>
                <tr>
                  <th className={`${styles.memberHeader} ${styles.stickyMember}`} rowSpan={2} scope="col">
                    Member
                  </th>
                  {data.days.map((day) => (
                    <th
                      className={`${styles.dayHeader} ${day.isFutureDate ? styles.futureHeader : ""}`}
                      key={day.date}
                      colSpan={2}
                      scope="colgroup"
                    >
                      <span>{day.dayNumber}</span>
                      <small>{day.weekday}</small>
                    </th>
                  ))}
                  <th className={styles.totalGroupHeader} colSpan={2} scope="colgroup">Member Total</th>
                </tr>
                <tr>
                  {data.days.flatMap((day) => [
                    <th className={styles.subHeader} key={`${day.date}-meals`} scope="col">Meals</th>,
                    <th className={styles.subHeader} key={`${day.date}-rice`} scope="col">Rice</th>,
                  ])}
                  <th className={styles.totalSubHeader} scope="col">Meals</th>
                  <th className={styles.totalSubHeader} scope="col">Rice</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((member) => (
                  <tr key={member.memberId}>
                    <th
                      className={`${styles.memberIdentity} ${styles.stickyMember} ${member.block === "A" ? styles.blockAIdentity : styles.blockBIdentity}`}
                      scope="row"
                    >
                      <div className={styles.memberIdentityContent}>
                        <MemberAvatar member={member} />
                        <span className={styles.memberCopy}>
                          <strong>{member.name}</strong>
                          <small>{member.memberId} · Room {member.room}</small>
                          <span className={`${styles.blockTag} ${member.block === "A" ? styles.blockATag : styles.blockBTag}`}>
                            Block {member.block}
                          </span>
                        </span>
                      </div>
                    </th>
                    {member.days.flatMap((day) => [
                      <MealCell
                        key={`${day.date}-meals`}
                        value={day.meals}
                        guestValue={day.guestMeals}
                        guestLabel="meals"
                        missing={day.hasMissingRecord}
                        future={day.isFutureDate}
                        status={day.status}
                        label={`Day ${day.dayNumber} meals for ${member.name}`}
                      />,
                      <MealCell
                        key={`${day.date}-rice`}
                        value={day.rice}
                        guestValue={day.guestRice}
                        guestLabel="rice"
                        missing={day.hasMissingRecord}
                        future={day.isFutureDate}
                        status={day.status}
                        label={`Day ${day.dayNumber} rice for ${member.name}`}
                      />,
                    ])}
                    <td className={styles.memberTotalCell} aria-label={`Monthly meals total for ${member.name}`}>
                      {formatTotal(member.totals.totalMeals)}
                    </td>
                    <td className={styles.memberTotalCell} aria-label={`Monthly rice total for ${member.name}`}>
                      {formatRiceTotal(member.totals.totalRice)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </motion.section>
  );
}

function EditMealRecords({ apiBase, onBack }) {
  const reduceMotion = useReducedMotion();
  const [selectedDate, setSelectedDate] = useState(() => getDateKeyInTimeZone());
  const [today, setToday] = useState(() => getDateKeyInTimeZone());
  const [records, setRecords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const [editingMember, setEditingMember] = useState("");
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [savedMember, setSavedMember] = useState("");
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const requestId = useRef(0);
  const touchStartX = useRef(null);
  const initialDraft = useRef(null);
  const datePickerRef = useRef(null);
  const firstDay = `${today.slice(0, 7)}-01`;
  const canNavigate = !editingMember && !saving && !loading;
  const calendarDays = buildCalendarDays(today);

  useEffect(() => {
    if (!datePickerOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!datePickerRef.current?.contains(event.target)) setDatePickerOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setDatePickerOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [datePickerOpen]);

  const loadDay = useCallback(async (date) => {
    const activeRequest = requestId.current + 1;
    requestId.current = activeRequest;
    setLoading(true);
    setLoadError("");
    setUnauthorized(false);
    setRecords(null);

    try {
      if (!getToken()) {
        setUnauthorized(true);
        return null;
      }
      const result = await apiRequest(
        `${apiBase}/meals/daily?date=${encodeURIComponent(date)}`
      );
      if (!result?.success || !Array.isArray(result.members) || !Array.isArray(result.blocks)) {
        throw new Error(result?.message || "The daily meal records response was incomplete.");
      }
      if (requestId.current === activeRequest) {
        setRecords(result);
        setToday(result.today);
      }
      return result;
    } catch (error) {
      if (requestId.current !== activeRequest) return null;
      if (error.status === 401) {
        clearToken();
        setUnauthorized(true);
      } else {
        setLoadError(error?.data?.message || error.message || "Unable to load daily meal records.");
      }
      return null;
    } finally {
      if (requestId.current === activeRequest) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    loadDay(selectedDate);
  }, [loadDay, selectedDate]);

  const changeDate = (nextDate) => {
    if (!canNavigate || nextDate < firstDay || nextDate > today) return;
    setDatePickerOpen(false);
    if (nextDate === selectedDate) return;
    setEditingMember("");
    setDraft(null);
    setSaveError("");
    setSaveSuccess("");
    setSavedMember("");
    initialDraft.current = null;
    setSelectedDate(nextDate);
  };

  const handleTouchEnd = (event) => {
    if (event.target.closest?.("[data-no-date-swipe]")) {
      touchStartX.current = null;
      return;
    }
    if (touchStartX.current === null || !canNavigate) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (distance > 55) changeDate(addDateDays(selectedDate, -1));
    if (distance < -55) changeDate(addDateDays(selectedDate, 1));
  };

  const handleTouchStart = (event) => {
    touchStartX.current = event.target.closest?.("[data-no-date-swipe]")
      ? null
      : event.touches[0].clientX;
  };

  const startEditing = (member) => {
    const nextDraft = createDailyDraft(member);
    setEditingMember(member.memberId);
    setDraft(nextDraft);
    initialDraft.current = {
      slots: JSON.stringify(createSlotPayload(nextDraft.slots)),
      guestMeals: nextDraft.guestMeals,
      guestRice: nextDraft.guestRice,
    };
    setSaveError("");
    setSaveSuccess("");
    setSavedMember("");
  };

  const updateDraftSlot = (slotId, changes) => {
    setDraft((current) => ({
      ...current,
      slots: { ...current.slots, [slotId]: { ...current.slots[slotId], ...changes } },
    }));
    setSaveError("");
  };

  const updateGuestDraft = (field, value) => {
    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === "guestMeals" && value === 0 ? { guestRice: 0 } : {}),
      ...(field === "guestMeals" && value === null ? { guestRice: null } : {}),
      ...(field === "guestMeals" && value > 0 && current.guestRice === null ? { guestRice: 0 } : {}),
    }));
    setSaveError("");
  };

  const saveMemberRecord = async (event, member) => {
    event.preventDefault();
    if (saving || !draft) return;
    const invalidQuantity = EDITABLE_MEAL_SLOTS.some(({ id }) => (
      draft.slots[id].meal && draft.slots[id].rice && (!Number.isFinite(draft.slots[id].riceCount) || draft.slots[id].riceCount <= 0)
    ));
    if (invalidQuantity) {
      setSaveError("Enter a rice quantity greater than zero for each enabled Rice option.");
      return;
    }

    const guestChanged = draft.guestMeals !== initialDraft.current?.guestMeals
      || draft.guestRice !== initialDraft.current?.guestRice;
    const slotsPayload = createSlotPayload(draft.slots);
    const slotsChanged = JSON.stringify(slotsPayload) !== initialDraft.current?.slots;
    if (!slotsChanged && !guestChanged) {
      setSaveError("Make a change before saving.");
      return;
    }

    if (
      guestChanged
      && (!Number.isInteger(draft.guestMeals) || draft.guestMeals < 0 || draft.guestMeals > 5
        || !Number.isFinite(draft.guestRice) || draft.guestRice < 0
        || (draft.guestRice > 0 && draft.guestMeals === 0))
    ) {
      setSaveError("Enter both guest quantities. Guest rice requires at least one guest meal.");
      return;
    }

    setSaving(true);
    setSaveError("");
    setSaveSuccess("");
    try {
      await apiRequest(`${apiBase}/meals/daily`, {
        method: "PUT",
        body: {
          memberId: member.memberId,
          date: selectedDate,
          ...(slotsChanged ? { slots: slotsPayload } : {}),
          ...(guestChanged ? {
            guest: { mealCount: draft.guestMeals, riceCount: draft.guestRice },
          } : {}),
        },
      });
      const refreshed = await loadDay(selectedDate);
      setEditingMember("");
      setDraft(null);
      initialDraft.current = null;
      setSavedMember(member.memberId);
      setSaveSuccess(refreshed
        ? `${member.name}'s meal record was saved.`
        : "The record was saved, but the daily list could not be refreshed. Reload to confirm.");
    } catch (error) {
      if (error.status === 401) {
        clearToken();
        setUnauthorized(true);
      }
      setSaveError(error?.data?.message || error.message || "Unable to save this meal record.");
    } finally {
      setSaving(false);
    }
  };

  const renderMember = (member) => {
    const isEditing = editingMember === member.memberId;
    return (
      <article className={`${styles.dailyMemberCard} ${savedMember === member.memberId ? styles.savedMemberCard : ""}`} key={member.memberId}>
        <div className={styles.dailyMemberSummary}>
          <div className={styles.dailyMemberIdentity}>
            <MemberAvatar member={member} />
            <span className={styles.dailyMemberCopy}>
              <strong>{member.name}</strong>
              <small>{member.memberId} · Room {member.room || "—"}</small>
            </span>
          </div>
          <div className={styles.dailyTotals}>
            <div className={`${styles.mealTotalBox} ${member.totals.meals === null ? styles.emptyMealTotal : ""}`}>
              <span>Meals</span>
              {member.totals.meals !== null && <strong>{member.totals.meals}</strong>}
            </div>
            <div className={`${styles.riceTotalBox} ${member.totals.rice === null ? styles.emptyRiceTotal : ""}`}>
              <span>Rice</span>
              {member.totals.rice !== null && <strong>{formatRiceTotal(member.totals.rice)}</strong>}
            </div>
            <div className={`${styles.guestTotalBox} ${member.guestMealCount === null ? styles.emptyGuestTotal : ""}`}>
              <span>Guest Meals</span>
              {member.guestMealCount !== null && <strong>{member.guestMealCount}</strong>}
            </div>
          </div>
          <button
            className={styles.memberEditButton}
            type="button"
            disabled={Boolean(editingMember) || saving}
            aria-expanded={isEditing}
            aria-label={`Edit meal record for ${member.name}`}
            onClick={() => startEditing(member)}
          >
            <Pencil size={15} />
            <span>Edit</span>
          </button>
        </div>

        <AnimatePresence initial={false}>
          {isEditing && draft && (
            <motion.form
              className={styles.memberEditor}
              onSubmit={(event) => saveMemberRecord(event, member)}
              initial={reduceMotion ? false : { height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
              style={{ overflow: "hidden" }}
            >
            <p className={styles.editorNote}>
              Meal slot changes confirm all three slots. Guest quantities are stored separately.
            </p>
            <div className={styles.mealSlotGrid}>
              {EDITABLE_MEAL_SLOTS.map(({ id, label }) => {
                const slot = draft.slots[id];
                return (
                  <fieldset className={styles.mealSlotEditor} key={id}>
                    <legend>{label}</legend>
                    <label className={styles.mealCheckbox}>
                      <input
                        type="checkbox"
                        checked={slot.meal}
                        disabled={saving}
                        onChange={(event) => updateDraftSlot(id, {
                          meal: event.target.checked,
                          mealCount: event.target.checked ? (slot.meal ? slot.mealCount : 1) : 0,
                          ...(!event.target.checked ? { rice: false } : {}),
                        })}
                      />
                      Meal
                    </label>
                    <label className={styles.mealCheckbox}>
                      <input
                        type="checkbox"
                        checked={slot.rice}
                        disabled={!slot.meal || saving}
                        onChange={(event) => updateDraftSlot(id, {
                          rice: event.target.checked,
                          ...(event.target.checked && slot.riceCount <= 0 ? { riceCount: 1 } : {}),
                        })}
                      />
                      Rice
                    </label>
                    <label className={styles.potQuantityLabel}>
                      Rice pot quantity
                      <select
                        value={slot.quantityChoice}
                        disabled={!slot.meal || !slot.rice || saving}
                        onChange={(event) => {
                          const quantityChoice = event.target.value;
                          updateDraftSlot(id, {
                            quantityChoice,
                            ...(POT_PRESETS[quantityChoice] !== undefined
                              ? { riceCount: POT_PRESETS[quantityChoice] }
                              : { riceCount: slot.riceCount > 0 ? slot.riceCount : 1 }),
                          });
                        }}
                      >
                        <option value="1">1 pot</option>
                        <option value="1.5">1.5 pots</option>
                        <option value="1.33">1.33 pots</option>
                        <option value="4/3">4/3 pots</option>
                        <option value="2">2 pots</option>
                        <option value="custom">Custom quantity</option>
                      </select>
                    </label>
                    {slot.quantityChoice === "custom" && (
                      <label className={styles.customQuantityLabel}>
                        Custom pots
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={slot.riceCount || ""}
                          disabled={!slot.meal || !slot.rice || saving}
                          onChange={(event) => updateDraftSlot(id, {
                            riceCount: event.target.value === "" ? 0 : Number(event.target.value),
                          })}
                        />
                      </label>
                    )}
                  </fieldset>
                );
              })}
            </div>
            <fieldset className={styles.guestEditor}>
              <legend>Guest quantities</legend>
              <label>
                Guest Meals
                <input
                  type="number"
                  min="0"
                  max="5"
                  step="1"
                  value={draft.guestMeals ?? ""}
                  disabled={saving}
                  onChange={(event) => updateGuestDraft(
                    "guestMeals",
                    event.target.value === "" ? null : Number(event.target.value)
                  )}
                />
              </label>
              <label>
                Guest Rice
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={draft.guestRice ?? ""}
                  disabled={saving}
                  onChange={(event) => updateGuestDraft(
                    "guestRice",
                    event.target.value === "" ? null : Number(event.target.value)
                  )}
                />
              </label>
            </fieldset>
            {saveError && isEditing && <p className={styles.editorError} role="alert">{saveError}</p>}
            <div className={styles.editorActions}>
              <button
                className={styles.cancelEditButton}
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditingMember("");
                  setDraft(null);
                  initialDraft.current = null;
                  setSaveError("");
                }}
              >
                <X size={15} />
                Cancel
              </button>
              <button className={styles.saveEditButton} type="submit" disabled={saving}>
                <Save size={15} />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
            </motion.form>
          )}
        </AnimatePresence>
      </article>
    );
  };

  return (
    <motion.section
      className={styles.page}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
    >
      <header className={styles.pageHeader}>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={16} />
          Meal Management
        </button>
        <div className={styles.pageTitleRow}>
          <span className={styles.pageIcon}><Pencil size={20} /></span>
          <div>
            <span className={styles.eyebrow}>DAILY MANAGEMENT</span>
            <h1>Edit Meal Records</h1>
            <p>Review and update each active member's meal and rice records.</p>
          </div>
        </div>
      </header>

      {saveSuccess && <p className={styles.saveSuccess} role="status">{saveSuccess}</p>}

      <section
        className={styles.dailyRecordCard}
        key={selectedDate}
        aria-label={`Meal records for ${formatDailyDate(selectedDate)}`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <header className={styles.dailyDateHeader}>
          <div className={styles.dailyDateTitle}>
            <span className={styles.eyebrow}>DAILY RECORD</span>
            <h2>{formatDailyDate(selectedDate)}</h2>
            <small>{selectedDate}</small>
          </div>
          <nav className={styles.dayNavigation} aria-label="Daily record navigation">
            <button
              type="button"
              onClick={() => changeDate(addDateDays(selectedDate, -1))}
              disabled={!canNavigate || selectedDate <= firstDay}
              aria-label="Previous Day"
              title="Previous Day"
            >
              <ChevronLeft size={17} />
              <span>Previous Day</span>
            </button>
            <button
              type="button"
              onClick={() => changeDate(addDateDays(selectedDate, 1))}
              disabled={!canNavigate || selectedDate >= today}
              aria-label="Next Day"
              title="Next Day"
            >
              <span>Next Day</span>
              <ChevronRight size={17} />
            </button>
            <div className={styles.datePickerControl} ref={datePickerRef} data-no-date-swipe>
              <button
                className={styles.calendarButton}
                type="button"
                disabled={!canNavigate}
                aria-label={`Choose a record date. Selected date: ${formatDailyDate(selectedDate)}`}
                aria-haspopup="dialog"
                aria-expanded={datePickerOpen}
                onClick={() => setDatePickerOpen((open) => !open)}
                title={`Selected: ${formatDailyDate(selectedDate)}`}
              >
                <CalendarDays size={16} />
                <span>Calendar</span>
              </button>
              {datePickerOpen && (
                <div className={styles.datePickerPopover} role="dialog" aria-label="Select meal record date">
                  <div className={styles.calendarHeading}>
                    <strong>{formatCalendarMonth(today)}</strong>
                    <small>Select a date up to today</small>
                  </div>
                  <div className={styles.calendarGrid} role="group" aria-label={formatCalendarMonth(today)}>
                    {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((weekday) => (
                      <span className={styles.calendarWeekday} key={weekday} aria-hidden="true">
                        {weekday}
                      </span>
                    ))}
                    {calendarDays.map((day, index) => {
                      if (day === null) {
                        return <span className={styles.calendarBlank} key={`blank-${index}`} aria-hidden="true" />;
                      }
                      const dateKey = `${today.slice(0, 7)}-${String(day).padStart(2, "0")}`;
                      const isSelected = dateKey === selectedDate;
                      const isToday = dateKey === today;
                      return (
                        <button
                          className={`${styles.calendarDay} ${isSelected ? styles.calendarDaySelected : ""} ${isToday ? styles.calendarDayToday : ""}`}
                          type="button"
                          key={dateKey}
                          aria-label={`${formatDailyDate(dateKey)}${isToday ? ", today" : ""}`}
                          aria-pressed={isSelected}
                          disabled={!canNavigate || dateKey < firstDay || dateKey > today}
                          onClick={() => changeDate(dateKey)}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </nav>
        </header>

        {editingMember && (
          <p className={styles.navigationHint}>Save or cancel the open edit before changing dates.</p>
        )}
        {loading && <div className={styles.stateCard}>Loading daily meal records...</div>}
        {!loading && unauthorized && (
          <div className={styles.stateCard} role="alert">Sign in with an authorized manager account to edit meal records.</div>
        )}
        {!loading && !unauthorized && loadError && (
          <div className={styles.stateCardError} role="alert">
            <p>{loadError}</p>
            <button type="button" className={styles.retryButton} onClick={() => loadDay(selectedDate)}>
              Try again
            </button>
          </div>
        )}
        {!loading && !unauthorized && !loadError && records && records.blocks.map(({ block, members }) => (
          <section className={styles.dailyBlock} key={block}>
            <header>
              <h3>Block {block}</h3>
              <span>{members.length} {members.length === 1 ? "member" : "members"}</span>
            </header>
            {members.length ? (
              <div className={styles.dailyMemberList}>{members.map(renderMember)}</div>
            ) : (
              <p className={styles.emptyBlock}>No active members in this block.</p>
            )}
          </section>
        ))}
      </section>
    </motion.section>
  );
}

function ManagerMealManagement({
  action,
  mealActions = {},
  apiBase,
  personalApiBase = "/api/member",
  sectionPath,
  landingPath = sectionPath,
  onBack,
  onNavigate,
}) {
  if (action === "members") {
    return (
      <AllMemberMealStatus
        apiBase={apiBase}
        onBack={() => onNavigate(landingPath)}
      />
    );
  }

  if (action === "personal") {
    return (
      <Meals
        onNavigate={(mealId) => onNavigate(`${sectionPath}/personal-${mealId}`)}
      />
    );
  }

  const personalAction = action?.startsWith("personal-")
    ? action.slice("personal-".length)
    : "";
  const PersonalMealAction = mealActions[personalAction];
  if (personalAction && PersonalMealAction) {
    return (
      <PersonalMealAction
        onBack={() => onNavigate(`${sectionPath}/personal`)}
        apiBase={personalApiBase}
      />
    );
  }
  if (personalAction) {
    return (
      <UnderDevelopment
        title="Personal Meal Action"
        Icon={Utensils}
        onBack={() => onNavigate(`${sectionPath}/personal`)}
      />
    );
  }

  if (action === "records") {
    return (
      <MealRecords
        apiBase={apiBase}
        onBack={() => onNavigate(landingPath)}
      />
    );
  }

  if (action === "edit") {
    return (
      <EditMealRecords
        apiBase={apiBase}
        onBack={() => onNavigate(landingPath)}
      />
    );
  }

  return (
    <motion.section
      className={styles.page}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
    >
      <header className={styles.pageHeader}>
        {onBack && (
          <button type="button" className={styles.backButton} onClick={onBack}>
            <ArrowLeft size={16} />
            Manager Dashboard
          </button>
        )}
        <div className={styles.pageTitleRow}>
          <span className={styles.pageIcon}><Utensils size={21} /></span>
          <div>
            <span className={styles.eyebrow}>MANAGER TOOLS</span>
            <h1>Meal Management</h1>
            <p>Manage your personal meal information and view member records.</p>
          </div>
        </div>
      </header>

      <div className={styles.optionList}>
        {OPTIONS.map(({ id, title, description, Icon }) => (
          <button
            className={styles.optionCard}
            type="button"
            key={id}
            onClick={() => onNavigate(`${sectionPath}/${id}`)}
          >
            <span className={styles.optionIcon}><Icon size={20} /></span>
            <span className={styles.optionCopy}>
              <strong>{title}</strong>
              <small>{description}</small>
            </span>
            <ArrowRight size={18} className={styles.optionArrow} />
          </button>
        ))}
      </div>
    </motion.section>
  );
}

export default ManagerMealManagement;
