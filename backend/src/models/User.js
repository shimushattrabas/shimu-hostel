import mongoose from "mongoose";

const WEEKDAY_IDS = ["saturday", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday"];

const weeklyMealDaySchema = new mongoose.Schema(
  {
    day: { type: String, enum: WEEKDAY_IDS, required: true },
    breakfast: { type: Boolean, default: false },
    lunch: { type: Boolean, default: false },
    dinner: { type: Boolean, default: false },
  },
  { _id: false }
);

const weeklyRiceDaySchema = new mongoose.Schema(
  {
    day: { type: String, enum: WEEKDAY_IDS, required: true },
    breakfast: { type: Number, min: 0, default: 0 },
    lunch: { type: Number, min: 0, default: 0 },
    dinner: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const defaultWeeklyMealSetup = () => WEEKDAY_IDS.map((day) => ({
  day,
  breakfast: true,
  lunch: true,
  dinner: true,
}));

const defaultWeeklyRiceSetup = () => WEEKDAY_IDS.map((day) => ({
  day,
  breakfast: 1,
  lunch: 1,
  dinner: 1,
}));

const userSchema = new mongoose.Schema(
  {
    // Basic Information
    memberId: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },

    name: {
      type: String,
      required: true,
      trim: true
    },

    phone: {
      type: String,
      trim: true,
      default: ""
    },

    // Legacy general parent phone; kept for older records.
    parentPhone: {
      type: String,
      trim: true,
      default: ""
    },

    fatherName: {
      type: String,
      trim: true,
      default: ""
    },

    fatherPhone: {
      type: String,
      trim: true,
      default: ""
    },

    motherName: {
      type: String,
      trim: true,
      default: ""
    },

    motherPhone: {
      type: String,
      trim: true,
      default: ""
    },

    additionalParentPhone: {
      type: String,
      trim: true,
      default: ""
    },

    bloodGroup: {
      type: String,
      enum: ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
      default: ""
    },

    // Hostel Information
    block: {
      type: String,
      required: true,
      enum: ["A", "B"]
    },

    room: {
      type: String,
      required: true,
      trim: true
    },

    monthlyRent: {
      type: Number,
      required: true,
      min: 0
    },

    joinedAt: {
      type: Date,
      required: true
    },

    leftAt: {
      type: Date,
      default: null
    },

    // Profile Images
    profileImage: {
      type: String,
      default: ""
    },

    coverImage: {
      type: String,
      default: ""
    },

    // Privacy Settings
    showName: {
      type: Boolean,
      default: true
    },

    showPhone: {
      type: Boolean,
      default: false
    },

    showBlock: {
      type: Boolean,
      default: true
    },

    showRoom: {
      type: Boolean,
      default: true
    },

    // Demo Data Isolation
    isDemo: {
      type: Boolean,
      default: false,
      required: true
    },

    // Membership Status
    status: {
      type: String,
      enum: ["active", "ex_member"],
      default: "active",
      required: true
    },

    weeklyMealSetup: {
      type: [weeklyMealDaySchema],
      default: defaultWeeklyMealSetup,
    },

    weeklyRiceSetup: {
      type: [weeklyRiceDaySchema],
      default: defaultWeeklyRiceSetup,
    },

    mealPause: {
      active: { type: Boolean, default: false },
      startDate: { type: String, default: null },
      startMealSlot: { type: String, enum: ["breakfast", "lunch", "dinner"], default: "breakfast" },
      resumeFrom: { type: String, default: null },
      resumeFromMealSlot: { type: String, enum: ["breakfast", "lunch", "dinner"], default: null },
    },
  },
  {
    timestamps: true
  }
);

const User = mongoose.model("User", userSchema);

export default User;
