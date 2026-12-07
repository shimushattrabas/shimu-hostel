
import { motion } from "framer-motion";
import { TrendingUp } from "lucide-react";
import styles from "./ConsumptionChart.module.css";

function ConsumptionChart({ monthlyData }) {
  return (
    <section className={styles.chartSection}>
      <div className={styles.chartHeading}>
        <div>
          <span className={styles.sectionEyebrow}>
            MONTHLY OVERVIEW
          </span>

          <h2>Consumption History</h2>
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
      </div>

      <div className={styles.barChart}>
        {monthlyData.map((data) => (
          <div className={styles.chartColumn} key={data.month}>
            <div className={styles.bars}>
              <motion.div
                className={`${styles.bar} ${styles.mealsBar} ${
                  data.month === "Dec" ? styles.currentBar : ""
                }`}
                initial={{ height: 0 }}
                animate={{ height: `${(data.meals / 60) * 100}%` }}
                transition={{ duration: 0.8, delay: 0.15 }}
                title={`${data.meals} meals`}
              />

              <motion.div
                className={`${styles.bar} ${styles.riceBar} ${
                  data.month === "Dec" ? styles.currentBar : ""
                }`}
                initial={{ height: 0 }}
                animate={{ height: `${(data.rice / 60) * 100}%` }}
                transition={{ duration: 0.8, delay: 0.25 }}
                title={`${data.rice} rice`}
              />
            </div>

            <span
              className={
                data.month === "Dec" ? styles.currentMonth : ""
              }
            >
              {data.month}
            </span>
          </div>
        ))}
      </div>

      <div className={styles.chartFooter}>
        <span>Last 6 months</span>
        <span>December 2026</span>
      </div>
    </section>
  );
}

export default ConsumptionChart;
