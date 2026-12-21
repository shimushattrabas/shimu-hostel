import mongoose from "mongoose";

export const MEAL_EXPENSE_CATEGORIES = [
  "raw-market",
  "grocery-market",
  "fish-meat",
  "other",
];

const mealExpenseSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    category: {
      type: String,
      required: true,
      enum: MEAL_EXPENSE_CATEGORIES,
    },
    cashAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    creditAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 128,
      default: undefined,
    },
    isDemo: {
      type: Boolean,
      default: false,
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

mealExpenseSchema.index({ isDemo: 1, date: -1, createdAt: -1 });
mealExpenseSchema.index(
  { isDemo: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export default mongoose.model("MealExpense", mealExpenseSchema);
