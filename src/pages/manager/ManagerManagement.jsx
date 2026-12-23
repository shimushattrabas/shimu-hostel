import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  CookingPot,
  CreditCard,
  HandCoins,
  Info,
  Plus,
  ReceiptText,
  ShieldAlert,
  ShoppingBasket,
  Split,
  Trash2
} from "lucide-react";

import profileImage from "../../assets/profile.png";
import { apiRequest } from "../../api/client";
import MealActionPopup from "../meals/MealActionPopup";
import { getCurrentMonthKey, getDateKeyInTimeZone, getMonthLabel } from "../meals/mealDate";
import mealStyles from "../../css/Meals.module.css";
import styles from "../../css/ManagerManagement.module.css";
import { getRiceManagementText } from "../../i18n/riceManagement.js";

const riceText = getRiceManagementText();

const MEAL_SLOTS = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
];

const MENU_ITEMS = [
  {
    id: "check-meal",
    title: "Check Current Meal Summary and Confirm",
    text: "Review meal panels and prepare confirmation controls for the current meal service.",
    Icon: ClipboardCheck,
  },
  {
    id: "market-list",
    title: "Market List",
    text: "Plan market dates, responsible members, and shopping item drafts.",
    Icon: ShoppingBasket,
  },
  {
    id: "rice-management",
    title: riceText.menuTitle,
    text: riceText.menuDescription,
    Icon: CookingPot,
  },
  {
    id: "meal-balance",
    title: "Meal Balance",
    text: "Review member deposits and manage meal funds.",
    Icon: HandCoins,
  },
  {
    id: "meal-expenses",
    title: "Meal Expenses",
    text: "Record cash and credit purchases and review meal expense history.",
    Icon: ReceiptText,
  },
  {
    id: "credit-payments",
    title: "Credit Payments",
    text: "Record payments and review outstanding market credit.",
    Icon: CreditCard,
  },
  {
    id: "next-month-billing",
    title: "Next Month Billing",
    text: "Prepare and save upcoming member-wise WiFi, electricity, gas, and Khala charges.",
    Icon: ReceiptText,
  },
  {
    id: "monthly-bill",
    title: "Confirm Monthly Bill",
    text: "Review month-based bill sections and prepare confirmation details.",
    Icon: ReceiptText,
  },
  {
    id: "distribute-bill",
    title: "Distribute Bill",
    text: "Prepare bill types, block targets, and distribution previews.",
    Icon: Split,
  },
];

const BILL_TYPES = [
  { id: "electricity", label: "Electricity Bill" },
  { id: "household", label: "Common Household Expense" },
  { id: "custom", label: "Custom Bill" },
];

const BILL_SECTIONS = [
  "Current month's house rent",
  "Previous month's house/household bill (খালার বিল)",
  "Previous month's outstanding balance",
  "Current month's electricity bill",
  "Other applicable bill items",
  "Total amount due",
  "Amount received",
  "Remaining balance",
  "Confirmation status",
];

function PageHeader({ eyebrow, title, intro, onBack, backLabel = "Back to Manager Menu" }) {
  return (
    <header className={styles.header}>
      <div className={styles.headerCopy}>
        <span className={styles.eyebrow}>
          <span className={styles.sectionIcon} aria-hidden="true">
            <ClipboardCheck size={16} />
          </span>
          {eyebrow}
        </span>
        <h2 className={styles.title}>{title}</h2>
        {intro && <p className={styles.intro}>{intro}</p>}
      </div>
      <button type="button" className={styles.backButton} onClick={onBack}>
        <ArrowLeft size={16} />
        {backLabel}
      </button>
    </header>
  );
}

function BackendRequired({ title, text }) {
  return (
    <div className={styles.emptyState} role="status">
      <ShieldAlert size={28} />
      <p className={styles.emptyStateTitle}>{title}</p>
      <p className={styles.emptyStateText}>{text}</p>
    </div>
  );
}

function Notice({ children }) {
  return (
    <div className={styles.notice} role="status">
      <Info size={16} />
      <span>{children}</span>
    </div>
  );
}

