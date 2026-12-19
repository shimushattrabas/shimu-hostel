
import { motion } from "framer-motion";

function BottomNav({ navigation, activeTab, onNavigate }) {
  return (
    <nav className="mobile-bottom-nav">
      {navigation.map((item) => {
        const Icon = item.icon;
        const selected = activeTab === item.id;

        return (
          <button
            key={item.id}
            className={`nav-item ${item.id === "home" ? "nav-home" : ""} ${selected ? "selected" : ""}`}
            style={{ width: `${100 / navigation.length}%` }}
            onClick={() => onNavigate(item.id)}
            aria-label={item.label}
            aria-current={selected ? "page" : undefined}
          >
            <motion.div
              className="nav-icon"
              animate={{
                scale: selected ? 1.18 : 1,
                y: selected ? -5 : 0
              }}
              transition={{
                type: "spring",
                stiffness: 350,
                damping: 20
              }}
            >
              <Icon
                size={23}
                strokeWidth={selected ? 2.6 : 2}
              />
            </motion.div>

            {selected && (
              <motion.span
                className="nav-indicator"
                layoutId="nav-indicator"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

export default BottomNav;
