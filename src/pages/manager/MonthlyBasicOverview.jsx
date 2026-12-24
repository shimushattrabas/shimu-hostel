import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, CheckCircle2, LockKeyhole, Megaphone, ShieldAlert } from "lucide-react";

import { apiRequest } from "../../api/client";
import profileFallback from "../../assets/profile.png";
import styles from "../../css/MonthlyBasicOverview.module.css";

const formatMoney = (value) => `৳${Number(value || 0).toLocaleString("en-BD", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;

const formatCount = (value) => Number(value || 0).toLocaleString("en-BD");
const formatRice = (value) => Number(value || 0).toLocaleString("en-BD", {
  maximumFractionDigits: 4,
});

const resolveImage = (value) => {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  const apiBase = (
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? "http://localhost:5000" : "")
  ).replace(/\/+$/, "");
  return apiBase ? `${apiBase}${value.startsWith("/") ? "" : "/"}${value}` : value;
};

function Avatar({ member }) {
  const [failed, setFailed] = useState(false);
  const image = resolveImage(member.profileImageSnapshot);
  useEffect(() => setFailed(false), [image]);
  return (
    <img
      className={styles.avatar}
      src={!failed && image ? image : profileFallback}
      alt=""
      onError={() => setFailed(true)}
    />
  );
}

function MonthlyBasicOverview({ apiBase = "/api/manager", onBack }) {
  const reduceMotion = useReducedMotion();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [blockFilter, setBlockFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await apiRequest(`${apiBase}/monthly-basic-overview`));
    } catch (loadError) {
      setError(loadError?.data?.message || loadError.message || "Unable to load monthly overview.");
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => { load(); }, [load]);

  const visibleMembers = useMemo(() => (
    (data?.members || []).filter((member) => blockFilter === "all" || member.block === blockFilter)
  ), [data, blockFilter]);

  const publish = async () => {
    setPublishing(true);
    setError("");
    setNotice("");
    try {
      await apiRequest(`${apiBase}/monthly-basic-overview`, { method: "POST" });
      setNotice("Monthly Basic Overview published successfully.");
      await load();
    } catch (publishError) {
      setError(publishError?.data?.message || publishError.message || "Unable to publish overview.");
    } finally {
      setPublishing(false);
    }
  };

  if (loading) return <section className={styles.page}><div className={styles.state}>Loading monthly overview…</div></section>;
  if (error && !data) {
    return (
      <section className={styles.page}>
        <div className={styles.stateError}>
          <strong>Could not load monthly overview</strong>
          <span>{error}</span>
          <button type="button" onClick={load}>Retry</button>
        </div>
      </section>
    );
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>MONTHLY FINANCE</span>
          <h1>Monthly Basic Payment Preview</h1>
          <p>Review the complete hostel payment overview before publication.</p>
        </div>
        <button type="button" className={styles.backButton} onClick={onBack}>
          <ArrowLeft size={16} /> Manager menu
        </button>
      </header>

      <section className={`${styles.formulaCard} ${data?.canPublish ? styles.ready : styles.waiting}`}>
        <div className={styles.formulaIcon}>
          {data?.canPublish ? <CheckCircle2 size={22} /> : <LockKeyhole size={22} />}
        </div>
        <div>
          <strong>{data?.canPublish ? "Ready for monthly publication" : "Publication is currently locked"}</strong>
          <p>
            Meal rate = Monthly meal expense / Total counted meals.
            {" "}Basic payment = House rent + next-month additions + minimum-meal payment + meal outstanding balance.
          </p>
          {!data?.canPublish && (
            <small>Confirmed month-end dinner check-in is missing for: {data?.missingPublishBlocks?.join(", ") || "A and B"}.</small>
          )}
        </div>
      </section>

      <section className={styles.summaryGrid}>
        <article><span>Month meal expense</span><strong>{formatMoney(data?.mealExpenseTotal)}</strong></article>
        <article><span>Total counted meals</span><strong>{formatCount(data?.totalMealCount)}</strong></article>
        <article><span>Calculated meal rate</span><strong>{formatMoney(data?.mealRate)}</strong></article>
        <article><span>Published status</span><strong>{data?.published ? "Published" : "Draft preview"}</strong></article>
      </section>

      <section className={styles.tablePanel}>
        <div className={styles.tableHeading}>
          <div>
            <h2>Member payment overview</h2>
            <p>A and B blocks are shown together for manager review.</p>
          </div>
          <label className={styles.filter}>
            <span>Block</span>
            <select value={blockFilter} onChange={(event) => setBlockFilter(event.target.value)}>
              <option value="all">Both blocks</option>
              <option value="A">Block A</option>
              <option value="B">Block B</option>
            </select>
          </label>
        </div>

        {["A", "B"].filter((block) => blockFilter === "all" || blockFilter === block).map((block) => {
          const rows = visibleMembers.filter((member) => member.block === block);
          if (!rows.length) return null;
          return (
            <motion.section
              className={styles.blockTable}
              key={block}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22 }}
            >
              <div className={styles.blockHeading}>
                <strong>Block {block}</strong>
                <span>{rows.length} members</span>
              </div>
              <div className={styles.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>House rent</th>
                      <th>WiFi</th>
                      <th>Electricity</th>
                      <th>Gas</th>
                      <th>Khala</th>
                      <th>Other</th>
                      <th>Min. meals</th>
                      <th>Actual meals</th>
                      <th>Counted meals</th>
                      <th>Feast meal</th>
                      <th>Meal rate</th>
                      <th>Meal cost</th>
                      <th>Rice consumed</th>
                      <th>Rice deposited</th>
                      <th>Rice remaining</th>
                      <th>Meal deposit</th>
                      <th>Meal remaining</th>
                      <th>Basic payment</th>
                    </tr>
                  </thead>
                  <tbody>
                    <AnimatePresence initial={false}>
                      {rows.map((member, index) => (
                        <motion.tr
                          key={String(member.member)}
                          initial={reduceMotion ? false : { opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.16, delay: reduceMotion ? 0 : Math.min(index * 0.02, 0.16) }}
                        >
                          <td>
                            <div className={styles.memberIdentity}>
                              <Avatar member={member} />
                              <span><strong>{member.nameSnapshot}</strong><small>{member.memberIdSnapshot} · Room {member.roomSnapshot}</small></span>
                            </div>
                          </td>
                          <td>{formatMoney(member.houseRent)}</td>
                          <td>{formatMoney(member.wifiAmount)}</td>
                          <td>{formatMoney(member.electricityAmount)}</td>
                          <td>{formatMoney(member.gasAmount)}</td>
                          <td>{formatMoney(member.khalaAmount)}</td>
                          <td>{formatMoney(member.otherAmount)}</td>
                          <td>{formatCount(member.minimumMealCount)}</td>
                          <td>{formatCount(member.mealCount)}</td>
                          <td>{formatCount(member.countedMealCount)}</td>
                          <td>{formatMoney(member.feastMealAmount)}</td>
                          <td>{formatMoney(member.mealRate)}</td>
                          <td>{formatMoney(member.mealCost)}</td>
                          <td>{formatRice(member.riceConsumed)}</td>
                          <td>{formatRice(member.riceDeposited)}</td>
                          <td className={member.riceBalance < 0 ? styles.negative : styles.positive}>{formatRice(member.riceBalance)}</td>
                          <td>{formatMoney(member.mealDeposit)}</td>
                          <td className={member.mealBalance < 0 ? styles.negative : styles.positive}>{formatMoney(member.mealBalance)}</td>
                          <td className={styles.basicPayment}>{formatMoney(member.basicPayment)}</td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>
              </div>
            </motion.section>
          );
        })}
      </section>

      {(error || notice) && (
        <div className={error ? styles.validationError : styles.successNotice} role={error ? "alert" : "status"}>
          {error || notice}
        </div>
      )}

      <footer className={styles.publishBar}>
        <div>
          <ShieldAlert size={18} />
          <span>{data?.published ? "This overview is already published." : "Publishing makes the overview visible in Information."}</span>
        </div>
        <button type="button" disabled={!data?.canPublish || publishing || data?.published} onClick={publish}>
          <Megaphone size={17} />
          {publishing ? "Publishing…" : data?.published ? "Published" : "Publish Overview"}
        </button>
      </footer>
    </section>
  );
}

export default MonthlyBasicOverview;
