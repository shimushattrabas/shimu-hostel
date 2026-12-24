import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";

import { apiRequest } from "../../api/client";
import styles from "../../css/MonthlyBasicOverview.module.css";

const formatMoney = (value) => `৳${Number(value || 0).toLocaleString("en-BD", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})}`;
const formatRice = (value) => Number(value || 0).toLocaleString("en-BD", { maximumFractionDigits: 4 });

export default function PublishedMonthlyBasicOverview({ onBack }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest("/api/member/monthly-basic-overview")
      .then((result) => { if (active) setData(result); })
      .catch((loadError) => {
        if (active) setError(loadError?.data?.message || loadError.message || "Unable to load monthly overview.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <section className={styles.page}><div className={styles.state}>Loading your monthly overview…</div></section>;
  if (error) {
    return (
      <section className={styles.page}>
        <div className={styles.stateError}>
          <strong>Monthly overview unavailable</strong>
          <span>{error}</span>
        </div>
        <button type="button" className={styles.backButton} onClick={onBack}><ArrowLeft size={16} /> Back</button>
      </section>
    );
  }

  const member = data.member;
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>MONTHLY BASIC PAYMENT</span>
          <h1>{member.nameSnapshot}</h1>
          <p>{member.memberIdSnapshot} · Block {member.block} · Room {member.roomSnapshot}</p>
        </div>
        <button type="button" className={styles.backButton} onClick={onBack}><ArrowLeft size={16} /> Information</button>
      </header>
      <section className={styles.summaryGrid}>
        <article><span>House rent</span><strong>{formatMoney(member.houseRent)}</strong></article>
        <article><span>WiFi</span><strong>{formatMoney(member.wifiAmount)}</strong></article>
        <article><span>Electricity</span><strong>{formatMoney(member.electricityAmount)}</strong></article>
        <article><span>Gas</span><strong>{formatMoney(member.gasAmount)}</strong></article>
        <article><span>Khala</span><strong>{formatMoney(member.khalaAmount)}</strong></article>
        <article><span>Other</span><strong>{formatMoney(member.otherAmount)}</strong></article>
        <article><span>Minimum meals</span><strong>{member.minimumMealCount}</strong></article>
        <article><span>Actual meals</span><strong>{member.mealCount}</strong></article>
        <article><span>Counted meals</span><strong>{member.countedMealCount}</strong></article>
        <article><span>Feast meal</span><strong>{formatMoney(member.feastMealAmount)}</strong></article>
        <article><span>Meal cost</span><strong>{formatMoney(member.mealCost)}</strong></article>
        <article><span>Rice consumed</span><strong>{formatRice(member.riceConsumed)}</strong></article>
        <article><span>Rice deposited</span><strong>{formatRice(member.riceDeposited)}</strong></article>
        <article><span>Rice remaining</span><strong>{formatRice(member.riceBalance)}</strong></article>
        <article><span>Meal deposit</span><strong>{formatMoney(member.mealDeposit)}</strong></article>
        <article><span>Meal remaining</span><strong>{formatMoney(member.mealBalance)}</strong></article>
        <article><span>Meal rate</span><strong>{formatMoney(member.mealRate)}</strong></article>
        <article><span>Basic payment</span><strong>{formatMoney(member.basicPayment)}</strong></article>
      </section>
    </section>
  );
}
