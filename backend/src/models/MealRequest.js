import mongoose from "mongoose";

const requestSlotSchema = new mongoose.Schema(
  {
    mealCount: { type: Number, min: 0, default: 0 },
    riceCount: { type: Number, min: 0, default: 0 },
    source: { type: String, enum: ["weekly", "manual"], default: "weekly" },
  },
  { _id: false }
);

const guestRequestSchema = new mongoose.Schema(
  {
    mealCount: { type: Number, min: 0, max: 5, default: 0 },
    riceCount: { type: Number, min: 0, default: 0 },
    source: { type: String, enum: ["weekly", "manual"], default: "weekly" },
  },
  { _id: false }
);

const mealRequestSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    block: { type: String, enum: ["A", "B"], required: true },
    breakfast: { type: requestSlotSchema, default: () => ({}) },
    lunch: { type: requestSlotSchema, default: () => ({}) },
    dinner: { type: requestSlotSchema, default: () => ({}) },
    breakfastGuest: { type: guestRequestSchema, default: () => ({}) },
    lunchGuest: { type: guestRequestSchema, default: () => ({}) },
    dinnerGuest: { type: guestRequestSchema, default: () => ({}) },
    isDemo: { type: Boolean, default: false, required: true, index: true },
  },
  { timestamps: true }
);

mealRequestSchema.index({ user: 1, date: 1, isDemo: 1 }, { unique: true });
mealRequestSchema.index({ date: 1, block: 1, isDemo: 1 });

const MealRequest = mongoose.model("MealRequest", mealRequestSchema);

export default MealRequest;
