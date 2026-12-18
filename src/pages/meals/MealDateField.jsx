import styles from "../../css/Meals.module.css";

function MealDateField({ id, label, value, min, max, note, error, onChange }) {
  return (
    <div className={styles.toggleField}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={onChange}
      />
      {note && <p>{note}</p>}
      {error && <p className={styles.toggleError}>{error}</p>}
    </div>
  );
}

export default MealDateField;
