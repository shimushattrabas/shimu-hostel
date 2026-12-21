import mongoose from "mongoose";

import { MEAL_EXPENSE_CATEGORIES } from "./MealExpense.js";

const marketItemSchema = new mongoose.Schema(
  {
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
  },
  { _id: true }
);

const mealMarketSchema = new mongoose.Schema(
  {
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 120,
      default: "",
    },
    items: {
      type: [marketItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "Add at least one expense to this market.",
      },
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

mealMarketSchema.index({ isDemo: 1, date: -1, createdAt: -1 });
mealMarketSchema.index(
  { isDemo: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } }
);

export default mongoose.model("MealMarket", mealMarketSchema);
