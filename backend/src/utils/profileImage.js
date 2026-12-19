const GITHUB_RAW_BASE = "https://raw.githubusercontent.com";

export const PROFILE_IMAGE_KIND = {
  profile: "profile",
  cover: "cover",
};

export const getGitHubRepoConfig = () => {
  // Resolve/display can work without a token for public repos.
  const repo = process.env.GITHUB_IMAGE_REPO; // owner/repo
  const branch = process.env.GITHUB_IMAGE_BRANCH || "main";
  if (!repo) return null;
  const [owner, repoName] = repo.split("/");
  if (!owner || !repoName) return null;
  return { owner, repoName, branch, repo };
};

export const getGitHubUploadConfig = () => {
  const repoConfig = getGitHubRepoConfig();
  const token = process.env.GITHUB_IMAGE_TOKEN;
  if (!repoConfig || !token) return null;
  return { ...repoConfig, token };
};

// Backward-compatible name used by existing code.
export const getGitHubImageConfig = () => getGitHubUploadConfig();

export const getImageFolder = (kind) =>
  kind === "cover"
    ? "uploads/profiles/cover-photos"
    : "uploads/profiles/profile-photos";

export const sanitizeIdentifier = (value) =>
  String(value || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_");

export const getMemberImageIdentifier = (account) => {
  // Prefer stable memberId (human/record identifier). Fallback to account id.
  const memberId = account?.user?.memberId;
  if (memberId) return sanitizeIdentifier(memberId);
  return sanitizeIdentifier(account?._id);
};

export const buildMemberImagePath = ({ account, kind, ext = "jpg", version = "" }) => {
  const id = getMemberImageIdentifier(account);
  const folder = getImageFolder(kind);
  const safeExt = String(ext || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const safeVersion = String(version || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  const fileName = safeVersion ? `${id}-${safeVersion}.${safeExt}` : `${id}.${safeExt}`;
  return `${folder}/${fileName}`;
};

export const isManagedMemberImagePath = (filePath, { kind, account } = {}) => {
  if (!filePath || typeof filePath !== "string") return false;
  const value = filePath.trim();
  const folder = getImageFolder(kind);
  if (!value.startsWith(`${folder}/`)) return false;
  if (!account) return true;
  const id = getMemberImageIdentifier(account);
  const base = `${folder}/${id}`;
  return (
    value === base ||
    value.startsWith(`${base}.`) ||
    value.startsWith(`${base}-`)
  );
};

export const encodeGitHubPath = (filePath) =>
  filePath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");

export const buildRawGitHubUrl = ({ owner, repoName, branch, filePath }) =>
  `${GITHUB_RAW_BASE}/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/${encodeURIComponent(branch)}/${encodeGitHubPath(filePath)}`;

export const isHttpUrl = (value) => typeof value === "string" && /^https?:\/\//i.test(value);

export const resolveStoredImagePath = (storedValue, version = "") => {
  // Backward compatible: keep full URLs and legacy /uploads paths working.
  if (!storedValue || typeof storedValue !== "string") return "";
  const value = storedValue.trim();
  if (!value) return "";
  if (isHttpUrl(value) || value.startsWith("data:")) {
    return withCacheBust(value, version);
  }
  if (value.startsWith("/uploads/")) {
    return withCacheBust(value, version);
  }

  // New format: repository-relative path (e.g. uploads/profiles/profile-photos/SH-1003.jpg)
  const repoConfig = getGitHubRepoConfig();
  if (repoConfig) {
    return withCacheBust(
      buildRawGitHubUrl({
        owner: repoConfig.owner,
        repoName: repoConfig.repoName,
        branch: repoConfig.branch,
        filePath: value,
      }),
      version
    );
  }

  // If repo config is unavailable but a local file exists for this relative path, serve it.
  // (Useful for local/dev fallback; harmless otherwise.)
  if (value.startsWith("uploads/")) {
    return withCacheBust(`/${value}`, version);
  }
  return value;
};

export const withCacheBust = (url, version) => {
  if (!url || typeof url !== "string") return url;
  if (!version) return url;
  const encoded = encodeURIComponent(version);
  const existing = /([?&])v=[^&#]*/.exec(url);
  if (existing) {
    return url.replace(/([?&])v=[^&#]*/, `${existing[1]}v=${encoded}`);
  }
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}v=${encoded}`;
};
