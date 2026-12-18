import { motion } from "framer-motion";
import { TrendingUp } from "lucide-react";
import styles from "./ConsumptionChart.module.css";

function formatDepositTick(value) {
  if (value === null || value === undefined) return "—";
  return `৳${Number(value).toLocaleString("en-BD")}`;
}

function getStatusLabel(status) {
  if (status === "verified") return "Verified";
  if (status === "partial") return "Partial";
  if (status === "not_recorded") return "Not recorded";
  return "Unknown";
}

function getStatusClass(status, stylesMap) {
  if (status === "verified") return stylesMap.statusVerified;
  if (status === "partial") return stylesMap.statusPartial;
  if (status === "not_recorded") return stylesMap.statusNotRecorded;
  return stylesMap.statusUnknown;
}

function ConsumptionChart({ monthlyData = [] }) {
  const maxCount = Math.max(
    1,
    ...monthlyData.flatMap((d) => [d.meals ?? 0, d.rice ?? 0])
  );
  const maxDeposit = Math.max(
    1,
    ...monthlyData.map((d) => d.deposit ?? 0)
  );

  return (
    <section className={styles.chartSection}>
      <div className={styles.chartHeading}>
        <div>
          <span className={styles.sectionEyebrow}>
            MONTHLY OVERVIEW
          </span>

          <h2>Consumption History</h2>
          <p style={{ marginTop: 6, fontSize: 11, color: "var(--dash-text-muted, #7f9187)" }}>
            Meals/Rice use count scale. Deposit uses a separate BDT scale.
          </p>
        </div>

        <div className={styles.chartTrend}>
          <TrendingUp size={17} />
        </div>
      </div>

      <div className={styles.chartLegend}>
        <span>
          <i className={styles.legendMeals}></i>
          Meals
        </span>

        <span>
          <i className={styles.legendRice}></i>
          Rice
        </span>
        <span>
          <i className={styles.legendDeposit}></i>
          Deposit (BDT)
        </span>
      </div>

      <div className={styles.barChart}>
        {monthlyData.map((data) => {
          const mealsValue = data.meals;
          const riceValue = data.rice;
          const depositValue = data.deposit;
          const mealsHeight = mealsValue == null ? 0 : (mealsValue / maxCount) * 100;
          const riceHeight = riceValue == null ? 0 : (riceValue / maxCount) * 100;
          const depositHeight = depositValue == null ? 0 : (depositValue / maxDeposit) * 100;
          const mealsStatus = data.mealsStatus;
          const riceStatus = data.riceStatus;
          return (
            <div className={styles.chartColumn} key={data.monthKey || data.month}>
              <div className={styles.bars}>
                {mealsValue == null ? (
                  <div
                    className={`${styles.bar} ${styles.mealsBar} ${styles.nullBar}`}
                    title={`Meals: Not recorded (${getStatusLabel(mealsStatus)})`}
                    aria-label="Meals not recorded"
                  />
                ) : (
                  <motion.div
                    className={`${styles.bar} ${styles.mealsBar} ${
                      data.isCurrent ? styles.currentBar : ""
                    }`}
                    initial={{ height: 0 }}
                    animate={{ height: `${mealsHeight}%` }}
                    transition={{ duration: 0.8, delay: 0.15 }}
                    title={`Meals: ${mealsValue} (${getStatusLabel(mealsStatus)})`}
                  />
                )}

                {riceValue == null ? (
                  <div
                    className={`${styles.bar} ${styles.riceBar} ${styles.nullBar}`}
                    title={`Rice: Not recorded (${getStatusLabel(riceStatus)})`}
                    aria-label="Rice not recorded"
                  />
                ) : (
                  <motion.div
                    className={`${styles.bar} ${styles.riceBar} ${
                      data.isCurrent ? styles.currentBar : ""
                    }`}
                    initial={{ height: 0 }}
                    animate={{ height: `${riceHeight}%` }}
                    transition={{ duration: 0.8, delay: 0.25 }}
                    title={`Rice: ${riceValue} (${getStatusLabel(riceStatus)})`}
                  />
                )}

                {depositValue == null ? (
                  <div
                    className={`${styles.bar} ${styles.depositBar} ${styles.nullBar}`}
                    title="Deposit: Not recorded"
                    aria-label="Deposit not recorded"
                  />
                ) : (
                  <motion.div
                    className={`${styles.bar} ${styles.depositBar} ${
                      data.isCurrent ? styles.currentBar : ""
                    }`}
                    initial={{ height: 0 }}
                    animate={{ height: `${depositHeight}%` }}
                    transition={{ duration: 0.8, delay: 0.35 }}
                    title={`Deposit: ${formatDepositTick(depositValue)}`}
                  />
                )}
              </div>

              <span className={data.isCurrent ? styles.currentMonth : ""}>
                {data.label || data.month}
              </span>
              <div className={styles.statusRow} aria-label="Meals and rice status">
                <span
                  className={`${styles.statusDot} ${getStatusClass(mealsStatus, styles)}`}
                  title={`Meals: ${getStatusLabel(mealsStatus)}`}
                  aria-label={`Meals ${getStatusLabel(mealsStatus)}`}
                >
                  M
                </span>
                <span
                  className={`${styles.statusDot} ${getStatusClass(riceStatus, styles)}`}
                  title={`Rice: ${getStatusLabel(riceStatus)}`}
                  aria-label={`Rice ${getStatusLabel(riceStatus)}`}
                >
                  R
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className={styles.chartFooter}>
        <span>Last 6 months (actual records only)</span>
        <span>M/R dots show meal/rice status (Verified, Partial, Not recorded)</span>
      </div>
    </section>
  );
}

export default ConsumptionChart;
