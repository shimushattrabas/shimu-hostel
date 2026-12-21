import mongoose from "mongoose";

const checkInValuesSchema = new mongoose.Schema(
  {
    mealCount: { type: Number, min: 0, default: 0 },
    riceCount: { type: Number, min: 0, default: 0 },
    guestMealCount: { type: Number, min: 0, max: 5, default: 0 },
    guestRiceCount: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const checkInEntrySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    memberId: { type: String, required: true },
    name: { type: String, required: true },
    room: { type: String, default: "" },
    block: { type: String, enum: ["A", "B"], required: true },
    requestCreatedAt: { type: Date, default: null },
    expected: { type: checkInValuesSchema, required: true },
    actual: { type: checkInValuesSchema, required: true },
    managerModified: { type: Boolean, default: false },
    actualLocked: { type: Boolean, default: false },
  },
  { _id: false }
);

const mealCheckInSchema = new mongoose.Schema(
  {
    activityType: { type: String, enum: ["meal"], default: "meal", required: true },
    date: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    mealSlot: { type: String, enum: ["breakfast", "lunch", "dinner"], required: true },
    block: { type: String, enum: ["A", "B"], required: true },
    status: { type: String, enum: ["pending", "confirmed"], default: "pending", required: true },
    entries: { type: [checkInEntrySchema], default: [] },
    isDemo: { type: Boolean, default: false, required: true, index: true },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Account", default: null },
    confirmedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

mealCheckInSchema.index(
  { date: 1, mealSlot: 1, block: 1, isDemo: 1 },
  { unique: true }
);
mealCheckInSchema.index({ status: 1, date: 1, block: 1, isDemo: 1 });

const MealCheckIn = mongoose.model("MealCheckIn", mealCheckInSchema);

export default MealCheckIn;
