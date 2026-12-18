import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronDown,
  Plus,
  UserPlus,
  CheckCircle2
} from "lucide-react";

import { apiRequest } from "../../api/client";
import "../../css/AdminSection.css";

const ROOMS = {
  A: Array.from({ length: 5 }, (_, index) => String(index + 1).padStart(2, "0")),
  B: Array.from({ length: 7 }, (_, index) => String(index + 1).padStart(2, "0"))
};

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const pad = (value) => String(value).padStart(2, "0");

const todayInputValue = () => {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

// Build a local-noon ISO value so the stored Date does not shift to the
// previous/next day when the backend parses it in another timezone.
const toApiJoiningDate = (value) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0).toISOString();
};

const initialForm = {
  name: "",
  loginId: "",
  phone: "",
  joinedAt: todayInputValue(),
  bloodGroup: "",
  fatherName: "",
  fatherPhone: "",
  motherName: "",
  motherPhone: "",
  additionalParentPhone: "",
  block: "",
  room: "",
  monthlyRent: "",
  password: "",
  adminPassword: ""
};

function AddMember({ onBack }) {
  const [form, setForm] = useState(initialForm);
  const [showParent, setShowParent] = useState(false);
  const [showAdditionalParentPhone, setShowAdditionalParentPhone] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [saving, setSaving] = useState(false);
  const [createdMember, setCreatedMember] = useState(null);

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "" }));
    setApiError("");
  };

  const selectBlock = (block) => {
    setForm((current) => ({
      ...current,
      block,
      room: current.block === block ? current.room : ""
    }));
    setErrors((current) => ({ ...current, block: "", room: "" }));
  };

  const validate = () => {
    const nextErrors = {};

    if (!form.name.trim()) nextErrors.name = "Full name is required.";
    if (!form.loginId.trim()) {
      nextErrors.loginId = "Login ID is required.";
    } else if (/\s/.test(form.loginId.trim())) {
      nextErrors.loginId = "Login ID cannot contain spaces.";
    }
    if (!form.joinedAt) nextErrors.joinedAt = "Date of joining is required.";
    if (!form.block) nextErrors.block = "Select a block.";
    if (!form.room) nextErrors.room = "Select a room.";

    const rent = Number(form.monthlyRent);
    if (form.monthlyRent === "" || !Number.isFinite(rent) || rent <= 0) {
      nextErrors.monthlyRent = "Enter a positive monthly rent.";
    }

    if (form.password.length < 8) {
      nextErrors.password = "Initial password must be at least 8 characters.";
    }
    if (!form.adminPassword) {
      nextErrors.adminPassword = "Enter your admin password to authorize this change.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving || !validate()) return;

    setSaving(true);
    setApiError("");

    try {
      const data = await apiRequest("/api/admin/members", {
        method: "POST",
        body: {
          currentPassword: form.adminPassword,
          memberData: {
            name: form.name.trim(),
            phone: form.phone.trim(),
            joinedAt: toApiJoiningDate(form.joinedAt),
            bloodGroup: form.bloodGroup,
            fatherName: form.fatherName.trim(),
            fatherPhone: form.fatherPhone.trim(),
            motherName: form.motherName.trim(),
            motherPhone: form.motherPhone.trim(),
            additionalParentPhone: form.additionalParentPhone.trim(),
            block: form.block,
            room: form.room,
            monthlyRent: Number(form.monthlyRent)
          },
          accountData: {
            loginId: form.loginId.trim().toLowerCase(),
            password: form.password
          }
        }
      });

      setCreatedMember(data?.member || null);
      setForm({
        ...initialForm,
        joinedAt: todayInputValue()
      });
      setShowParent(false);
      setShowAdditionalParentPhone(false);
    } catch (error) {
      setApiError(
        error.data?.message || error.message || "Unable to create member. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  if (createdMember) {
    return (
      <motion.section
        className="admin-form-page"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -12 }}
        transition={{ duration: 0.3 }}
      >
        <div className="admin-success-card">
          <span className="admin-success-icon"><CheckCircle2 size={30} /></span>
          <h2>Member created successfully</h2>
          <p>
            {createdMember.name} was added as an active real member with a linked
            member account. No admin or manager permissions were granted.
          </p>
          <div className="admin-success-summary">
            <span><strong>Member ID</strong>{createdMember.memberId}</span>
            <span><strong>Login ID</strong>{createdMember.loginId}</span>
            <span><strong>Block / Room</strong>{createdMember.block} / {createdMember.room}</span>
          </div>
          <button type="button" className="admin-primary-button" onClick={onBack}>
            <ArrowLeft size={17} />
            Back to Admin
          </button>
        </div>
      </motion.section>
    );
  }

  return (
    <motion.section
      className="admin-form-page"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
    >
      <header className="admin-form-heading">
        <button type="button" className="admin-back-button" onClick={onBack}>
          <ArrowLeft size={17} />
          Admin
        </button>
        <span className="admin-eyebrow">MEMBER MANAGEMENT</span>
        <h2>Add Member</h2>
        <p>Create a real member profile and an active member login.</p>
      </header>

      <form className="admin-form" onSubmit={handleSubmit} noValidate>
        <section className="admin-form-group">
          <h3>Basic Information</h3>

          <label className="admin-field">
            <span>Full Name *</span>
            <input
              type="text"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="e.g. Jane Doe"
              autoComplete="name"
            />
            {errors.name && <small className="admin-field-error">{errors.name}</small>}
          </label>

          <label className="admin-field">
            <span>Login ID / User ID *</span>
            <input
              type="text"
              value={form.loginId}
              onChange={(event) => updateField("loginId", event.target.value)}
              placeholder="e.g. jane.doe"
              autoComplete="username"
            />
            {errors.loginId && <small className="admin-field-error">{errors.loginId}</small>}
          </label>

          <label className="admin-field">
            <span>Member Phone Number</span>
            <input
              type="tel"
              value={form.phone}
              onChange={(event) => updateField("phone", event.target.value)}
              placeholder="e.g. 01XXXXXXXXX"
              autoComplete="tel"
            />
          </label>

          <div className="admin-field-row">
            <label className="admin-field">
              <span>Date of Joining *</span>
              <input
                type="date"
                value={form.joinedAt}
                onChange={(event) => updateField("joinedAt", event.target.value)}
              />
              {errors.joinedAt && <small className="admin-field-error">{errors.joinedAt}</small>}
            </label>

            <label className="admin-field">
              <span>Blood Group</span>
              <select
                value={form.bloodGroup}
                onChange={(event) => updateField("bloodGroup", event.target.value)}
              >
                <option value="">None</option>
                {BLOOD_GROUPS.map((group) => (
                  <option key={group} value={group}>{group}</option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section className="admin-form-group">
          <button
            type="button"
            className="admin-expand-button"
            onClick={() => setShowParent((current) => !current)}
            aria-expanded={showParent}
          >
            <span className="admin-expand-icon">
              <Plus size={16} className={showParent ? "rotated" : ""} />
            </span>
            Add Parent Information
            <ChevronDown size={16} className={showParent ? "rotated" : ""} />
          </button>

          <AnimatePresence initial={false}>
            {showParent && (
              <motion.div
                className="admin-parent-panel"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: "easeOut" }}
              >
                <label className="admin-field">
                  <span>Father's Name</span>
                  <input
                    type="text"
                    value={form.fatherName}
                    onChange={(event) => updateField("fatherName", event.target.value)}
                    placeholder="Optional"
                  />
                </label>

                <label className="admin-field">
                  <span>Mother's Name</span>
                  <input
                    type="text"
                    value={form.motherName}
                    onChange={(event) => updateField("motherName", event.target.value)}
                    placeholder="Optional"
                  />
                </label>

                <label className="admin-field">
                  <span>Father's Phone Number</span>
                  <input
                    type="tel"
                    value={form.fatherPhone}
                    onChange={(event) => updateField("fatherPhone", event.target.value)}
                    placeholder="Optional phone number"
                    autoComplete="tel"
                  />
                </label>

                <label className="admin-field">
                  <span>Mother's Phone Number</span>
                  <input
                    type="tel"
                    value={form.motherPhone}
                    onChange={(event) => updateField("motherPhone", event.target.value)}
                    placeholder="Optional phone number"
                    autoComplete="tel"
                  />
                </label>

                <button
                  type="button"
                  className="admin-expand-button admin-sub-expand"
                  onClick={() => setShowAdditionalParentPhone((current) => !current)}
                  aria-expanded={showAdditionalParentPhone}
                >
                  <span className="admin-expand-icon">
                    <Plus size={14} className={showAdditionalParentPhone ? "rotated" : ""} />
                  </span>
                  Add Another Parent Phone Number
                  <ChevronDown
                    size={15}
                    className={showAdditionalParentPhone ? "rotated" : ""}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {showAdditionalParentPhone && (
                    <motion.div
                      className="admin-parent-panel"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: "easeOut" }}
                    >
                      <label className="admin-field">
                        <span>Additional Parent Phone Number</span>
                        <input
                          type="tel"
                          value={form.additionalParentPhone}
                          onChange={(event) => updateField("additionalParentPhone", event.target.value)}
                          placeholder="Optional phone number"
                          autoComplete="tel"
                        />
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className="admin-form-group">
          <h3>Block</h3>
          <div className="admin-block-grid">
            {["A", "B"].map((block) => (
              <motion.button
                key={block}
                type="button"
                className={`admin-block-card ${form.block === block ? "selected" : ""}`}
                onClick={() => selectBlock(block)}
                whileTap={{ scale: 0.98 }}
                animate={{ scale: form.block === block ? 1.01 : 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 22 }}
              >
                Block {block}
              </motion.button>
            ))}
          </div>
          {errors.block && <small className="admin-field-error">{errors.block}</small>}

          <AnimatePresence initial={false}>
            {form.block && (
              <motion.label
                className="admin-field admin-room-field"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
              >
                <span>Room in Block {form.block} *</span>
                <select
                  value={form.room}
                  onChange={(event) => updateField("room", event.target.value)}
                >
                  <option value="">Select room</option>
                  {ROOMS[form.block].map((room) => (
                    <option key={room} value={room}>Room {room}</option>
                  ))}
                </select>
                {errors.room && <small className="admin-field-error">{errors.room}</small>}
              </motion.label>
            )}
          </AnimatePresence>
        </section>

        <section className="admin-form-group">
          <label className="admin-field">
            <span>Monthly Room Rent *</span>
            <input
              type="number"
              min="1"
              step="1"
              value={form.monthlyRent}
              onChange={(event) => updateField("monthlyRent", event.target.value)}
              placeholder="e.g. 1300"
            />
            {errors.monthlyRent && <small className="admin-field-error">{errors.monthlyRent}</small>}
          </label>
        </section>

        <section className="admin-form-group">
          <h3>Login Setup</h3>
          <label className="admin-field">
            <span>Initial Member Password *</span>
            <input
              type="password"
              value={form.password}
              onChange={(event) => updateField("password", event.target.value)}
              placeholder="Minimum 8 characters"
              autoComplete="new-password"
            />
            {errors.password && <small className="admin-field-error">{errors.password}</small>}
          </label>

          <label className="admin-field">
            <span>Your Admin Password *</span>
            <input
              type="password"
              value={form.adminPassword}
              onChange={(event) => updateField("adminPassword", event.target.value)}
              placeholder="Required to authorize creation"
              autoComplete="current-password"
            />
            {errors.adminPassword && <small className="admin-field-error">{errors.adminPassword}</small>}
          </label>
        </section>

        {apiError && <div className="admin-form-api-error">{apiError}</div>}

        <div className="admin-form-actions">
          <button type="button" className="admin-secondary-button" onClick={onBack}>
            <ArrowLeft size={17} />
            Back
          </button>
          <button type="submit" className="admin-primary-button" disabled={saving}>
            <UserPlus size={17} />
            {saving ? "Creating..." : "Create Member"}
          </button>
        </div>
      </form>
    </motion.section>
  );
}

export default AddMember;
