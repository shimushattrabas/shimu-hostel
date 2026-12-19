export const getDashboardPathForAccount = (account) => {
  if (account?.role === "admin") return "/admin";
  if (account?.role === "manager") return "/manager";
  if (account?.role === "member") return "/dashboard";
  return null;
};
