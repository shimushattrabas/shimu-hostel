import crypto from "crypto";
import fs from "fs";
import path from "path";
import Account from "../models/Account.js";
import User from "../models/User.js";
import { comparePassword, hashPassword } from "../utils/password.js";
import {
  buildMemberImagePath,
  buildRawGitHubUrl,
  encodeGitHubPath,
  getGitHubUploadConfig,
  getGitHubRepoConfig,
  getMemberImageIdentifier,
  isManagedMemberImagePath,
  resolveStoredImagePath,
} from "../utils/profileImage.js";

const RENT_PAYMENT_TYPE = {
  A: "Postpaid",
  B: "Prepaid",
};

const getRentPaymentType = (block) => RENT_PAYMENT_TYPE[block] || "";

const getImageVersion = (user) => {
  const ts = user?.updatedAt ? new Date(user.updatedAt).getTime() : NaN;
  return Number.isFinite(ts) ? String(ts) : "";
};

const resolveImage = (storedValue, version = "") => resolveStoredImagePath(storedValue, version);

const toPublicProfile = (account) => {
  const user = account.user || null;
  const version = getImageVersion(user);
  const profile = user
    ? {
        memberId: user.memberId || "",
        name: user.name || "",
        phone: user.phone || "",
        parentPhone: user.parentPhone || "",
        fatherName: user.fatherName || "",
        fatherPhone: user.fatherPhone || "",
        motherName: user.motherName || "",
        motherPhone: user.motherPhone || "",
        additionalParentPhone: user.additionalParentPhone || "",
        bloodGroup: user.bloodGroup || "",
        block: user.block || "",
        room: user.room || "",
        monthlyRent: typeof user.monthlyRent === "number" ? user.monthlyRent : null,
        rentPaymentType: getRentPaymentType(user.block),
        joinedAt: user.joinedAt || null,
        status: user.status || "",
        // Return resolved URL for display (cache-busted), plus stored path for debugging/compat.
        profileImage: resolveImage(user.profileImage || "", version),
        coverImage: resolveImage(user.coverImage || "", version),
        profileImagePath: user.profileImage || "",
        coverImagePath: user.coverImage || "",
        isDemo: Boolean(user.isDemo),
      }
    : null;

  return {
    loginId: account.loginId,
    role: account.role,
    managedBlocks: account.managedBlocks || [],
    mustChangePassword: account.mustChangePassword,
    isDemo: Boolean(account.isDemo),
    profile,
  };
};

export const getMyProfile = async (req, res) => {
  try {
    const account = req.account;
    if (!account) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }

    return res.status(200).json({
      success: true,
      account: toPublicProfile(account),
    });
  } catch (error) {
    console.error("Get Profile Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load profile" });
  }
};

export const updateMyThemePreference = async (req, res) => {
  try {
    const { themePreference } = req.body || {};
    if (!["light", "dark", "system"].includes(themePreference)) {
      return res.status(400).json({
        success: false,
        message: "Theme preference must be light, dark, or system.",
      });
    }

    const account = await Account.findById(req.account._id);
    if (!account || !account.isActive) {
      return res.status(401).json({ success: false, message: "Invalid or inactive account" });
    }

    account.themePreference = themePreference;
    await account.save();

    return res.status(200).json({
      success: true,
      themePreference: account.themePreference,
    });
  } catch (error) {
    console.error("Update Theme Preference Error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to save theme preference.",
    });
  }
};

const normalizeLoginId = (value) =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

const isValidLoginId = (value) =>
  typeof value === "string" &&
  value.length >= 3 &&
  value.length <= 40 &&
  /^[a-z0-9._-]+$/.test(value);

export const changeMyPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body || {};

    if (
      typeof currentPassword !== "string" || !currentPassword ||
      typeof newPassword !== "string" || !newPassword ||
      typeof confirmPassword !== "string" || !confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password, new password, and confirmation are required",
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "New password must be at least 8 characters long",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "New password and confirmation do not match",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must be different from the current password",
      });
    }

    const account = await Account.findById(req.account._id).select("+passwordHash");
    if (!account || !account.isActive) {
      return res.status(401).json({ success: false, message: "Invalid or inactive account" });
    }

    const passwordIsCorrect = await comparePassword(currentPassword, account.passwordHash);
    if (!passwordIsCorrect) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }

    account.passwordHash = await hashPassword(newPassword);
    if (account.mustChangePassword) {
      account.mustChangePassword = false;
    }
    await account.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Change Password Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to change password" });
  }
};

