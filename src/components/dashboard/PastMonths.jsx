
import { motion } from "framer-motion";
import { CalendarDays, ChevronRight } from "lucide-react";

function PastMonths() {
  return (
    <motion.section
      className="past-months-section"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="past-months-heading">
        <div>
          <span className="section-eyebrow">YOUR HISTORY</span>
          <h2>Past Months</h2>
        </div>

        <CalendarDays size={20} />
      </div>

      <button className="past-months-button">
        <span>View Previous Records</span>
        <ChevronRight size={18} />
      </button>
    </motion.section>
  );
}

export default PastMonths;
