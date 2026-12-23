import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CookingPot,
  Info,
  Pencil,
  Plus,
  UsersRound,
  Wheat,
  X,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import profileFallback from "../../assets/profile.png";
import allMembersStyles from "../../css/AllMembers.module.css";
import balanceStyles from "../../css/ManagerMealBalance.module.css";
import menuStyles from "../../css/ManagerMealManagement.module.css";
import riceStyles from "../../css/ManagerRiceManagement.module.css";
import { getRiceManagementText } from "../../i18n/riceManagement.js";
import { getDateKeyInTimeZone } from "../meals/mealDate";

const text = getRiceManagementText();

const formatPots = (value) => `${Number(value || 0).toLocaleString(text.numberLocale, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 4,
})} ${text.pots}`;

const formatDate = (dateKey) => {
  if (!dateKey) return text.dateUnavailable;
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).toLocaleDateString(text.dateLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
};

const countLabel = (count, singular, plural) => (
  (count === 1 ? singular : plural).replace("{count}", String(count))
);

const getApiErrorText = (error, fallback) => {
  if (error?.status === 403) return text.forbidden;
  if (error?.status === 404 && fallback === text.loadMemberError) return text.missingMember;
  if (error?.status === 409) return text.duplicateRequest;
  return fallback;
};

const withBlockQuery = (url, block) => (
  block ? `${url}?block=${encodeURIComponent(block)}` : url
);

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
      className={`${balanceStyles.avatar} ${large ? balanceStyles.avatarLarge : ""}`}
      src={!failed && image ? image : profileFallback}
      alt={large ? text.memberProfileAlt.replace("{name}", member?.name || text.memberProfile) : ""}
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

function RiceSummary({ summary }) {
  const remaining = Number(summary?.remainingBalance || 0);
  return (
    <section className={balanceStyles.summaryGrid} aria-label={text.summaryLabel}>
      <article className={`${balanceStyles.summaryCard} ${balanceStyles.collected}`}>
        <span className={balanceStyles.summaryIcon}><UsersRound size={19} /></span>
        <span className={balanceStyles.summaryLabel}>{text.totalCollected}</span>
        <strong className={balanceStyles.summaryValue}>
          {summary ? formatPots(summary.totalCollected) : "—"}
        </strong>
      </article>
      <article className={`${balanceStyles.summaryCard} ${balanceStyles.expenses}`}>
        <span className={balanceStyles.summaryIcon}><CookingPot size={19} /></span>
        <span className={balanceStyles.summaryLabel}>{text.totalDistributed}</span>
        <strong className={balanceStyles.summaryValue}>
          {summary ? formatPots(summary.totalDistributed) : "—"}
        </strong>
      </article>
      <article className={`${balanceStyles.summaryCard} ${balanceStyles.remaining} ${remaining < 0 ? riceStyles.negativeBalance : ""}`}>
        <span className={balanceStyles.summaryIcon}><Wheat size={19} /></span>
        <span className={balanceStyles.summaryLabel}>{text.remainingBalance}</span>
        <strong className={balanceStyles.summaryValue}>
          {summary ? formatPots(summary.remainingBalance) : "—"}
        </strong>
      </article>
    </section>
  );
}

function BlockSelector({ availableBlocks = [], block, onChange }) {
  if (availableBlocks.length < 2) return null;
  return (
    <label className={riceStyles.blockPicker}>
      <span>{text.blockSelector}</span>
      <select value={block} onChange={(event) => onChange(event.target.value)}>
        {availableBlocks.map((availableBlock) => (
          <option value={availableBlock} key={availableBlock}>
            {availableBlock === "A" ? text.blockA : text.blockB}
          </option>
        ))}
      </select>
    </label>
  );
}

