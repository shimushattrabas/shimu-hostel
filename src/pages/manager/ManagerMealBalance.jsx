import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CircleDollarSign,
  Info,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  WalletCards,
  Wheat,
  X,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import allMembersStyles from "../../css/AllMembers.module.css";
import profileFallback from "../../assets/profile.png";
import styles from "../../css/ManagerMealBalance.module.css";

const BUSINESS_TIME_ZONE = "Asia/Dhaka";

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

const formatDepositTime = (createdAt) => {
  if (!createdAt) return "";
  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: BUSINESS_TIME_ZONE,
  }).format(date);
};

const createRequestKey = () => (
  globalThis.crypto?.randomUUID?.() ||
  `${Date.now()}-${Math.random().toString(16).slice(2)}`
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

function MemberAvatar({ member, large = false }) {
  const [failed, setFailed] = useState(false);
  const image = resolveImageUrl(member?.profileImage);

  useEffect(() => setFailed(false), [image]);

  return (
    <img
      className={`${styles.avatar} ${large ? styles.avatarLarge : ""}`}
      src={!failed && image ? image : profileFallback}
      alt={large ? `${member?.name || "Member"} profile` : ""}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function ProfileHeroAvatar({ member }) {
  const [failed, setFailed] = useState(false);
  const image = resolveImageUrl(member?.profileImage);

  useEffect(() => setFailed(false), [image]);

  return (
    <img
      className={allMembersStyles.profileAvatar}
      src={!failed && image ? image : profileFallback}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function SummaryCard({ label, value, detail, Icon, tone }) {
  return (
    <article className={`${styles.summaryCard} ${styles[tone]}`}>
      <span className={styles.summaryIcon}><Icon size={19} /></span>
      <span className={styles.summaryLabel}>{label}</span>
      <strong className={styles.summaryValue}>{value}</strong>
      {detail && <small className={styles.summaryDetail}>{detail}</small>}
    </article>
  );
}

function ManagerMealBalance({ apiBase = "/api/manager", onBack }) {
  const reduceMotion = useReducedMotion();
  const [overview, setOverview] = useState(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [memberDetail, setMemberDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [activeDepositId, setActiveDepositId] = useState("");
  const [dialog, setDialog] = useState(null);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingDepositId, setDeletingDepositId] = useState("");
  const [notice, setNotice] = useState("");
  const [direction, setDirection] = useState(1);

  const fetchOverview = useCallback(async () => {
    const result = await apiRequest(`${apiBase}/meal-balance`);
    setOverview(result);
    return result;
  }, [apiBase]);

  const fetchMemberDetail = useCallback(async (memberId) => {
    const result = await apiRequest(`${apiBase}/meal-balance/${encodeURIComponent(memberId)}`);
    setMemberDetail(result);
    return result;
  }, [apiBase]);

  useEffect(() => {
    let active = true;
    setPageLoading(true);
    setPageError("");
    fetchOverview()
      .catch((error) => {
        if (active) setPageError(error.message || "Unable to load meal balances.");
      })
      .finally(() => {
        if (active) setPageLoading(false);
      });
    return () => { active = false; };
  }, [fetchOverview]);

  useEffect(() => {
    if (!selectedMemberId) {
      setMemberDetail(null);
      setDetailError("");
      return undefined;
    }

    let active = true;
    setDetailLoading(true);
    setDetailError("");
    fetchMemberDetail(selectedMemberId)
      .catch((error) => {
        if (active) setDetailError(error.message || "Unable to load this member's deposits.");
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [fetchMemberDetail, selectedMemberId]);

  const openMember = (memberId) => {
    setDirection(1);
    setSelectedMemberId(memberId);
    setMemberDetail(null);
    setActiveDepositId("");
    setNotice("");
  };

  const backToMembers = () => {
    setDirection(-1);
    setSelectedMemberId("");
    setMemberDetail(null);
    setActiveDepositId("");
    setDialog(null);
    setNotice("");
    setDetailError("");
  };

  const openAddDialog = () => {
    setDialog({
      mode: "add",
      amount: "",
      idempotencyKey: createRequestKey(),
    });
    setDialogError("");
  };

  const openEditDialog = (deposit) => {
    setDialog({
      mode: "edit",
      depositId: deposit.id,
      amount: String(deposit.amount),
    });
    setDialogError("");
  };

  const closeDialog = () => {
    if (saving) return;
    setDialog(null);
    setDialogError("");
  };

  const refreshAfterChange = async (memberId) => {
    try {
      await Promise.all([fetchOverview(), fetchMemberDetail(memberId)]);
    } catch (error) {
      setDetailError(`The deposit was saved, but the latest balances could not be loaded: ${error.message}`);
    }
  };

  const submitDeposit = async (event) => {
    event.preventDefault();
    if (!dialog || saving || !memberDetail?.member) return;
    setDialogError("");
    const amount = Number(dialog.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setDialogError("Enter a positive deposit amount in BDT.");
      return;
    }
    if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7) {
      setDialogError("Enter an amount with no more than two decimal places.");
      return;
    }
    setSaving(true);
    try {
      const base = `${apiBase}/meal-balance/${encodeURIComponent(selectedMemberId)}/deposits`;
      await apiRequest(
        dialog.mode === "add" ? base : `${base}/${encodeURIComponent(dialog.depositId)}`,
        {
          method: dialog.mode === "add" ? "POST" : "PUT",
          body: dialog.mode === "add"
            ? { amount, idempotencyKey: dialog.idempotencyKey }
            : { amount },
        }
      );
      setDialog(null);
      setActiveDepositId("");
      setNotice(dialog.mode === "add" ? "Deposit added." : "Deposit updated.");
      await refreshAfterChange(selectedMemberId);
    } catch (error) {
      setDialogError(error.message || "Unable to save this deposit.");
    } finally {
      setSaving(false);
    }
  };

  const deleteDeposit = async (deposit) => {
    if (!window.confirm(`Delete the ${formatMoney(deposit.amount)} deposit from ${formatDate(deposit.date)}?`)) {
      return;
    }
    setDeletingDepositId(deposit.id);
    setDetailError("");
    try {
      await apiRequest(
        `${apiBase}/meal-balance/${encodeURIComponent(selectedMemberId)}/deposits/${encodeURIComponent(deposit.id)}`,
        { method: "DELETE" }
      );
      setActiveDepositId("");
      setNotice("Deposit deleted.");
      await refreshAfterChange(selectedMemberId);
    } catch (error) {
      setDetailError(error.message || "Unable to delete this deposit.");
    } finally {
      setDeletingDepositId("");
    }
  };

  const slideVariants = {
    enter: (slideDirection) => ({
      opacity: 0,
      x: reduceMotion ? 0 : (slideDirection > 0 ? 32 : -32),
    }),
    center: { opacity: 1, x: 0 },
    exit: (slideDirection) => ({
      opacity: 0,
      x: reduceMotion ? 0 : (slideDirection > 0 ? -32 : 32),
    }),
  };
  const slideTransition = { duration: reduceMotion ? 0.12 : 0.22, ease: "easeOut" };

  return (
    <section className={styles.page}>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>MANAGER TOOLS</span>
          <h1>Meal Balance</h1>
          <p>Review member deposits and manage meal funds.</p>
        </div>
        {selectedMemberId ? (
          <button type="button" className={styles.backButton} onClick={backToMembers}>
            <ArrowLeft size={16} />
            Back to members
          </button>
        ) : (
          <button type="button" className={styles.backButton} onClick={onBack}>
            <ArrowLeft size={16} />
            Manager menu
          </button>
        )}
      </header>

      {!selectedMemberId && (
        <>
          <section className={styles.summaryGrid} aria-label="Meal balance summary">
            <SummaryCard
              label="Total Deposited"
              value={overview ? formatMoney(overview.summary?.totalDeposited) : "—"}
              detail="Recorded member deposits"
              Icon={WalletCards}
              tone="collected"
            />
            <SummaryCard
              label="Meal Expenses"
              value={overview ? formatMoney(overview.summary?.mealExpenses) : "—"}
              detail={overview ? `Cash ${formatMoney(overview.summary?.cashExpenses)} · Credit ${formatMoney(overview.summary?.creditExpenses)}` : "Loading saved expenses"}
              Icon={ReceiptText}
              tone="expenses"
            />
            <SummaryCard
              label="Remaining Balance"
              value={overview ? formatMoney(overview.summary?.remainingBalance) : "—"}
              detail="Deposits minus cash expenses"
              Icon={CircleDollarSign}
              tone="remaining"
            />
          </section>

          <div className={styles.accountingNote} role="status">
            <Info size={17} />
            <p>
              Cash expenses and credit payments already made reduce available meal funds. Unpaid credit is reported
              separately and does not reduce the balance.
            </p>
          </div>
        </>
      )}

      {pageLoading ? (
        <div className={styles.stateCard} role="status">Loading member deposits...</div>
      ) : pageError ? (
        <div className={`${styles.stateCard} ${styles.errorState}`} role="alert">{pageError}</div>
      ) : (
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          {selectedMemberId ? (
            <motion.div
              key={`member-${selectedMemberId}`}
              className={styles.detailView}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
            >
              {detailLoading ? (
                <div className={styles.stateCard} role="status">Loading member deposits...</div>
              ) : detailError && !memberDetail ? (
                <div className={`${styles.stateCard} ${styles.errorState}`} role="alert">{detailError}</div>
              ) : memberDetail?.member ? (
                <>
                  <section className={allMembersStyles.profileHero}>
                    <ProfileHeroAvatar member={memberDetail.member} />
                    <div className={allMembersStyles.profileIdentity}>
                      <span className={allMembersStyles.profileEyebrow}>ACTIVE HOSTEL MEMBER</span>
                      <h1>{memberDetail.member.name || "Unnamed member"}</h1>
                      <span className={allMembersStyles.profileMemberId}>
                        <BadgeCheck size={15} aria-hidden="true" />
                        {memberDetail.member.memberId || "No Member ID"}
                      </span>
                    </div>
                  </section>

                  <section className={styles.memberSummary} aria-label="Member deposit summary">
                    <div className={styles.monthlyDeposits}>
                      <span>This Month&apos;s Deposits</span>
                      <strong>{formatMoney(memberDetail.member.monthlyDeposits)}</strong>
                      <small>{memberDetail.meta?.currentMonth || ""} · Asia/Dhaka</small>
                    </div>
                    <div className={styles.memberBalanceFacts}>
                      <div>
                        <span>Total deposited</span>
                        <strong>{formatMoney(memberDetail.member.totalDeposited)}</strong>
                      </div>
                      <div>
                        <span>Available balance</span>
                        <strong className={styles.unavailableValue}>Not tracked</strong>
                      </div>
                    </div>
                  </section>

                  <section className={styles.historySection}>
                    <div className={styles.historyHeading}>
                      <div>
                        <h2>Deposit history</h2>
                        <p>{memberDetail.deposits?.length || 0} records</p>
                      </div>
                      <button
                        type="button"
                        className={styles.addButton}
                        onClick={openAddDialog}
                      >
                        <Plus size={17} />
                        Add Balance
                      </button>
                    </div>
                    {notice && <p className={styles.notice} role="status">{notice}</p>}
                    {detailError && <p className={styles.inlineError} role="alert">{detailError}</p>}
                    {memberDetail.deposits?.length ? (
                      <div className={styles.depositList}>
                        {memberDetail.deposits.map((deposit) => {
                          const active = activeDepositId === deposit.id;
                          return (
                            <article className={styles.depositCard} key={deposit.id}>
                              <button
                                type="button"
                                className={styles.depositButton}
                                onClick={() => setActiveDepositId(active ? "" : deposit.id)}
                                aria-expanded={active}
                              >
                                <span className={styles.depositIcon}><Wheat size={18} /></span>
                                <span className={styles.depositCopy}>
                                  <strong>{formatMoney(deposit.amount)}</strong>
                                  <small>{formatDate(deposit.date)}</small>
                                </span>
                                <span className={styles.depositTime}>{formatDepositTime(deposit.createdAt)}</span>
                                <ArrowRight className={active ? styles.openArrow : ""} size={17} />
                              </button>
                              {active && (
                                <div className={styles.depositActions}>
                                  <button type="button" onClick={() => openEditDialog(deposit)}>
                                    <Pencil size={14} /> Edit deposit
                                  </button>
                                  <button
                                    type="button"
                                    className={styles.deleteButton}
                                    onClick={() => deleteDeposit(deposit)}
                                    disabled={deletingDepositId === deposit.id}
                                  >
                                    <Trash2 size={14} />
                                    {deletingDepositId === deposit.id ? "Deleting..." : "Delete deposit"}
                                  </button>
                                </div>
                              )}
                            </article>
                          );
                        })}
                      </div>
                    ) : (
                      <div className={styles.emptyHistory}>No deposits recorded for this member yet.</div>
                    )}
                  </section>
                </>
              ) : null}
            </motion.div>
          ) : (
            <motion.div
              key="member-list"
              className={styles.memberListView}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={slideTransition}
            >
              {overview?.blocks?.map(({ block, members }) => (
                <section className={styles.blockSection} key={block}>
                  <div className={styles.blockHeading}>
                    <div>
                      <span className={styles.eyebrow}>HOSTEL MEMBERS</span>
                      <h2>Block {block}</h2>
                    </div>
                    <span className={styles.memberCount}>{members.length} members</span>
                  </div>
                  {members.length ? (
                    <div className={styles.memberGrid}>
                      {members.map((member) => (
                        <button
                          type="button"
                          className={styles.memberCard}
                          key={member.id}
                          onClick={() => openMember(member.id)}
                        >
                          <MemberAvatar member={member} />
                          <span className={styles.memberDetails}>
                            <strong>{member.name}</strong>
                            <small>Room {member.room}</small>
                          </span>
                          <span className={styles.memberDeposit}>
                            <small>Total deposited</small>
                            <strong>{formatMoney(member.totalDeposited)}</strong>
                          </span>
                          <ArrowRight size={17} className={styles.memberArrow} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.emptyHistory}>No active members in this block.</div>
                  )}
                </section>
              ))}
              {!overview?.blocks?.length && (
                <div className={styles.stateCard}>No member blocks are available for this manager account.</div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <AnimatePresence>
        {dialog && (
          <motion.div
            className={styles.dialogBackdrop}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.16 }}
          >
            <motion.section
              className={styles.dialog}
              role="dialog"
              aria-modal="true"
              aria-labelledby="deposit-dialog-title"
              initial={{ opacity: 0, y: reduceMotion ? 0 : 10, scale: reduceMotion ? 1 : 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
              transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
            >
              <div className={styles.dialogHeading}>
                <div>
                  <span className={styles.eyebrow}>{dialog.mode === "add" ? "NEW DEPOSIT" : "UPDATE RECORD"}</span>
                  <h2 id="deposit-dialog-title">{dialog.mode === "add" ? "Add Balance" : "Edit deposit"}</h2>
                </div>
                <button type="button" className={styles.closeButton} onClick={closeDialog} aria-label="Close dialog">
                  <X size={18} />
                </button>
              </div>
              <p className={styles.dialogMemberName}>{memberDetail?.member?.name}</p>
              <form onSubmit={submitDeposit}>
                <label htmlFor="deposit-amount">Amount (BDT)</label>
                <div className={styles.amountInput}>
                  <span>৳</span>
                  <input
                    id="deposit-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={dialog.amount}
                    placeholder="Enter amount"
                    onChange={(event) => setDialog({ ...dialog, amount: event.target.value })}
                    required
                    autoFocus
                  />
                </div>
                <small className={styles.amountHelp}>
                  Enter a positive amount. Up to two decimal places are accepted.
                </small>
                {dialogError && <p className={styles.inlineError} role="alert">{dialogError}</p>}
                <div className={styles.dialogActions}>
                  <button type="button" className={styles.cancelButton} onClick={closeDialog} disabled={saving}>
                    Cancel
                  </button>
                  <button type="submit" className={styles.saveButton} disabled={saving}>
                    {saving ? "Saving..." : dialog.mode === "add" ? "Save deposit" : "Save changes"}
                  </button>
                </div>
              </form>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export default ManagerMealBalance;
