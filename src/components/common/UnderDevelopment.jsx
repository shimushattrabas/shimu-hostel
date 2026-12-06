
import { motion } from "framer-motion";
import { Home } from "lucide-react";

function UnderDevelopment({ title, Icon, onBack }) {
  return (
    <motion.section
      className="under-development"
      initial={{ opacity: 0, y: 25, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.35 }}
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
        Back to Dashboard
      </button>
    </motion.section>
  );
}

export default UnderDevelopment;