function PageHeader({ title, description, onBack, backLabel = text.riceManagement }) {
  return (
    <header className={balanceStyles.pageHeader}>
      <div>
        <span className={balanceStyles.eyebrow}>{text.riceManagementEyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <button type="button" className={balanceStyles.backButton} onClick={onBack}>
        <ArrowLeft size={16} />
        {backLabel}
      </button>
    </header>
  );
}

function ContributionDialog({ memberName, record, onClose, onSave, saving, error }) {
  const [date, setDate] = useState(() => record?.date || getDateKeyInTimeZone());
  const [quantity, setQuantity] = useState(() => record ? String(record.quantity) : "");
  const [idempotencyKey] = useState(createRequestKey);

  const submit = (event) => {
    event.preventDefault();
    onSave({ date, quantity, idempotencyKey });
  };

  return (
    <RiceDialog
      title={record ? "Edit Rice Contribution" : text.addContributionTitle}
      subtitle={memberName}
      onClose={onClose}
      onSubmit={submit}
      saving={saving}
      error={error}
      date={date}
      setDate={setDate}
      quantity={quantity}
      setQuantity={setQuantity}
      submitLabel={record ? "Update Rice" : text.saveContribution}
    />
  );
}

function DistributionDialog({ onClose, onSave, saving, error }) {
  const [date, setDate] = useState(() => getDateKeyInTimeZone());
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [idempotencyKey] = useState(createRequestKey);

  const submit = (event) => {
    event.preventDefault();
    onSave({ date, quantity, note, idempotencyKey });
  };

  return (
    <RiceDialog
      title={text.distributionTitleDialog}
      subtitle={text.riceGivenToCook}
      onClose={onClose}
      onSubmit={submit}
      saving={saving}
      error={error}
      date={date}
      setDate={setDate}
      quantity={quantity}
      setQuantity={setQuantity}
      note={note}
      setNote={setNote}
      submitLabel={text.saveDistribution}
    />
  );
}

function RiceDialog({
  title,
  subtitle,
  onClose,
  onSubmit,
  saving,
  error,
  date,
  setDate,
  quantity,
  setQuantity,
  note,
  setNote,
  submitLabel,
}) {
  const reduceMotion = useReducedMotion();
  const allowNegative = typeof setNote !== "function";
  return (
    <AnimatePresence>
      <motion.div
        className={balanceStyles.dialogBackdrop}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: reduceMotion ? 0.1 : 0.16 }}
      >
        <motion.section
          className={balanceStyles.dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rice-dialog-title"
          initial={{ opacity: 0, y: reduceMotion ? 0 : 10, scale: reduceMotion ? 1 : 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
          transition={{ duration: reduceMotion ? 0.1 : 0.18 }}
        >
          <div className={balanceStyles.dialogHeading}>
            <div>
              <span className={balanceStyles.eyebrow}>{text.riceInventory}</span>
              <h2 id="rice-dialog-title">{title}</h2>
            </div>
            <button
              type="button"
              className={balanceStyles.closeButton}
              onClick={onClose}
              aria-label={text.closeDialog}
            >
              <X size={18} />
            </button>
          </div>
          <p className={balanceStyles.dialogMemberName}>{subtitle}</p>
          <form onSubmit={onSubmit}>
            <label htmlFor="rice-date">{text.date}</label>
            <div className={balanceStyles.amountInput}>
              <input
                className={riceStyles.riceInput}
                id="rice-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                required
              />
            </div>
            <label htmlFor="rice-quantity">{text.riceQuantity}</label>
            <div className={balanceStyles.amountInput}>
              <span aria-hidden="true"><Wheat size={17} /></span>
              <input
                className={riceStyles.riceInput}
                id="rice-quantity"
                type="number"
                min={allowNegative ? "-100000" : "0.0001"}
                step="0.0001"
                inputMode="decimal"
                value={quantity}
                placeholder={text.enterPots}
                onChange={(event) => setQuantity(event.target.value)}
                required
              />
            </div>
            <small className={balanceStyles.amountHelp}>
              {allowNegative
                ? text.adjustmentHelp
                : text.quantityHelp}
            </small>
            {setNote && (
              <>
                <label htmlFor="rice-note">{text.optionalNote}</label>
                <textarea
                  id="rice-note"
                  className={riceStyles.riceInput}
                  maxLength={160}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={text.optionalNotePlaceholder}
                />
              </>
            )}
            {error && <p className={balanceStyles.inlineError} role="alert">{error}</p>}
            <div className={balanceStyles.dialogActions}>
              <button type="button" className={balanceStyles.cancelButton} onClick={onClose} disabled={saving}>
                {text.cancel}
              </button>
              <button type="submit" className={balanceStyles.saveButton} disabled={saving}>
                {saving ? text.saving : submitLabel}
              </button>
            </div>
          </form>
        </motion.section>
      </motion.div>
    </AnimatePresence>
  );
}

function RiceCollection({ apiBase, block, onBlockChange, onBack }) {
  const [overview, setOverview] = useState(null);
  const [availableBlocks, setAvailableBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [memberDetail, setMemberDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [editingContribution, setEditingContribution] = useState(null);
  const overviewRequestId = useRef(0);
  const memberRequestId = useRef(0);

  const loadOverview = useCallback(async () => {
    const requestId = ++overviewRequestId.current;
    const data = await apiRequest(withBlockQuery(`${apiBase}/rice-management`, block));
    if (requestId === overviewRequestId.current) {
      setOverview(data);
      setAvailableBlocks(data.meta?.availableBlocks || []);
    }
    return data;
  }, [apiBase, block]);

  const loadMember = useCallback(async (memberId) => {
    const requestId = ++memberRequestId.current;
    const data = await apiRequest(withBlockQuery(
      `${apiBase}/rice-management/members/${encodeURIComponent(memberId)}`,
      block
    ));
    if (requestId === memberRequestId.current) setMemberDetail(data);
    return data;
  }, [apiBase, block]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setOverview(null);
    setError("");
    loadOverview()
      .catch((loadError) => {
        if (active) setError(getApiErrorText(loadError, text.loadCollectionError));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      overviewRequestId.current += 1;
    };
  }, [loadOverview]);

  useEffect(() => {
    if (!selectedMemberId) {
      setMemberDetail(null);
      setDetailError("");
      return undefined;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError("");
    loadMember(selectedMemberId)
      .catch((loadError) => {
        if (active) setDetailError(getApiErrorText(loadError, text.loadMemberError));
      })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => {
      active = false;
      memberRequestId.current += 1;
    };
  }, [loadMember, selectedMemberId]);

  useEffect(() => {
    setSelectedMemberId("");
    setMemberDetail(null);
    setDialogOpen(false);
    setDialogError("");
    setNotice("");
  }, [block]);

  const saveContribution = async (contribution) => {
    if (saving) return;
    const quantity = Number(contribution.quantity);
    if (!Number.isFinite(quantity) || quantity === 0 || Math.abs(quantity * 10000 - Math.round(quantity * 10000)) > 1e-6) {
      setDialogError(text.invalidQuantity);
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      const base = `${apiBase}/rice-management/members/${encodeURIComponent(selectedMemberId)}/contributions`;
      await apiRequest(
        editingContribution
          ? `${base}/${encodeURIComponent(editingContribution.id)}`
          : base,
        {
          method: editingContribution ? "PUT" : "POST",
          body: {
            ...contribution,
            block: selectedMember?.block || overview?.meta?.block || block,
            quantity,
          },
        }
      );
    } catch (saveError) {
      setDialogError(getApiErrorText(saveError, text.saveContributionError));
      setSaving(false);
      return;
    }
    setDialogOpen(false);
    setEditingContribution(null);
    setNotice(editingContribution ? "Rice contribution updated." : text.contributionSaved);
    try {
      await Promise.all([loadOverview(), loadMember(selectedMemberId)]);
    } catch {
      setDetailError(text.refreshContributionError);
    } finally {
      setSaving(false);
    }
  };

  const selectedMember = memberDetail?.member;
  return (
    <section className={balanceStyles.page}>
      <PageHeader
        title={text.collectionTitle}
        description={text.collectionDescription}
        onBack={selectedMemberId ? () => {
          setSelectedMemberId("");
          setNotice("");
        } : onBack}
        backLabel={selectedMemberId ? text.backToMembers : text.riceManagement}
      />
      <BlockSelector
        availableBlocks={overview?.meta?.availableBlocks || availableBlocks}
        block={block || overview?.meta?.block || ""}
        onChange={onBlockChange}
      />
      {!selectedMemberId && <RiceSummary summary={overview?.summary} />}
      {overview?.meta?.unassignedLegacyCount > 0 && (
        <div className={balanceStyles.accountingNote} role="status">
          <Info size={17} />
          <p>{text.legacyRecordsNotice}</p>
        </div>
      )}
      {notice && <p className={balanceStyles.notice} role="status">{notice}</p>}
      {loading ? (
        <div className={balanceStyles.stateCard} role="status">{text.loadingMembers}</div>
      ) : error ? (
        <div className={`${balanceStyles.stateCard} ${balanceStyles.errorState}`} role="alert">{error}</div>
      ) : selectedMemberId ? (
        detailLoading ? (
          <div className={balanceStyles.stateCard} role="status">{text.loadingHistory}</div>
        ) : detailError && !selectedMember ? (
          <div className={`${balanceStyles.stateCard} ${balanceStyles.errorState}`} role="alert">{detailError}</div>
        ) : selectedMember ? (
          <div className={balanceStyles.detailView}>
            <section className={allMembersStyles.profileHero}>
              <ProfileHeroAvatar member={selectedMember} />
              <div className={allMembersStyles.profileIdentity}>
                <span className={allMembersStyles.profileEyebrow}>ACTIVE HOSTEL MEMBER</span>
                <h1>{selectedMember.name || "Unnamed member"}</h1>
                <span className={allMembersStyles.profileMemberId}>
                  <BadgeCheck size={15} aria-hidden="true" />
                  {selectedMember.memberId || "No Member ID"}
                </span>
              </div>
            </section>
            <section className={balanceStyles.memberSummary} aria-label={text.memberRiceSummary}>
              <div className={balanceStyles.monthlyDeposits}>
                <span>{text.totalRiceContributed}</span>
                <strong>{formatPots(selectedMember.totalContributed)}</strong>
                <small>{text.recordedRiceCollection}</small>
              </div>
              <div className={balanceStyles.memberBalanceFacts}>
                <div>
                  <span>{text.memberId}</span>
                  <strong>{selectedMember.memberId || text.notAvailable}</strong>
                </div>
                <div>
                  <span>{text.contributionRecords}</span>
                  <strong>{memberDetail.contributions?.length || 0}</strong>
                </div>
              </div>
            </section>
            <section className={balanceStyles.historySection}>
              <div className={balanceStyles.historyHeading}>
                <div>
                  <h2>{text.riceCollectionHistory}</h2>
                  <p>{countLabel(
                    memberDetail.contributions?.length || 0,
                    text.recordCountOne,
                    text.recordCountMany
                  )} · {text.newestFirst}</p>
                </div>
                <button type="button" className={balanceStyles.addButton} onClick={() => {
                  setDialogError("");
                  setEditingContribution(null);
                  setDialogOpen(true);
                }}>
                  <Plus size={17} />
                  {text.addRice}
                </button>
              </div>
              {detailError && <p className={balanceStyles.inlineError} role="alert">{detailError}</p>}
              {memberDetail.contributions?.length ? (
                <div className={balanceStyles.depositList}>
                  {memberDetail.contributions.map((record) => (
                    <article className={`${balanceStyles.depositCard} ${riceStyles.contributionCard}`} key={record.id}>
                      <div className={`${balanceStyles.depositButton} ${riceStyles.editableRow}`}>
                        <span className={balanceStyles.depositIcon}><Wheat size={18} /></span>
                        <span className={balanceStyles.depositCopy}>
                          <strong className={Number(record.quantity) < 0 ? riceStyles.negativeRecord : ""}>
                            {formatPots(record.quantity)}
                          </strong>
                          <small>{formatDate(record.date)}</small>
                        </span>
                        <span className={balanceStyles.depositTime} />
                        <button
                          type="button"
                          className={riceStyles.editRecordButton}
                          aria-label={`Edit rice record for ${selectedMember.name}`}
                          title="Edit rice record"
                          onClick={() => {
                            setDialogError("");
                            setEditingContribution(record);
                            setDialogOpen(true);
                          }}
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className={balanceStyles.emptyHistory}>{text.contributionEmpty}</div>
              )}
            </section>
          </div>
        ) : null
      ) : (
        <>
          {overview?.blocks?.map(({ block, members }) => (
            <section className={balanceStyles.blockSection} key={block}>
              <div className={balanceStyles.blockHeading}>
                <div>
                  <span className={balanceStyles.eyebrow}>{text.membersHeading}</span>
                  <h2>{text.block} {block}</h2>
                </div>
                <span className={balanceStyles.memberCount}>
                  {countLabel(members.length, text.memberCountOne, text.memberCountMany)}
                </span>
              </div>
              {members.length ? (
                <div className={balanceStyles.memberGrid}>
                  {members.map((member) => (
                    <button
                      type="button"
                      className={balanceStyles.memberCard}
                      key={member.id}
                      onClick={() => {
                        setSelectedMemberId(member.id);
                        setMemberDetail(null);
                        setNotice("");
                      }}
                    >
                      <MemberAvatar member={member} />
                      <span className={balanceStyles.memberDetails}>
                        <strong>{member.name}</strong>
                        <small>
                          {member.memberId ? `${text.memberId} ${member.memberId} · ` : ""}
                          {text.room} {member.room}
                        </small>
                      </span>
                      <span className={balanceStyles.memberDeposit}>
                        <small>{text.riceContributed}</small>
                        <strong>{formatPots(member.totalContributed)}</strong>
                      </span>
                      <ArrowRight size={17} className={balanceStyles.memberArrow} />
                    </button>
                  ))}
                </div>
              ) : (
                <div className={balanceStyles.emptyHistory}>{text.activeMemberEmpty}</div>
              )}
            </section>
          ))}
        </>
      )}
      {dialogOpen && selectedMember && (
        <ContributionDialog
          memberName={selectedMember.name}
          record={editingContribution}
          onClose={() => {
            if (!saving) {
              setDialogOpen(false);
              setEditingContribution(null);
            }
          }}
          onSave={saveContribution}
          saving={saving}
          error={dialogError}
        />
      )}
    </section>
  );
}

function RiceDistribution({ apiBase, block, onBlockChange, onBack }) {
  const [data, setData] = useState(null);
  const [availableBlocks, setAvailableBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    const result = await apiRequest(withBlockQuery(`${apiBase}/rice-management/distributions`, block));
    if (currentRequestId === requestId.current) {
      setData(result);
      setAvailableBlocks(result.availableBlocks || []);
    }
    return result;
  }, [apiBase, block]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setData(null);
    setError("");
    load()
      .catch((loadError) => {
        if (active) setError(getApiErrorText(loadError, text.loadDistributionError));
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      requestId.current += 1;
    };
  }, [load]);

  const saveDistribution = async (distribution) => {
    if (saving) return;
    const quantity = Number(distribution.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || Math.abs(quantity * 10000 - Math.round(quantity * 10000)) > 1e-6) {
      setDialogError(text.invalidQuantity);
      return;
    }
    setSaving(true);
    setDialogError("");
    try {
      await apiRequest(`${apiBase}/rice-management/distributions`, {
        method: "POST",
        body: { ...distribution, block: data?.block || block, quantity },
      });
    } catch (saveError) {
      setDialogError(getApiErrorText(saveError, text.saveDistributionError));
      setSaving(false);
      return;
    }
    setDialogOpen(false);
    setNotice(text.distributionSaved);
    try {
      await load();
    } catch {
      setRefreshError(text.refreshDistributionError);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={balanceStyles.page}>
      <PageHeader
        title={text.distributionTitle}
        description={text.distributionDescription}
        onBack={onBack}
      />
      <BlockSelector
        availableBlocks={data?.availableBlocks || availableBlocks}
        block={block || data?.block || ""}
        onChange={onBlockChange}
      />
      <RiceSummary summary={data?.summary} />
      {data?.unassignedLegacyCount > 0 && (
        <div className={balanceStyles.accountingNote} role="status">
          <Info size={17} />
          <p>{text.legacyRecordsNotice}</p>
        </div>
      )}
      {notice && <p className={balanceStyles.notice} role="status">{notice}</p>}
      {refreshError && <p className={balanceStyles.inlineError} role="alert">{refreshError}</p>}
      <section className={balanceStyles.historySection}>
        <div className={balanceStyles.historyHeading}>
          <div>
            <h2>{text.distributionHistory}</h2>
            <p>{countLabel(
              data?.distributions?.length || 0,
              text.recordCountOne,
              text.recordCountMany
            )} · {text.newestFirst}</p>
          </div>
          <button type="button" className={balanceStyles.addButton} disabled={loading || !data} onClick={() => {
            setDialogError("");
            setDialogOpen(true);
          }}>
            <Plus size={17} />
            {text.addDistribution}
          </button>
        </div>
        {loading ? (
          <div className={balanceStyles.stateCard} role="status">{text.loadingDistribution}</div>
        ) : error ? (
          <div className={`${balanceStyles.stateCard} ${balanceStyles.errorState}`} role="alert">{error}</div>
        ) : data?.distributions?.length ? (
          <div className={balanceStyles.depositList}>
            {data.distributions.map((record) => (
              <article className={balanceStyles.depositCard} key={record.id}>
                <div className={balanceStyles.depositButton}>
                  <span className={balanceStyles.depositIcon}><CookingPot size={18} /></span>
                  <span className={balanceStyles.depositCopy}>
                    <strong>{formatPots(record.quantity)}</strong>
                    <small>{formatDate(record.date)}{record.note ? ` · ${record.note}` : ""}</small>
                  </span>
                  <span className={`${balanceStyles.depositTime} ${riceStyles.recordMeta}`}>
                    {text.cumulativeDistribution.replace(
                      "{quantity}",
                      formatPots(record.totalDistributedToDate)
                    )}
                  </span>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className={balanceStyles.emptyHistory}>{text.distributionEmpty}</div>
        )}
      </section>
      {dialogOpen && (
        <DistributionDialog
          onClose={() => { if (!saving) setDialogOpen(false); }}
          onSave={saveDistribution}
          saving={saving}
          error={dialogError}
        />
      )}
    </section>
  );
}

function RiceManagementMenu({ onBack, onNavigate }) {
  return (
    <motion.section
      className={menuStyles.page}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.22 }}
    >
      <header className={menuStyles.pageHeader}>
        <div className={menuStyles.pageTitleRow}>
          <span className={menuStyles.pageIcon}><Wheat size={21} /></span>
          <div>
            <span className={menuStyles.eyebrow}>{text.managerTools}</span>
            <h1>{text.pageTitle}</h1>
            <p>{text.pageDescription}</p>
          </div>
        </div>
        <button type="button" className={balanceStyles.backButton} onClick={onBack}>
          <ArrowLeft size={16} />
          {text.managerMenu}
        </button>
      </header>
      <div className={menuStyles.optionList}>
        <button
          className={`${menuStyles.optionCard} ${menuStyles.managerDashboardCard}`}
          type="button"
          onClick={() => onNavigate("rice-collection")}
        >
          <span className={menuStyles.optionIcon}><UsersRound size={21} /></span>
          <span className={menuStyles.optionCopy}>
            <strong>{text.collectionMenuTitle}</strong>
            <small>{text.collectionMenuDescription}</small>
          </span>
          <ArrowRight size={19} className={menuStyles.optionArrow} />
        </button>
        <button
          className={`${menuStyles.optionCard} ${menuStyles.managerDashboardCard}`}
          type="button"
          onClick={() => onNavigate("rice-distribution")}
        >
          <span className={menuStyles.optionIcon}><CookingPot size={21} /></span>
          <span className={menuStyles.optionCopy}>
            <strong>{text.distributionMenuTitle}</strong>
            <small>{text.distributionMenuDescription}</small>
          </span>
          <ArrowRight size={19} className={menuStyles.optionArrow} />
        </button>
      </div>
      <div className={balanceStyles.accountingNote} role="status">
        <Info size={17} />
        <p>{text.negativeBalanceNote}</p>
      </div>
    </motion.section>
  );
}

function ManagerRiceManagement({
  view = "rice-management",
  apiBase = "/api/manager",
  onBack,
  onNavigate,
  sectionBasePath,
  block,
}) {
  const navigateToRiceView = (nextView) => onNavigate(withBlockQuery(
    `${sectionBasePath}/${nextView}`,
    block
  ));
  const changeBlock = (nextBlock) => onNavigate(
    `${sectionBasePath}/${view}?block=${encodeURIComponent(nextBlock)}`
  );

  if (view === "rice-collection") {
    return (
      <RiceCollection
        apiBase={apiBase}
        block={block}
        onBlockChange={changeBlock}
        onBack={() => navigateToRiceView("rice-management")}
      />
    );
  }
  if (view === "rice-distribution") {
    return (
      <RiceDistribution
        apiBase={apiBase}
        block={block}
        onBlockChange={changeBlock}
        onBack={() => navigateToRiceView("rice-management")}
      />
    );
  }
  return <RiceManagementMenu onBack={onBack} onNavigate={navigateToRiceView} />;
}

export default ManagerRiceManagement;
