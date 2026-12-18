import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";

import {
  playUnderDevelopmentSound,
  unlockUnderDevelopmentAudio,
} from "../../utils/underDevelopmentSound";
import styles from "../../css/Meals.module.css";

export const MEAL_ACTION_POPUP_MESSAGE = "This feature is not developed yet.";

function MealActionPopup({ visible, popupKey, onDismiss }) {
  const lastPlayedKeyRef = useRef(null);

  useEffect(() => {
    unlockUnderDevelopmentAudio();
  }, []);

  useEffect(() => {
    if (!visible) {
      lastPlayedKeyRef.current = null;
      return undefined;
    }

    // One sound per opening, including repeated opens with a new popupKey.
    // Ref tracking prevents StrictMode/re-render replays without changing the
    // existing popup animation or 2800 ms dismissal behavior.
    if (lastPlayedKeyRef.current !== popupKey) {
      lastPlayedKeyRef.current = popupKey;
      playUnderDevelopmentSound();
    }

    const timeout = window.setTimeout(onDismiss, 2800);
    return () => window.clearTimeout(timeout);
  }, [visible, popupKey, onDismiss]);

  return (
    <div className={styles.dynamicIslandLayer} aria-live="polite">
      <AnimatePresence>
        {visible && (
          <motion.div
            key={popupKey}
            className={styles.dynamicIsland}
            initial={{ opacity: 0, y: -26, scale: 0.86 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
            role="status"
          >
            <span className={styles.dynamicIslandDot} />
            <span>{MEAL_ACTION_POPUP_MESSAGE}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default MealActionPopup;
