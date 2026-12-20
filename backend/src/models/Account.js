import mongoose from "mongoose";

const accountSchema = new mongoose.Schema(
  {
    // Login Information
    loginId: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    passwordHash: {
      type: String,
      required: true,
      select: false
    },

    // Linked Member
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      unique: true,
      sparse: true,
      required: function () {
        return this.role !== "admin";
      }
    },

    // Role & Permissions
    role: {
      type: String,
      enum: ["member", "manager", "admin"],
      required: true,
      default: "member"
    },

    themePreference: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "system",
    },

    managedBlocks: {
      type: [String],
      enum: ["A", "B"],
      default: []
    },

    // Demo Data Isolation
    isDemo: {
      type: Boolean,
      default: false,
      required: true
    },

    // Account Status
    mustChangePassword: {
      type: Boolean,
      default: true
    },

    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

const Account = mongoose.model("Account", accountSchema);

export default Account;
