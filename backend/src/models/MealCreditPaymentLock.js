import mongoose from "mongoose";

const mealCreditPaymentLockSchema = new mongoose.Schema(
  {
    isDemo: {
      type: Boolean,
      required: true,
    },
    version: {
      type: Number,
      default: 0,
      required: true,
    },
  },
  { timestamps: false }
);

mealCreditPaymentLockSchema.index({ isDemo: 1 }, { unique: true });

export default mongoose.model("MealCreditPaymentLock", mealCreditPaymentLockSchema);
