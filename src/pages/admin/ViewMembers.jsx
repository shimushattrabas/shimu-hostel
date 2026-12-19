import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ChevronRight,
  PencilLine,
  RefreshCw,
  Search,
  UserRound,
  X,
  Phone,
  Droplet,
  Home,
  CalendarDays,
  BadgeCheck,
  Wallet,
} from "lucide-react";

import { apiRequest } from "../../api/client";
import "../../css/AdminSection.css";
import styles from "../../css/Settings.module.css";
import defaultProfileImage from "../../assets/profile.png";

const GROUPS = [
  { key: "administrators", label: "Administrators", hint: "Active admin access" },
  { key: "managers", label: "Managers", hint: "Active manager access" },
  { key: "block-a", label: "Block A Members", hint: "Active members in Block A" },
  { key: "block-b", label: "Block B Members", hint: "Active members in Block B" },
  { key: "ex-members", label: "Ex-Members", hint: "Former members" },
];

const BLOOD_GROUPS = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

const toDisplay = (value, fallback = "Not provided") => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string" && value.trim() === "") return fallback;
  return value;
};

const formatDate = (value) => {
  if (!value) return "Not provided";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "Not provided";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatDateInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const rentType = (block) => (block === "A" ? "Postpaid" : block === "B" ? "Prepaid" : "Not provided");
const statusLabel = (status) => (status === "active" ? "Active" : status === "ex_member" ? "Ex-Member" : "Not provided");

function resolveImageUrl(url) {
  if (!url || typeof url !== "string") return "";
  const value = url.trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:") || value.startsWith("blob:")) return value;
  // If VITE_API_URL is set, resolve relative paths through the backend API.
  const apiBase = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")).replace(/\/+$/, "");
  if (apiBase) {
    return `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`;
  }
  // Without a configured API base, repo-relative uploads/ paths cannot be
  // resolved to display URLs in the browser (the uploads directory is git‑ignored).
  // Fall back to the default avatar so a broken image is not displayed.
  if (value.startsWith("uploads/") || value.startsWith("/uploads/")) return "";
  return value;
}

function Avatar({ name, src }) {
  const [broken, setBroken] = useState(false);
  const resolved = resolveImageUrl(src);
  const letter = (name || "M").trim().charAt(0).toUpperCase() || "M";
  useEffect(() => { setBroken(false); }, [resolved]);
  if (resolved && !broken) {
    return <img className="vm-avatar" src={resolved} alt={name || "Member"} onError={() => setBroken(true)} />;
  }
  return <div className="vm-avatar vm-avatar-fallback" aria-hidden="true">{letter}</div>;
}

function InfoRow({ label, value, icon: Icon }) {
  const shown = toDisplay(value);
  const isEmpty = shown === "Not provided";
  return (
    <div className={styles.infoRow}>
      <span className={styles.infoIcon}>{Icon ? <Icon size={16} /> : null}</span>
      <span className={styles.infoLabel}>{label}</span>
      <span className={`${styles.infoValue} ${isEmpty ? styles.infoEmpty : ""}`}>{shown}</span>
    </div>
  );
}

function EditForm({ member, onCancel, onSaved }) {
  const [form, setForm] = useState({
    name: member.name || "",
    fatherName: member.fatherName || "",
    fatherPhone: member.fatherPhone || "",
    motherName: member.motherName || "",
    motherPhone: member.motherPhone || "",
    additionalParentPhone: member.additionalParentPhone || "",
    phone: member.phone || "",
    bloodGroup: member.bloodGroup || "",
    block: member.block || "A",
    room: member.room || "",
    monthlyRent: member.monthlyRent ?? "",
    joinedAt: formatDateInput(member.joinedAt),
    status: member.status || "active",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const onChange = (key) => (e) => setForm((p) => ({ ...p, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) { setError("Full name is required."); return; }
    if (!form.room.trim()) { setError("Room is required."); return; }
    const rent = Number(form.monthlyRent);
    if (!Number.isFinite(rent) || rent < 0) { setError("Monthly rent must be a valid non-negative number."); return; }
    setSaving(true);
    try {
      const data = await apiRequest(`/api/admin/members/${member.accountId}`, {
        method: "PATCH",
        body: {
          memberData: {
            name: form.name.trim(),
            fatherName: form.fatherName.trim(),
            fatherPhone: form.fatherPhone.trim(),
            motherName: form.motherName.trim(),
            motherPhone: form.motherPhone.trim(),
            additionalParentPhone: form.additionalParentPhone.trim(),
            phone: form.phone.trim(),
            bloodGroup: form.bloodGroup,
            block: form.block,
            room: form.room.trim(),
            monthlyRent: rent,
            joinedAt: form.joinedAt || undefined,
            status: form.status,
          },
        },
      });
      onSaved(data.member);
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to update member.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="admin-form vm-edit-form" onSubmit={submit}>
      <section className="admin-form-group">
        <h3>Edit Member Information</h3>
        <p className="vm-form-note">Member ID and Login User ID cannot be changed here.</p>

        <div className="admin-field-row">
          <label className="admin-field"><span>Full Name *</span><input value={form.name} onChange={onChange("name")} /></label>
          <label className="admin-field"><span>Personal Phone</span><input value={form.phone} onChange={onChange("phone")} /></label>
        </div>
        <div className="admin-field-row">
          <label className="admin-field"><span>Father&apos;s Name</span><input value={form.fatherName} onChange={onChange("fatherName")} /></label>
          <label className="admin-field"><span>Father&apos;s Phone</span><input value={form.fatherPhone} onChange={onChange("fatherPhone")} /></label>
        </div>
        <div className="admin-field-row">
          <label className="admin-field"><span>Mother&apos;s Name</span><input value={form.motherName} onChange={onChange("motherName")} /></label>
          <label className="admin-field"><span>Mother&apos;s Phone</span><input value={form.motherPhone} onChange={onChange("motherPhone")} /></label>
        </div>
        <label className="admin-field"><span>Additional Parent Phone</span><input value={form.additionalParentPhone} onChange={onChange("additionalParentPhone")} /></label>
        <div className="admin-field-row">
          <label className="admin-field">
            <span>Blood Group</span>
            <select value={form.bloodGroup} onChange={onChange("bloodGroup")}>
              {BLOOD_GROUPS.map((bg) => <option key={bg || "none"} value={bg}>{bg || "None"}</option>)}
            </select>
          </label>
          <label className="admin-field">
            <span>Block *</span>
            <select value={form.block} onChange={onChange("block")}>
              <option value="A">Block A (Postpaid)</option>
              <option value="B">Block B (Prepaid)</option>
            </select>
          </label>
        </div>
        <div className="admin-field-row">
          <label className="admin-field"><span>Room *</span><input value={form.room} onChange={onChange("room")} /></label>
          <label className="admin-field"><span>Monthly Rent *</span><input type="number" min="0" value={form.monthlyRent} onChange={onChange("monthlyRent")} /></label>
        </div>
        <div className="admin-field-row">
          <label className="admin-field"><span>Joined Date</span><input type="date" value={form.joinedAt} onChange={onChange("joinedAt")} /></label>
          <label className="admin-field">
            <span>Member Status</span>
            <select value={form.status} onChange={onChange("status")}>
              <option value="active">Active</option>
              <option value="ex_member">Ex-Member</option>
            </select>
          </label>
        </div>

        <div className="vm-form-note"><UserRound size={14} /> Member ID and Login User ID are not editable in this form.</div>

        {error && <p className="admin-submit-error" role="alert">{error}</p>}
        <div className="vm-actions">
          <button type="button" className="admin-secondary-button" onClick={onCancel} disabled={saving}>Cancel</button>
          <button type="submit" className="admin-primary-button" disabled={saving}>{saving ? "Saving..." : "Save Changes"}</button>
        </div>
      </section>
    </form>
  );
}

export default function ViewMembers({ onBack }) {
  const [groups, setGroups] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(null); // accountId
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  const loadDirectory = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/admin/members/directory");
      setGroups(data.groups || {});
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to load members.");
    } finally {
      setLoading(false);
    }
  };

  const loadDetail = async (accountId) => {
    setSelectedId(accountId);
    setEditing(false);
    setNotice("");
    setDetailLoading(true);
    setDetailError("");
    try {
      const data = await apiRequest(`/api/admin/members/${accountId}`);
      setDetail(data.member || null);
    } catch (err) {
      setDetail(null);
      setDetailError(err?.data?.message || err.message || "Unable to load member details.");
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => { loadDirectory(); }, []);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const source = groups || {};
    const out = {};
    for (const g of GROUPS) {
      const list = Array.isArray(source[g.key]) ? source[g.key] : [];
      out[g.key] = !q ? list : list.filter((m) => {
        const hay = [m.name, m.memberId, m.account?.loginId, m.block, m.room, m.phone].filter(Boolean).join(" ").toLowerCase();
        return hay.includes(q);
      });
    }
    return out;
  }, [groups, query]);

  const totalShown = useMemo(() => GROUPS.reduce((n, g) => n + (filteredGroups[g.key]?.length || 0), 0), [filteredGroups]);

  const handleSaved = (member) => {
    setDetail(member);
    setEditing(false);
    setNotice("Member information updated successfully.");
    // Refresh directory in background so grouping stays accurate.
    loadDirectory();
  };

  return (
    <motion.section className="admin-form-page" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.3 }}>
      <header className="admin-form-heading">
        <button type="button" className="admin-back-button" onClick={selectedId ? () => { setSelectedId(null); setDetail(null); setDetailError(""); setEditing(false); setNotice(""); } : onBack}>
          <ArrowLeft size={17} />
          {selectedId ? "View Members" : "Admin"}
        </button>
        <span className="admin-eyebrow">MEMBER MANAGEMENT</span>
        <div className="vm-title-row">
          <div className="vm-title-copy">
            <h2>{selectedId ? "Member Details" : "View Members"}</h2>
            <p>{selectedId ? "View and update member profile information." : "Browse members by role, block, and status."}</p>
          </div>
          {selectedId && (
            <button type="button" className="vm-edit-inline vm-edit-inline--title" onClick={() => setEditing(true)} aria-label="Edit member">
              <PencilLine size={15} />
              <span>Edit</span>
            </button>
          )}
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        {!selectedId ? (
          <motion.div key="directory" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            <div className="vm-directory">
              <div className="vm-toolbar">
                <label className="vm-search">
                  <Search size={16} />
                  <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, member ID, login ID..." />
                  {query && <button type="button" className="vm-clear" onClick={() => setQuery("")} aria-label="Clear search"><X size={15} /></button>}
                </label>
                <button type="button" className="admin-secondary-button vm-refresh" onClick={loadDirectory} disabled={loading}>
                  <RefreshCw size={15} className={loading ? "vm-spin" : ""} />
                  Refresh
                </button>
              </div>

              {loading && <div className="vm-state">Loading members...</div>}
              {!loading && error && (
                <div className="vm-state vm-state-error">
                  <p>{error}</p>
                  <button type="button" className="admin-primary-button" onClick={loadDirectory}>Retry</button>
                </div>
              )}
              {!loading && !error && totalShown === 0 && (
                <div className="vm-state"><p>No members found.</p></div>
              )}

              {!loading && !error && GROUPS.map((group) => {
                const list = filteredGroups[group.key] || [];
                return (
                  <section className="vm-group" key={group.key}>
                    <div className="vm-group-head">
                          <div>
                            <h3>{group.label}</h3>
                            <p>{group.hint}</p>
                          </div>
                          <span className="vm-count">{list.length}</span>
                    </div>
                    {list.length === 0 ? (
                          <div className="vm-empty">No members in this group.</div>
                    ) : (
                          <div className="vm-list">
                            {list.map((member) => (
                              <button
                                type="button"
                                className={`vm-row vm-row--${group.key}`}
                                key={member.accountId || member.memberId}
                                onClick={() => member.accountId && loadDetail(member.accountId)}
                                disabled={!member.accountId}
                              >
                                <Avatar name={member.name} src={member.profileImage} />
                                <div className="vm-row-main">
                                  <strong>{member.name || "Unnamed member"}</strong>
                                  <span>{member.memberId || "No Member ID"}{member.block ? ` · Block ${member.block}` : ""}{member.room ? ` · Room ${member.room}` : ""}</span>
                                </div>
                                <span className={`vm-pill ${member.status === "ex_member" ? "is-ex" : ""}`}>{statusLabel(member.status)}</span>
                                <ChevronRight size={18} className="vm-row-arrow" />
                              </button>
                            ))}
                          </div>
                    )}
                  </section>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <motion.div key={selectedId} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
            {detailLoading && <div className="vm-state">Loading member details...</div>}
            {!detailLoading && detailError && (
              <div className="vm-state vm-state-error">
                <p>{detailError}</p>
                <button type="button" className="admin-primary-button" onClick={() => loadDetail(selectedId)}>Retry</button>
              </div>
            )}

            {!detailLoading && !detailError && detail && !editing && (
              <div className={styles.profileDetailsWrap}>
                <div className={styles.profileHeroCard}>
                  <div className={styles.profileHeroCover}>
                    {resolveImageUrl(detail.coverImage) ? (
                      <img src={resolveImageUrl(detail.coverImage)} alt="Cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />
                    ) : (
                      <div className={styles.profileHeroCoverFallback} aria-hidden="true" />
                    )}
                  </div>
                  <div className={styles.profileHeroBody}>
                    <div className={styles.profileHeroAvatar}>
                      <img
                        src={resolveImageUrl(detail.profileImage) || defaultProfileImage}
                        alt="Profile"
                        onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = defaultProfileImage; }}
                      />
                    </div>
                    <div className={styles.profileHeroText}>
                      <strong className={styles.profileHeroName} title={detail.name || "Member"}>
                        {detail.name || "Member"}
                      </strong>
                      <span className={styles.profileHeroMeta}>
                        {detail.memberId ? `${detail.memberId} · ` : ""}
                        {detail.block ? `Block ${detail.block}` : "Block not set"}
                      </span>
                    </div>
                  </div>
                </div>

                {notice && <div className="vm-notice" role="status">{notice}</div>}

                <section className={styles.infoSection}>
                  <h3>PERSONAL INFORMATION</h3>
                  <div className={styles.infoList}>
                    <InfoRow label="Full Name" value={detail.name} icon={UserRound} />
                    <InfoRow label="Member ID" value={detail.memberId} icon={BadgeCheck} />
                    <InfoRow label="Login User ID" value={detail.account?.loginId} icon={BadgeCheck} />
                    <InfoRow label="Personal Phone Number" value={detail.phone} icon={Phone} />
                    <InfoRow label="Blood Group" value={detail.bloodGroup} icon={Droplet} />
                  </div>
                </section>

                <section className={styles.infoSection}>
                  <h3>PARENT / GUARDIAN</h3>
                  <div className={styles.infoList}>
                    <InfoRow label="Father's Name" value={detail.fatherName} icon={UserRound} />
                    <InfoRow label="Father's Phone Number" value={detail.fatherPhone} icon={Phone} />
                    <InfoRow label="Mother's Name" value={detail.motherName} icon={UserRound} />
                    <InfoRow label="Mother's Phone Number" value={detail.motherPhone} icon={Phone} />
                    <InfoRow label="Additional Parent Phone Number" value={detail.additionalParentPhone} icon={Phone} />
                  </div>
                </section>

                <section className={styles.infoSection}>
                  <h3>HOSTEL INFORMATION</h3>
                  <div className={styles.infoList}>
                    <InfoRow label="Block" value={detail.block ? `Block ${detail.block}` : ""} icon={Home} />
                    <InfoRow label="Room Number" value={detail.room} icon={Home} />
                    <InfoRow label="Monthly Rent" value={typeof detail.monthlyRent === "number" ? `BDT ${detail.monthlyRent.toLocaleString("en-US")}` : ""} icon={Wallet} />
                    <InfoRow label="Rent Payment Type" value={rentType(detail.block)} icon={BadgeCheck} />
                    <InfoRow label="Account Status" value={statusLabel(detail.status)} icon={BadgeCheck} />
                    <InfoRow label="Joined Date" value={formatDate(detail.joinedAt)} icon={CalendarDays} />
                  </div>
                  <p className="vm-form-note"><UserRound size={14} /> Login User ID is read-only for admins. Members can change their own Login User ID from Password &amp; Security.</p>
                </section>
              </div>
            )}

            {!detailLoading && !detailError && detail && editing && (
              <EditForm member={detail} onCancel={() => setEditing(false)} onSaved={handleSaved} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
