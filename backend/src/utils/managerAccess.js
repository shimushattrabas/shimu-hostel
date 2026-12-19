export const hasManagerAccess = (account) => Boolean(
  account?.role === "manager" ||
  account?.managerAssignmentStatus === "active" ||
  account?.managerAssignmentStatus === "awaiting_settlement"
);
