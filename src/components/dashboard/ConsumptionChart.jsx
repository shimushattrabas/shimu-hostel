
import { motion } from "framer-motion";
import { TrendingUp } from "lucide-react";

function ConsumptionChart({ monthlyData }) {
  return (
    <section className="chart-section">
      <div className="chart-heading">
        <div>
          <span className="section-eyebrow">MONTHLY OVERVIEW</span>
          <h2>Consumption History</h2>
        </div>

        <div className="chart-trend">
          <TrendingUp size={17} />
        </div>
      </div>

      <div className="chart-legend">
        <span>
          <i className="legend-meals"></i>
          Meals
        </span>

        <span>
          <i className="legend-rice"></i>
          Rice
        </span>
      </div>

      <div className="bar-chart">
        {monthlyData.map((data) => (
          <div className="chart-column" key={data.month}>
            <div className="bars">
              <motion.div
                className={`bar meals-bar ${
                  data.month === "Dec" ? "current-bar" : ""
                }`}
                initial={{ height: 0 }}
                animate={{ height: `${(data.meals / 60) * 100}%` }}
                transition={{ duration: 0.8, delay: 0.15 }}
                title={`${data.meals} meals`}
              />

              <motion.div
                className={`bar rice-bar ${
                  data.month === "Dec" ? "current-bar" : ""
                }`}
                initial={{ height: 0 }}
                animate={{ height: `${(data.rice / 60) * 100}%` }}
                transition={{ duration: 0.8, delay: 0.25 }}
                title={`${data.rice} rice`}
              />
            </div>

            <span
              className={data.month === "Dec" ? "current-month" : ""}
            >
              {data.month}
            </span>
          </div>
        ))}
      </div>

      <div className="chart-footer">
        <span>Last 6 months</span>
        <span>December 2026</span>
      </div>
    </section>
  );
}

export default ConsumptionChart;
