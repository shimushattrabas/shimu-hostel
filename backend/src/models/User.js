import mongoose from "mongoose";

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
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.model("User", userSchema);

export default User;
