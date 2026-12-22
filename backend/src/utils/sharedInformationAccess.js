const INFORMATION_ROLES = new Set(["member", "manager", "admin"]);

export const ensureSharedInformationAccess = (account) => {
  if (!INFORMATION_ROLES.has(account?.role)) {
    const error = new Error("Member, manager, or admin account required.");
    error.statusCode = 403;
    throw error;
  }

  if (
    account.role !== "admin" &&
    (!account.user || account.user.status !== "active")
  ) {
    const error = new Error("Active member profile required.");
    error.statusCode = 403;
    throw error;
  }
};
