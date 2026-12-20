
import { motion, useReducedMotion } from "framer-motion";
import { Home } from "lucide-react";

function UnderDevelopment({ title, Icon, onBack, backLabel = "Back to Dashboard" }) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.section
      className="under-development"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 25, scale: 0.98 }}
      animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -15 }}
      transition={{ duration: reduceMotion ? 0.12 : 0.35 }}
    >
      <div className="development-icon">
        <Icon size={38} />
      </div>

      <span className="development-tag">
        COMING SOON
      </span>

      <h1>{title}</h1>

      <p>
        This section is currently under development.
        We're working to make it available soon.
      </p>

      <div className="development-progress">
        <span></span>
      </div>

      <button
        onClick={onBack}
        className="development-home-button"
      >
        <Home size={18} />
        {backLabel}
      </button>
    </motion.section>
  );
}

export default UnderDevelopment;
