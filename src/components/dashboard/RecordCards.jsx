
import { Utensils, TrendingUp, CalendarDays } from "lucide-react";
import { motion } from "framer-motion";

function RecordCards() {
  return (
    <section className="records-section">

      <div className="section-heading">
        <div>
          <span className="section-eyebrow">
            YOUR ACTIVITY
          </span>

          <h2>
            Your Records
            <span className="month-label">
              December
            </span>
          </h2>
        </div>

        <div className="month-icon">
          <CalendarDays size={21} />
        </div>
      </div>

      {/* Meal Card */}
      <motion.div
        className="record-card meal-card"
        whileHover={{ y: -4 }}
        transition={{ duration: 0.2 }}
      >
        <div className="record-icon meal-icon">
          <Utensils size={25} />
        </div>

        <div className="record-info">
          <span>MEALS CONSUMED</span>
          <strong>54</strong>
          <small>Total meals this month</small>
        </div>

        <div className="record-decoration meal-decoration">
          <Utensils size={85} />
        </div>
      </motion.div>

      {/* Rice Card */}
      <motion.div
        className="record-card rice-card"
        whileHover={{ y: -4 }}
        transition={{ duration: 0.2 }}
      >
        <div className="record-icon rice-icon">
          <TrendingUp size={25} />
        </div>

        <div className="record-info">
          <span>RICE CONSUMED</span>
          <strong>43</strong>
          <small>Total rice this month</small>
        </div>

        <div className="record-decoration rice-decoration">
          <TrendingUp size={85} />
        </div>
      </motion.div>

    </section>
  );
}

export default RecordCards;