export const changeMyLoginId = async (req, res) => {
  try {
    const { currentPassword, newLoginId, confirmLoginId } = req.body || {};

    if (
      typeof currentPassword !== "string" || !currentPassword ||
      typeof newLoginId !== "string" || !newLoginId ||
      typeof confirmLoginId !== "string" || !confirmLoginId
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password, new Login User ID, and confirmation are required",
      });
    }

    const normalizedNew = normalizeLoginId(newLoginId);
    const normalizedConfirm = normalizeLoginId(confirmLoginId);

    if (!isValidLoginId(normalizedNew)) {
      return res.status(400).json({
        success: false,
        message: "Login User ID must be 3-40 characters and use only letters, numbers, dot, underscore, or hyphen.",
      });
    }

    if (normalizedNew !== normalizedConfirm) {
      return res.status(400).json({
        success: false,
        message: "New Login User ID and confirmation do not match",
      });
    }

    const account = await Account.findById(req.account._id).select("+passwordHash");
    if (!account || !account.isActive) {
      return res.status(401).json({ success: false, message: "Invalid or inactive account" });
    }

    if (account.loginId === normalizedNew) {
      return res.status(400).json({
        success: false,
        message: "New Login User ID must be different from your current Login User ID",
      });
    }

    const passwordIsCorrect = await comparePassword(currentPassword, account.passwordHash);
    if (!passwordIsCorrect) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }

    const existing = await Account.findOne({ loginId: normalizedNew, _id: { $ne: account._id } }).select("_id");
    if (existing) {
      return res.status(409).json({
        success: false,
        message: "This Login User ID is already in use",
      });
    }

    account.loginId = normalizedNew;
    await account.save();

    return res.status(200).json({
      success: true,
      message: "Login User ID changed successfully. Please use your new Login User ID next time you sign in.",
      account: {
        loginId: account.loginId,
      },
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This Login User ID is already in use",
      });
    }
    console.error("Change Login ID Error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to change Login User ID" });
  }
};

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_IMAGE_TYPES = {
  "image/jpeg": { ext: "jpg", mime: "image/jpeg" },
  "image/png": { ext: "png", mime: "image/png" },
  "image/webp": { ext: "webp", mime: "image/webp" },
};

