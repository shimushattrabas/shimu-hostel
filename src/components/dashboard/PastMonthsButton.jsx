
import { motion } from "framer-motion";
import { CalendarDays, ChevronRight } from "lucide-react";

function PastMonthsButton({ onClick }) {
  return (
    <motion.button
      className="past-months-button"
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
    >
      <div>
        <CalendarDays size={21} />

        <span>
          <strong>See Past Months</strong>
          <small>Explore your previous records</small>
        </span>
      </div>

      <ChevronRight size={22} />
    </motion.button>
  );
}

export default PastMonthsButton;
