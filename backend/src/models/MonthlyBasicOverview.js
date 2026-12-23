import mongoose from "mongoose";

const monthlyMemberOverviewSchema = new mongoose.Schema(
  {
    member: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    memberIdSnapshot: { type: String, required: true, trim: true },
    nameSnapshot: { type: String, required: true, trim: true },
    block: { type: String, enum: ["A", "B"], required: true },
    roomSnapshot: { type: String, trim: true, default: "" },
    profileImageSnapshot: { type: String, trim: true, default: "" },
    houseRent: { type: Number, min: 0, required: true, default: 0 },
    wifiAmount: { type: Number, min: 0, required: true, default: 0 },
    electricityAmount: { type: Number, min: 0, required: true, default: 0 },
    gasAmount: { type: Number, min: 0, required: true, default: 0 },
    khalaAmount: { type: Number, min: 0, required: true, default: 0 },
    otherAmount: { type: Number, min: 0, required: true, default: 0 },
    feastMealAmount: { type: Number, min: 0, required: true, default: 0 },
    minimumMealCount: { type: Number, min: 0, integer: true, required: true, default: 0 },
    countedMealCount: { type: Number, min: 0, integer: true, required: true, default: 0 },
    mealRate: { type: Number, min: 0, required: true, default: 0 },
    mealCount: { type: Number, min: 0, integer: true, required: true, default: 0 },
    mealCost: { type: Number, min: 0, required: true, default: 0 },
    minimumMealPayment: { type: Number, min: 0, required: true, default: 0 },
    mealDeposit: { type: Number, min: 0, required: true, default: 0 },
    mealBalance: { type: Number, required: true, default: 0 },
    riceConsumed: { type: Number, min: 0, required: true, default: 0 },
    riceDeposited: { type: Number, min: 0, required: true, default: 0 },
    riceBalance: { type: Number, required: true, default: 0 },
    basicPayment: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const monthlyBasicOverviewSchema = new mongoose.Schema(
  {
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    nextMonth: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ },
    isDemo: { type: Boolean, required: true, default: false },
    published: { type: Boolean, required: true, default: false },
    publishedAt: { type: Date, default: null },
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Account", default: null },
    mealExpenseTotal: { type: Number, min: 0, required: true, default: 0 },
    totalMealCount: { type: Number, min: 0, required: true, default: 0 },
    mealRate: { type: Number, min: 0, required: true, default: 0 },
    members: { type: [monthlyMemberOverviewSchema], default: [] },
  },
  { timestamps: true }
);

monthlyBasicOverviewSchema.index(
  { month: 1, isDemo: 1 },
  { unique: true }
);

export default mongoose.model("MonthlyBasicOverview", monthlyBasicOverviewSchema);
