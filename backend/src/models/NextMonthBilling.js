import mongoose from "mongoose";

const nextMonthBillingSchema = new mongoose.Schema(
  {
    billingMonth: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    member: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    memberIdSnapshot: { type: String, required: true, trim: true },
    blockSnapshot: { type: String, enum: ["A", "B"], required: true },
    wifiAmount: { type: Number, min: 0, required: true, default: 0 },
    electricityAmount: { type: Number, min: 0, required: true, default: 0 },
    gasAmount: { type: Number, min: 0, required: true, default: 0 },
    khalaAmount: { type: Number, min: 0, required: true, default: 0 },
    otherAmount: { type: Number, min: 0, required: true, default: 0 },
    feastMealAmount: { type: Number, min: 0, required: true, default: 0 },
    minimumMealCount: { type: Number, min: 0, integer: true, required: true, default: 0 },
    totalAdditionalAmount: { type: Number, min: 0, required: true, default: 0 },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true,
    },
    isDemo: { type: Boolean, required: true, default: false },
  },
  { timestamps: true }
);

nextMonthBillingSchema.index(
  { billingMonth: 1, member: 1, isDemo: 1 },
  { unique: true }
);

const NextMonthBilling = mongoose.model("NextMonthBilling", nextMonthBillingSchema);

export default NextMonthBilling;
