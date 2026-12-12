import mongoose from "mongoose";

const adminActionSchema = new mongoose.Schema(
  {
    // Type of Admin Action
    actionType: {
      type: String,
      enum: [
        "admin_granted",
        "self_demoted"
      ],
      required: true
    },

    // Account that performed the action
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true
    },

    // Account affected by the action
    target: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: true
    },

    // Role before and after the change
    roleBeforeChange: {
      type: String,
      enum: ["member", "manager", "admin"],
      required: true
    },

    roleAfterChange: {
      type: String,
      enum: ["member", "manager", "admin"],
      required: true
    },

    // Previous block permissions
    blocksBeforeChange: {
      type: [String],
      enum: ["A", "B"],
      default: []
    },

    // Recovery status
    status: {
      type: String,
      enum: [
        "pending",
        "reverted",
        "expired"
      ],
      default: "pending",
      required: true
    },

    // Seven-day recovery deadline
    expiresAt: {
      type: Date,
      required: true
    },

    revertedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

const AdminAction = mongoose.model(
  "AdminAction",
  adminActionSchema
);

export default AdminAction;
