import { useEffect, useState } from "react";

export const RICE_QUANTITY_OPTIONS = [
  { value: 0, label: "0" },
  { value: 1, label: "1" },
  { value: 4 / 3, label: "4/3 (1.33)" },
  { value: 1.5, label: "1.5" },
  { value: 2, label: "2" },
];

const getPreset = (value) => {
  if (value === "" || value === null || value === undefined) return undefined;
  const quantity = Number(value);
  return RICE_QUANTITY_OPTIONS.find(
    (option) => Number.isFinite(quantity) && Math.abs(quantity - option.value) < 0.00005
  );
};

function RiceQuantitySelect({
  label,
  value,
  onChange,
  disabled = false,
  selectClassName,
  customInputClassName,
}) {
  const [selection, setSelection] = useState(() => getPreset(value)?.value.toString() || "custom");

  useEffect(() => {
    setSelection(getPreset(value)?.value.toString() || "custom");
  }, [value]);

  return (
    <>
      <select
        aria-label={label}
        className={selectClassName}
        value={selection}
        disabled={disabled}
        onChange={(event) => {
          const next = event.target.value;
          setSelection(next);
          if (next !== "custom") onChange(Number(next));
        }}
      >
        {RICE_QUANTITY_OPTIONS.map((option) => (
          <option key={option.label} value={option.value}>
            {option.label}
          </option>
        ))}
        <option value="custom">Custom</option>
      </select>
      {selection === "custom" && (
        <input
          aria-label={`${label} custom quantity`}
          className={customInputClassName}
          type="number"
          min="0"
          step="0.0001"
          value={value ?? ""}
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.value;
            onChange(next === "" ? "" : Number(next));
          }}
        />
      )}
    </>
  );
}

export default RiceQuantitySelect;