function Avatar({ profile, large = false }) {
  const image = profile?.profileImage || profileImage;
  const name = profile?.name || "M";

  return image ? (
    <img className={styles.avatar} src={image} alt="" style={large ? { width: 46, height: 46 } : undefined} />
  ) : (
    <span className={styles.avatarFallback} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

function MemberIdentityCell({ profile }) {
  return (
    <div className={styles.memberCell}>
      <Avatar profile={profile} />
      <span>
        <span className={styles.memberName}>{profile?.name || "Unnamed profile"}</span>
        <span className={styles.memberMeta}>
          {profile?.memberId || "ID unavailable"}
          {profile?.block ? ` · Block ${profile.block}` : ""}
          {profile?.room ? ` · ${profile.room}` : ""}
        </span>
      </span>
    </div>
  );
}

function ManagerMenu({ onNavigate }) {
  return (
    <>
      <PageHeader
        eyebrow="MANAGER TOOLS"
        title="Management Menu"
        intro="Choose a management area to prepare the next workflow. Draft controls do not save data until a safe manager backend endpoint is available."
        onBack={() => onNavigate("/manager/home")}
      />

      <div className={styles.menuGrid}>
        {MENU_ITEMS.map(({ id, title, text, Icon }) => (
          <button
            key={id}
            type="button"
            className={styles.menuCard}
            onClick={() => onNavigate(`/manager/manager/${id}`)}
          >
            <span className={styles.menuIcon}>
              <Icon size={20} />
            </span>
            <span>
              <span className={styles.menuTitle}>{title}</span>
              <span className={styles.menuDescription}>{text}</span>
            </span>
            <ArrowRight className={styles.arrowIcon} size={16} />
          </button>
        ))}
      </div>
    </>
  );
}

function MealConfirmation({ apiBase, profile, onNavigate, onShowPopup }) {
  const [expandedSlot, setExpandedSlot] = useState(MEAL_SLOTS[0].id);
  const [todayMeal, setTodayMeal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const data = await apiRequest(`${apiBase}/meals/today`);
        if (active) setTodayMeal(data?.meal || null);
      } catch (err) {
        if (active) setLoadError(err.message || "Unable to load recorded meal information");
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => { active = false; };
  }, [apiBase]);

  const member = profile || todayMeal?.profile || null;
  const hasMember = Boolean(member?.name || member?.memberId);

  const actualValues = (slotId) => {
    const slot = todayMeal?.today?.slots?.[slotId];
    if (!slot || (slot.status !== "verified" && slot.status !== "partial")) {
      return { meal: "", rice: "", label: "Not recorded" };
    }
    return {
      meal: slot.mealCount ?? "",
      rice: slot.riceCount ?? "",
      label: slot.status === "verified" ? "Recorded" : "Partial record",
    };
  };

  return (
    <>
      <PageHeader
        eyebrow="MEAL CONFIRMATION"
        title="Check Current Meal Summary and Confirm"
        intro="Expand one meal panel at a time and review the prepared confirmation structure."
        onBack={() => onNavigate("/manager/manager")}
      />

      <Notice>
        No reliable current-meal signal is exposed by the existing APIs, so no meal time is guessed. The first panel is expanded by default.
        Recorded meal values below are read-only consumption data, not pending member requests. A meal-request API is required before
        requested counts or confirmation writes can be shown.
      </Notice>

      {loadError && <Notice>Recorded meal data could not be loaded: {loadError}</Notice>}

      <div className={styles.mealPanels}>
        {MEAL_SLOTS.map(({ id, label }, index) => {
          const expanded = expandedSlot === id;
          const actual = actualValues(id);

          return (
            <section key={id} className={styles.panel}>
              <button
                type="button"
                className={styles.panelButton}
                onClick={() => setExpandedSlot(id)}
                aria-expanded={expanded}
              >
                <span className={styles.panelIndex}>{index + 1}</span>
                <span className={styles.panelTitle}>{label}</span>
                <span className={`${styles.panelBadge} ${expanded ? "" : styles.panelBadgeMuted}`}>
                  {expanded ? "Open" : "Select"}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    key={`${id}-body`}
                    className={styles.panelBody}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                  >
                    {!hasMember ? (
                      <BackendRequired
                        title="Member data unavailable"
                        text="No authenticated member profile is available to populate this meal table. No member rows are fabricated."
                      />
                    ) : (
                      <>
                        <div className={styles.tableWrap}>
                          <table className={styles.table}>
                            <thead>
                              <tr>
                                <th>Member</th>
                                <th>Requested meals</th>
                                <th>Requested rice</th>
                                <th>Actual meals</th>
                                <th>Actual rice</th>
                                <th>Record state</th>
                                <th>Confirm</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td><MemberIdentityCell profile={member} /></td>
                                <td><span className={styles.unavailable}>Unavailable</span></td>
                                <td><span className={styles.unavailable}>Unavailable</span></td>
                                <td>
                                  <input
                                    className={styles.smallInput}
                                    type="number"
                                    min="0"
                                    value={actual.meal}
                                    disabled
                                    aria-label={`${label} actual meal count`}
                                  />
                                </td>
                                <td>
                                  <input
                                    className={styles.smallInput}
                                    type="number"
                                    min="0"
                                    value={actual.rice}
                                    disabled
                                    aria-label={`${label} actual rice count`}
                                  />
                                </td>
                                <td>{loading ? "Loading..." : actual.label}</td>
                                <td>
                                  <button type="button" className={styles.primaryButton} onClick={onShowPopup}>
                                    <CheckCircle2 size={14} />
                                    Confirm
                                  </button>
                                </td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                        <p className={styles.fieldNote}>
                          Actual-value controls are disabled because editing meal records is not connected. No confirmation is saved.
                        </p>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          );
        })}
      </div>
    </>
  );
}

function MarketList({ onNavigate, onShowPopup }) {
  const today = getDateKeyInTimeZone();
  const [scheduleDate, setScheduleDate] = useState(today);
  const [scheduleDates, setScheduleDates] = useState([]);
  const [listDate, setListDate] = useState(today);
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [note, setNote] = useState("");
  const [draftItems, setDraftItems] = useState([]);
  const [draftError, setDraftError] = useState("");
  const [showItemForm, setShowItemForm] = useState(false);
  const itemInputRef = useRef(null);

  const addScheduleDate = () => {
    const date = scheduleDate || today;
    setScheduleDates((dates) => (dates.includes(date) ? dates : [...dates, date].sort()));
  };

  const openItemForm = () => {
    setListDate(scheduleDate || listDate || today);
    setShowItemForm(true);
    window.requestAnimationFrame(() => itemInputRef.current?.focus());
  };

  const addDraftItem = () => {
    const name = itemName.trim();
    const amount = Number(quantity);
    if (!name || !Number.isFinite(amount) || amount <= 0) {
      setDraftError("Enter an item name and a positive quantity.");
      return;
    }
    setDraftError("");
    setDraftItems((items) => [
      ...items,
      { id: `${Date.now()}-${items.length}`, date: listDate, name, quantity: amount, unit: unit.trim() || "pcs", note: note.trim() },
    ]);
    setItemName("");
    setQuantity("");
    setNote("");
  };

  const removeDraftItem = (id) => {
    setDraftItems((items) => items.filter((item) => item.id !== id));
  };

  return (
    <>
      <PageHeader
        eyebrow="MARKET MANAGEMENT"
        title="Market List"
        intro="Prepare market dates, responsibility assignments, and shopping item drafts. Nothing is saved by this page."
        onBack={() => onNavigate("/manager/manager")}
      />

      <Notice>
        Member assignment requires an authorized manager member-list endpoint. The member selector is therefore disabled.
        Market schedule and market-list items below are local page drafts only.
      </Notice>

      <div className={styles.summaryGrid}>
        <div className={styles.summaryTile}>
          <span className={styles.summaryLabel}>Market Schedule</span>
          <span className={styles.summaryValue}>Draft only</span>
        </div>
        <div className={styles.summaryTile}>
          <span className={styles.summaryLabel}>Upcoming market date</span>
          <span className={styles.summaryValue}>{scheduleDates[0] || scheduleDate || "Not selected"}</span>
        </div>
        <div className={styles.summaryTile}>
          <span className={styles.summaryLabel}>Assigned member</span>
          <span className={styles.summaryValue}>Backend required</span>
        </div>
      </div>

      <section className={styles.sectionCard}>
        <h3 className={styles.sectionTitle}>Market Schedule</h3>
        <p className={styles.sectionText}>Choose dates in advance, then assign the responsible member once a manager member-list API exists.</p>
        <div className={styles.fieldRow}>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="market-schedule-date">Market date</label>
            <input
              id="market-schedule-date"
              className={styles.input}
              type="date"
              value={scheduleDate}
              onChange={(event) => setScheduleDate(event.target.value)}
            />
          </div>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="market-member">Responsible member</label>
            <select id="market-member" className={styles.select} disabled>
              <option>Member selection requires backend integration</option>
            </select>
            <p className={styles.fieldNote}>No member options are fabricated.</p>
          </div>
          <button type="button" className={styles.secondaryButton} onClick={addScheduleDate} disabled={!scheduleDate}>
            <Plus size={14} />
            Add draft date
          </button>
        </div>

        {scheduleDates.length > 0 && (
          <div className={styles.draftList}>
            {scheduleDates.map((date) => (
              <div key={date} className={styles.draftItem}>
                <span className={styles.draftItemName}>{date}</span>
                <span className={styles.draftItemMeta}>Assigned member: backend required</span>
                <button
                  type="button"
                  className={styles.removeButton}
                  onClick={() => setScheduleDates((dates) => dates.filter((item) => item !== date))}
                  aria-label={`Remove ${date}`}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        <p className={styles.fieldNote}>
          Multiple dates can be queued as drafts. Assignment cannot be saved until a manager member-list endpoint exists.
        </p>
      </section>

      <section className={styles.sectionCard}>
        <div className={styles.header}>
          <div className={styles.headerCopy}>
            <h3 className={styles.sectionTitle}>Market List</h3>
            <p className={styles.sectionText}>Add shopping items to a local draft list for the selected market date.</p>
          </div>
          <button
            type="button"
            className={styles.iconButton}
            onClick={openItemForm}
            aria-label="Open add market list item form"
            title="Add market list item"
          >
            <Plus size={19} />
          </button>
        </div>

        <AnimatePresence initial={false}>
          {showItemForm && (
            <motion.div
              key="market-item-form"
              style={{ overflow: "hidden" }}
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <div className={styles.fieldRow}>
                <div className={mealStyles.toggleField}>
                  <label className={styles.fieldLabel} htmlFor="market-list-date">Market date</label>
                  <input
                    id="market-list-date"
                    className={styles.input}
                    type="date"
                    value={listDate}
                    onChange={(event) => setListDate(event.target.value)}
                  />
                </div>
                <div className={mealStyles.toggleField}>
                  <label className={styles.fieldLabel} htmlFor="market-item">Shopping item</label>
                  <input
                    ref={itemInputRef}
                    id="market-item"
                    className={styles.input}
                    type="text"
                    placeholder="e.g. Rice"
                    value={itemName}
                    onChange={(event) => setItemName(event.target.value)}
                  />
                </div>
                <div className={mealStyles.toggleField}>
                  <label className={styles.fieldLabel} htmlFor="market-quantity">Quantity</label>
                  <input
                    id="market-quantity"
                    className={styles.input}
                    type="number"
                    min="0"
                    step="any"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                  />
                </div>
                <div className={mealStyles.toggleField}>
                  <label className={styles.fieldLabel} htmlFor="market-unit">Unit</label>
                  <input
                    id="market-unit"
                    className={styles.input}
                    type="text"
                    value={unit}
                    onChange={(event) => setUnit(event.target.value)}
                  />
                </div>
              </div>

              <div className={mealStyles.toggleField} style={{ marginTop: 12 }}>
                <label className={styles.fieldLabel} htmlFor="market-note">Optional note</label>
                <textarea
                  id="market-note"
                  className={styles.textarea}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Optional reference or instruction"
                />
              </div>

              {draftError && <p className={styles.fieldNote}>{draftError}</p>}

              <div className={styles.buttonRow}>
                <button type="button" className={styles.primaryButton} onClick={addDraftItem}>
                  <Plus size={15} />
                  Add item
                </button>
                <button type="button" className={styles.secondaryButton} onClick={() => setShowItemForm(false)}>
                  Close form
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className={styles.buttonRow}>
          <button type="button" className={styles.secondaryButton} onClick={onShowPopup}>
            Save market list
          </button>
        </div>

        <div className={styles.draftList}>
          {draftItems.length === 0 ? (
            <p className={styles.fieldNote}>No draft items yet. Use the plus control to open the form and add items.</p>
          ) : draftItems.map((item) => (
            <div key={item.id} className={styles.draftItem}>
              <span className={styles.draftItemName}>{item.name}</span>
              <span className={styles.draftItemMeta}>{item.date} · {item.quantity} {item.unit}</span>
              {item.note && <span className={styles.draftItemMeta}>— {item.note}</span>}
              <button
                type="button"
                className={styles.removeButton}
                onClick={() => removeDraftItem(item.id)}
                aria-label={`Remove ${item.name}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

function MealFunds({ profile, onNavigate }) {
  const member = profile?.memberId ? profile : null;

  return (
    <>
      <PageHeader
        eyebrow="MEAL FUNDS"
        title="Add Meal Funds"
        intro="Open a member profile to prepare a meal fund deposit. No member or financial data is invented."
        onBack={() => onNavigate("/manager/manager")}
      />

      <Notice>
        An authorized all-member manager API is not available. The card below is the authenticated manager account's own linked profile,
        not a full member list. Balances, deposits, and fund writes require backend integration.
      </Notice>

      {!member ? (
        <BackendRequired
          title="Member data unavailable"
          text="No linked member profile was returned by the authenticated dashboard, so no member cards can be displayed."
        />
      ) : (
        <div className={styles.memberGrid}>
          <button
            type="button"
            className={styles.memberCard}
            onClick={() => onNavigate("/manager/manager/meal-funds-details")}
          >
            <Avatar profile={member} large />
            <span className={styles.memberDetails}>
              <span className={styles.memberRole}>Authenticated linked profile</span>
              <span className={styles.memberName}>{member.name}</span>
              <span className={styles.memberMeta}>
                {member.memberId}
                {member.block ? ` · Block ${member.block}` : ""}
                {member.room ? ` · Room ${member.room}` : ""}
              </span>
            </span>
            <ArrowRight size={15} className={styles.arrowIcon} />
          </button>
        </div>
      )}
    </>
  );
}

function MealFundsDetails({ profile, onNavigate, onShowPopup }) {
  const member = profile || null;
  const today = getDateKeyInTimeZone();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");

  return (
    <>
      <PageHeader
        eyebrow="MEAL FUNDS"
        title="Meal Funds Details"
        intro="Prepare fund information for the selected linked profile. Deposits are not written."
        onBack={() => onNavigate("/manager/manager/meal-funds")}
      />

      <div className={styles.detailsGrid}>
        <section className={styles.sectionCard}>
          <h3 className={styles.sectionTitle}>Member profile</h3>
          {member ? (
            <div className={styles.memberCell}>
              <Avatar profile={member} large />
              <span>
                <span className={styles.memberName}>{member.name}</span>
                <span className={styles.memberMeta}>
                  {member.memberId}
                  {member.block ? ` · Block ${member.block}` : ""}
                  {member.room ? ` · Room ${member.room}` : ""}
                </span>
              </span>
            </div>
          ) : (
            <p className={styles.unavailable}>Profile unavailable.</p>
          )}
        </section>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionTitle}>Current meal fund balance</h3>
          <p className={styles.unavailable}>Unavailable — no authorized manager balance API.</p>
        </section>

        <section className={styles.sectionCard}>
          <h3 className={styles.sectionTitle}>Deposit / fund history</h3>
          <p className={styles.unavailable}>Unavailable — member deposit records are not an all-member management API.</p>
        </section>
      </div>

      <section className={styles.sectionCard} style={{ marginTop: 14 }}>
        <h3 className={styles.sectionTitle}>Add funds</h3>
        <div className={styles.fieldRow}>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="fund-amount">Amount</label>
            <input
              id="fund-amount"
              className={styles.input}
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </div>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="fund-date">Date</label>
            <input
              id="fund-date"
              className={styles.input}
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="fund-reference">Note / reference</label>
            <input
              id="fund-reference"
              className={styles.input}
              type="text"
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </div>
          <button type="button" className={styles.primaryButton} onClick={onShowPopup}>
            <HandCoins size={15} />
            Add funds
          </button>
        </div>
        <p className={styles.fieldNote}>No balance is changed and no transaction is saved from this page.</p>
      </section>
    </>
  );
}

function MonthlyBill({ profile, currentMonthKey, onNavigate }) {
  const member = profile?.memberId ? profile : null;
  const monthLabel = getMonthLabel(currentMonthKey);

  return (
    <>
      <PageHeader
        eyebrow="MONTHLY BILL"
        title="Confirm Monthly Bill"
        intro={`Month: ${monthLabel || currentMonthKey}. Open a member profile to review the bill confirmation layout.`}
        onBack={() => onNavigate("/manager/manager")}
      />

      <Notice>
        A manager member-list API and bill/payment models are not available. The card below is only the authenticated manager account's
        linked profile, not the full active member list. No amounts are calculated or invented.
      </Notice>

      {!member ? (
        <BackendRequired
          title="Member data unavailable"
          text="No linked member profile was returned by the authenticated dashboard, so no member cards can be displayed."
        />
      ) : (
        <div className={styles.memberGrid}>
          <button
            type="button"
            className={styles.memberCard}
            onClick={() => onNavigate("/manager/manager/monthly-bill-details")}
          >
            <Avatar profile={member} large />
            <span className={styles.memberDetails}>
              <span className={styles.memberRole}>Linked profile only</span>
              <span className={styles.memberName}>{member.name}</span>
              <span className={styles.memberMeta}>
                {member.memberId}
                {member.block ? ` · Block ${member.block}` : ""}
                {member.room ? ` · Room ${member.room}` : ""}
              </span>
            </span>
            <ArrowRight size={15} className={styles.arrowIcon} />
          </button>
        </div>
      )}
    </>
  );
}

function MonthlyBillDetails({ profile, currentMonthKey, onNavigate, onShowPopup }) {
  const monthLabel = getMonthLabel(currentMonthKey);
  const member = profile || null;

  return (
    <>
      <PageHeader
        eyebrow="MONTHLY BILL"
        title="Monthly Bill Details"
        intro={`Bill sections prepared for ${monthLabel || currentMonthKey}. Values remain unavailable until billing APIs exist.`}
        onBack={() => onNavigate("/manager/manager/monthly-bill")}
      />

      <Notice>
        Rent, household bill, outstanding balance, electricity bill, payments, and confirmation status are not present in the existing
        manager APIs. No fake payable amount is shown.
      </Notice>

      <section className={styles.sectionCard}>
        <h3 className={styles.sectionTitle}>Member</h3>
        {member ? <MemberIdentityCell profile={member} /> : <p className={styles.unavailable}>Profile unavailable.</p>}
      </section>

      <div className={styles.billSections}>
        {BILL_SECTIONS.map((label) => (
          <div key={label} className={styles.billSection}>
            <span className={styles.billSectionLabel}>{label}</span>
            <span className={styles.billSectionValue}>Unavailable</span>
          </div>
        ))}
      </div>

      <div className={styles.buttonRow}>
        <button type="button" className={styles.primaryButton} onClick={onShowPopup}>
          <CheckCircle2 size={15} />
          Confirm bill
        </button>
      </div>
    </>
  );
}

function DistributeBill({ currentMonthKey, onNavigate, onShowPopup }) {
  const [billTypeId, setBillTypeId] = useState("electricity");
  const [customName, setCustomName] = useState("");
  const [customTypes, setCustomTypes] = useState([]);
  const [monthKey, setMonthKey] = useState(currentMonthKey);
  const [totalAmount, setTotalAmount] = useState("");
  const [method, setMethod] = useState("both");
  const [targets, setTargets] = useState({ A: true, B: true });
  const [description, setDescription] = useState("");
  const [blockTotals, setBlockTotals] = useState({ A: "", B: "" });

  const billType = useMemo(() => {
    if (billTypeId.startsWith("custom:")) {
      return { id: billTypeId, label: billTypeId.slice(7), custom: true };
    }
    return BILL_TYPES.find((type) => type.id === billTypeId) || BILL_TYPES[0];
  }, [billTypeId]);

  useEffect(() => {
    setMonthKey(currentMonthKey);
  }, [currentMonthKey]);

  const addCustomType = () => {
    const name = customName.trim();
    if (!name || customTypes.includes(name)) return;
    setCustomTypes((types) => [...types, name]);
    setBillTypeId(`custom:${name}`);
    setCustomName("");
  };

  const showBlockSplit = billType.id === "electricity" || method === "block-a" || method === "block-b" || method === "both";

  return (
    <>
      <PageHeader
        eyebrow="BILL DISTRIBUTION"
        title="Distribute Bill"
        intro="Prepare a local bill distribution draft. No member allocations are calculated and no bill is saved."
        onBack={() => onNavigate("/manager/manager")}
      />

      <Notice>
        Distribution requires a reliable member list and billing API. Target controls and block totals below are draft inputs only;
        member allocations remain unavailable.
      </Notice>

      <section className={styles.sectionCard}>
        <h3 className={styles.sectionTitle}>Bill type</h3>
        <div className={styles.typeChips}>
          {BILL_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              className={`${styles.typeChip} ${billTypeId === type.id ? styles.typeChipActive : ""}`}
              onClick={() => setBillTypeId(type.id)}
            >
              {type.label}
            </button>
          ))}
          {customTypes.map((type) => (
            <button
              key={type}
              type="button"
              className={`${styles.typeChip} ${billTypeId === `custom:${type}` ? styles.typeChipActive : ""}`}
              onClick={() => setBillTypeId(`custom:${type}`)}
            >
              {type}
            </button>
          ))}
        </div>

        <div className={styles.fieldRow}>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="custom-bill-name">Add custom bill type</label>
            <input
              id="custom-bill-name"
              className={styles.input}
              type="text"
              value={customName}
              onChange={(event) => setCustomName(event.target.value)}
              placeholder="e.g. Water Bill"
            />
          </div>
          <button type="button" className={styles.secondaryButton} onClick={addCustomType}>
            <Plus size={15} />
            Add draft type
          </button>
        </div>
      </section>

      <section className={styles.sectionCard}>
        <h3 className={styles.sectionTitle}>Distribution details</h3>
        <div className={styles.fieldRow}>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="bill-month">Month</label>
            <input
              id="bill-month"
              className={styles.input}
              type="month"
              value={monthKey}
              onChange={(event) => setMonthKey(event.target.value)}
            />
          </div>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="bill-total">Total amount</label>
            <input
              id="bill-total"
              className={styles.input}
              type="number"
              min="0"
              step="0.01"
              value={totalAmount}
              onChange={(event) => setTotalAmount(event.target.value)}
            />
          </div>
          <div className={mealStyles.toggleField}>
            <label className={styles.fieldLabel} htmlFor="bill-method">Distribution method</label>
            <select
              id="bill-method"
              className={styles.select}
              value={method}
              onChange={(event) => setMethod(event.target.value)}
            >
              <option value="block-a">Block A</option>
              <option value="block-b">Block B</option>
              <option value="both">Both blocks</option>
              <option value="custom">Custom configuration</option>
            </select>
          </div>
        </div>

        <div style={{ marginTop: 14 }}>
          <span className={styles.fieldLabel}>Target blocks (draft)</span>
          <div className={styles.buttonRow}>
            {["A", "B"].map((block) => (
              <label key={block} className={styles.typeChip}>
                <input
                  type="checkbox"
                  checked={targets[block]}
                  onChange={(event) => setTargets((current) => ({ ...current, [block]: event.target.checked }))}
                />
                {" "}Block {block}
              </label>
            ))}
            <span className={styles.fieldNote}>Target members require backend integration.</span>
          </div>
        </div>

        <div className={mealStyles.toggleField} style={{ marginTop: 12 }}>
          <label className={styles.fieldLabel} htmlFor="bill-description">Description / note</label>
          <textarea
            id="bill-description"
            className={styles.textarea}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </section>

      {showBlockSplit && (
        <section className={styles.sectionCard}>
          <h3 className={styles.sectionTitle}>Block totals and allocations</h3>
          <div className={styles.blockGrid}>
            {["A", "B"].map((block) => (
              <div key={block} className={styles.blockCard}>
                <h4 className={styles.blockTitle}>Block {block}</h4>
                <div className={mealStyles.toggleField}>
                  <label className={styles.fieldLabel} htmlFor={`block-${block}-total`}>Block {block} total</label>
                  <input
                    id={`block-${block}-total`}
                    className={styles.input}
                    type="number"
                    min="0"
                    step="0.01"
                    value={blockTotals[block]}
                    onChange={(event) => setBlockTotals((current) => ({ ...current, [block]: event.target.value }))}
                  />
                </div>
                <p className={styles.fieldNote}>Member allocations: backend member list required.</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className={styles.sectionCard}>
        <h3 className={styles.sectionTitle}>Distribution preview</h3>
        <div className={styles.detailList}>
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Bill type</span>
            <span className={styles.detailValue}>{billType.label}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Month</span>
            <span className={styles.detailValue}>{getMonthLabel(monthKey) || monthKey}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Total amount</span>
            <span className={styles.detailValue}>{totalAmount === "" ? "Not entered" : totalAmount}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Distribution method</span>
            <span className={styles.detailValue}>{method.replace("-", " ")}</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailLabel}>Member allocations</span>
            <span className={styles.detailValue}>Unavailable — backend required</span>
          </div>
        </div>

        <div className={styles.buttonRow}>
          <button type="button" className={styles.primaryButton} onClick={onShowPopup}>
            <Split size={15} />
            Distribute / Confirm
          </button>
        </div>
        <p className={styles.fieldNote}>Nothing is distributed, saved, or confirmed from this draft.</p>
      </section>
    </>
  );
}

function ManagerManagement({ action, apiBase, basePath = "/manager", onNavigate, profile, dashboardMeta }) {
  const [popupVisible, setPopupVisible] = useState(false);
  const [popupKey, setPopupKey] = useState(0);

  // Existing manager links are written relative to /manager; remap them when
  // the same tools are opened from the Admin dashboard.
  const goTo = useCallback((path) => {
    const target = path.startsWith("/manager")
      ? `${basePath}${path.slice("/manager".length)}`
      : path;
    onNavigate(target);
  }, [basePath, onNavigate]);

  const showPopup = useCallback(() => {
    setPopupKey((key) => key + 1);
    setPopupVisible(true);
  }, []);
  const dismissPopup = useCallback(() => setPopupVisible(false), []);

  const currentMonthKey = dashboardMeta?.currentMonth || getCurrentMonthKey();

  const sections = {
    "check-meal": (
      <MealConfirmation
        apiBase={apiBase}
        profile={profile}
        onNavigate={goTo}
        onShowPopup={showPopup}
      />
    ),
    "market-list": <MarketList onNavigate={goTo} onShowPopup={showPopup} />,
    "meal-funds": <MealFunds profile={profile} onNavigate={goTo} />,
    "meal-funds-details": <MealFundsDetails profile={profile} onNavigate={goTo} onShowPopup={showPopup} />,
    "monthly-bill": (
      <MonthlyBill
        profile={profile}
        currentMonthKey={currentMonthKey}
        onNavigate={goTo}
      />
    ),
    "monthly-bill-details": (
      <MonthlyBillDetails
        profile={profile}
        currentMonthKey={currentMonthKey}
        onNavigate={goTo}
        onShowPopup={showPopup}
      />
    ),
    "distribute-bill": (
      <DistributeBill
        currentMonthKey={currentMonthKey}
        onNavigate={goTo}
        onShowPopup={showPopup}
      />
    ),
  };

  const content = !action
    ? <ManagerMenu onNavigate={goTo} />
    : sections[action] || (
      <>
        <PageHeader
          eyebrow="MANAGER TOOLS"
          title="Section unavailable"
          intro="That manager section does not exist."
          onBack={() => goTo("/manager/manager")}
        />
        <BackendRequired
          title="Unknown manager section"
          text="Return to the management menu and choose one of the available options."
        />
      </>
    );

  return (
    <div className={styles.page}>
      {content}
      <MealActionPopup
        visible={popupVisible}
        popupKey={popupKey}
        onDismiss={dismissPopup}
      />
    </div>
  );
}

export default ManagerManagement;