const parseDataImage = (dataUrl) => {
  if (typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const typeInfo = ALLOWED_IMAGE_TYPES[mime];
  if (!typeInfo) return null;
  const base64 = match[2].replace(/\s/g, "");
  let buffer;
  try {
    buffer = Buffer.from(base64, "base64");
  } catch {
    return null;
  }
  if (!buffer || buffer.length === 0) return null;
  return { mime: typeInfo.mime, ext: typeInfo.ext, buffer };
};

const githubRequest = async ({ token, method, url, body }) => {
  const response = await fetch(url, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "shimu-hostel-profile-upload",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { response, data, text };
};

const getGitHubContentSha = async ({ config, filePath }) => {
  const apiUrl = `https://api.github.com/repos/${config.owner}/${config.repoName}/contents/${encodeGitHubPath(filePath)}?ref=${encodeURIComponent(config.branch)}`;
  const result = await githubRequest({ token: config.token, method: "GET", url: apiUrl });
  if (result.response.status === 200 && result.data?.sha) {
    return { sha: result.data.sha, exists: true };
  }
  if (result.response.status === 404) {
    return { sha: null, exists: false };
  }
  const message = result.data?.message || "Unable to access image storage.";
  const error = new Error(`GitHub lookup failed: ${message}`);
  error.statusCode = 502;
  throw error;
};

const putGitHubFile = async ({ config, filePath, buffer, message, sha }) => {
  const apiUrl = `https://api.github.com/repos/${config.owner}/${config.repoName}/contents/${encodeGitHubPath(filePath)}`;
  const body = {
    message,
    content: buffer.toString("base64"),
    branch: config.branch,
    ...(sha ? { sha } : {}),
  };
  return githubRequest({ token: config.token, method: "PUT", url: apiUrl, body });
};

const deleteGitHubFile = async ({ config, filePath, message, sha }) => {
  const apiUrl = `https://api.github.com/repos/${config.owner}/${config.repoName}/contents/${encodeGitHubPath(filePath)}`;
  return githubRequest({
    token: config.token,
    method: "DELETE",
    url: apiUrl,
    body: { message, sha, branch: config.branch },
  });
};

const getMissingGitHubConfigMessage = () => {
  const repoConfig = getGitHubRepoConfig();
  const token = process.env.GITHUB_IMAGE_TOKEN;
  const missing = [];
  if (!process.env.GITHUB_IMAGE_REPO) missing.push("GITHUB_IMAGE_REPO (owner/repo)");
  if (!token) missing.push("GITHUB_IMAGE_TOKEN");
  if (process.env.GITHUB_IMAGE_REPO && !repoConfig) missing.push("GITHUB_IMAGE_REPO must be in 'owner/repo' format");
  if (missing.length === 0) return "Image storage is not configured on the server.";
  return `Image storage is not configured on the server. Missing/invalid: ${missing.join(", ")}.`;
};

const uploadImageToGitHub = async ({ account, kind, parsed, previousPath = "" }) => {
  const config = getGitHubUploadConfig();
  if (!config) {
    const error = new Error(getMissingGitHubConfigMessage());
    error.statusCode = 503;
    throw error;
  }

  // Versioned deterministic filename per member+kind. New upload gets a fresh path so
  // GitHub raw/CDN/browser cannot serve stale bytes for the old URL.
  const identifier = getMemberImageIdentifier(account);
  const contentHash = crypto.createHash("sha256").update(parsed.buffer).digest("hex").slice(0, 8);
  const version = `${Date.now().toString(36)}-${contentHash}`;
  const filePath = buildMemberImagePath({ account, kind, ext: parsed.ext, version });
  const message = `Update ${kind} photo for ${identifier}`;

  // Safety: do not overwrite an unrelated existing file path.
  const existingTarget = await getGitHubContentSha({ config, filePath });
  if (existingTarget.exists) {
    const error = new Error("A conflicting image file already exists. Please try again.");
    error.statusCode = 409;
    throw error;
  }

  const putResult = await putGitHubFile({ config, filePath, buffer: parsed.buffer, message, sha: null });
  if (!putResult.response.ok) {
    const ghMessage = putResult.data?.message || `HTTP ${putResult.response.status}`;
    const details = [];
    if (putResult.response.status === 401 || putResult.response.status === 403) {
      details.push("Check GITHUB_IMAGE_TOKEN permissions and repository access.");
    }
    if (putResult.response.status === 404) {
      details.push("Check GITHUB_IMAGE_REPO (owner/repo) and GITHUB_IMAGE_BRANCH.");
    }
    const suffix = details.length ? ` ${details.join(" ")}` : "";
    const error = new Error(`GitHub upload failed: ${ghMessage}.${suffix}`.trim());
    error.statusCode = 502;
    throw error;
  }

  // Confirm GitHub accepted and returned content path.
  const contentPath = putResult.data?.content?.path || filePath;
  const commitSha = putResult.data?.commit?.sha || putResult.data?.content?.sha || "";
  if (!putResult.data?.content && !putResult.data?.commit) {
    const error = new Error("GitHub upload did not return a confirmation.");
    error.statusCode = 502;
    throw error;
  }

  return {
    // Store repo-relative path in DB (not full URL).
    storedPath: contentPath,
    // Return a usable URL for immediate display.
    displayUrl: buildRawGitHubUrl({
      owner: config.owner,
      repoName: config.repoName,
      branch: config.branch,
      filePath: contentPath,
    }),
    storage: "github",
    commitSha,
    previousPath,
  };
};

const cleanupOldGitHubImage = async ({ account, kind, previousPath, nextPath }) => {
  const config = getGitHubUploadConfig();
  if (!config || !previousPath || previousPath === nextPath) return { cleaned: false };
  if (!isManagedMemberImagePath(previousPath, { kind, account })) return { cleaned: false, skipped: true };

  try {
    const existing = await getGitHubContentSha({ config, filePath: previousPath });
    if (!existing.exists || !existing.sha) return { cleaned: false, missing: true };
    const identifier = getMemberImageIdentifier(account);
    const result = await deleteGitHubFile({
      config,
      filePath: previousPath,
      message: `Remove previous ${kind} photo for ${identifier}`,
      sha: existing.sha,
    });
    if (!result.response.ok && result.response.status !== 404) {
      return { cleaned: false, error: result.data?.message || `HTTP ${result.response.status}` };
    }
    return { cleaned: result.response.ok };
  } catch (error) {
    return { cleaned: false, error: error.message };
  }
};

const saveImageLocally = async ({ account, kind, parsed, previousPath = "" }) => {
  // Local/dev fallback (no GitHub token). Stores under backend/uploads and serves via /uploads.
  // We still persist a repo-relative-style path so DB shape is consistent.
  const identifier = getMemberImageIdentifier(account);
  const folder = path.resolve(process.cwd(), "uploads", "profiles", kind === "cover" ? "cover-photos" : "profile-photos");
  await fs.promises.mkdir(folder, { recursive: true });
  const contentHash = crypto.createHash("sha256").update(parsed.buffer).digest("hex").slice(0, 8);
  const version = `${Date.now().toString(36)}-${contentHash}`;
  const fileName = `${identifier}-${version}.${parsed.ext}`;
  const filePath = path.join(folder, fileName);
  await fs.promises.writeFile(filePath, parsed.buffer);

  const storedPath = `uploads/profiles/${kind === "cover" ? "cover-photos" : "profile-photos"}/${fileName}`;

  // Best-effort cleanup of previous local file only for this same member+kind.
  if (previousPath && previousPath !== storedPath && isManagedMemberImagePath(previousPath, { kind, account })) {
    const prevAbs = path.resolve(process.cwd(), previousPath.replace(/^\/+/, ""));
    const uploadsRoot = path.resolve(process.cwd(), "uploads", "profiles");
    if (prevAbs.startsWith(uploadsRoot)) {
      try { await fs.promises.unlink(prevAbs); } catch { /* ignore */ }
    }
  }

  return {
    storedPath,
    displayUrl: `/${storedPath}`,
    storage: "local",
    commitSha: "",
    previousPath,
  };
};

export const uploadMyProfileImage = async (req, res) => {
  try {
    const account = req.account;
    if (!account || !account.user) {
      return res.status(400).json({ success: false, message: "A linked member profile is required." });
    }

    const { kind, imageData } = req.body || {};
    if (kind !== "profile" && kind !== "cover") {
      return res.status(400).json({ success: false, message: "Image kind must be 'profile' or 'cover'." });
    }

    const parsed = parseDataImage(imageData);
    if (!parsed) {
      return res.status(400).json({
        success: false,
        message: "A valid PNG, JPG, or WEBP image is required.",
      });
    }

    if (parsed.buffer.length > MAX_IMAGE_BYTES) {
      return res.status(400).json({
        success: false,
        message: "Image is too large. Please use an image up to 2 MB.",
      });
    }

    // Ensure we use the authenticated account's linked member identity only.
    const user = await User.findById(account.user._id || account.user);
    if (!user) {
      return res.status(404).json({ success: false, message: "Member profile not found." });
    }
    // Attach user memberId for deterministic naming (prefer memberId over account id).
    const accountForPath = { ...account.toObject?.() ? account.toObject() : account, user };

    const previousPath = kind === "profile" ? (user.profileImage || "") : (user.coverImage || "");

    const githubConfig = getGitHubUploadConfig();
    let stored;
    if (githubConfig) {
      stored = await uploadImageToGitHub({ account: accountForPath, kind, parsed, previousPath });
    } else {
      const allowLocalFallback = process.env.NODE_ENV !== "production" && process.env.ALLOW_LOCAL_IMAGE_FALLBACK === "true";
      if (!allowLocalFallback) {
        return res.status(503).json({
          success: false,
          message: getMissingGitHubConfigMessage() + " GitHub storage is required for profile image uploads.",
        });
      }
      stored = await saveImageLocally({ account: accountForPath, kind, parsed, previousPath });
    }

    // Update only the authenticated user's own linked profile, and only after storage success.
    if (kind === "profile") {
      user.profileImage = stored.storedPath;
    } else {
      user.coverImage = stored.storedPath;
    }
    await user.save();

    let cleanup = { cleaned: false };
    if (githubConfig && previousPath && previousPath !== stored.storedPath) {
      cleanup = await cleanupOldGitHubImage({
        account: accountForPath,
        kind,
        previousPath,
        nextPath: stored.storedPath,
      });
    }

    const version = user?.updatedAt ? String(new Date(user.updatedAt).getTime()) : String(Date.now());
    return res.status(200).json({
      success: true,
      message: `${kind === "profile" ? "Profile photo" : "Cover photo"} updated successfully.`,
      image: {
        kind,
        // Stored repo-relative path (DB value).
        path: stored.storedPath,
        // Usable URL for immediate frontend display.
        url: stored.displayUrl,
        storage: stored.storage,
        previousPath: previousPath || "",
        previousCleanup: cleanup,
      },
      // Reported separately from the successful upload so a cleanup failure
      // never turns a confirmed image save into a failed request.
      cleanup,
      profile: {
        profileImage: resolveImage(user.profileImage || "", version),
        coverImage: resolveImage(user.coverImage || "", version),
        profileImagePath: user.profileImage || "",
        coverImagePath: user.coverImage || "",
      },
    });
  } catch (error) {
    console.error("Upload Profile Image Error:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to upload image." : error.message,
    });
  }
};
