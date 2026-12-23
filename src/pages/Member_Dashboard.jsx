import { useEffect, useState, useCallback, useRef } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";

import {
  Utensils,
  Wallet,
  Home,
  Info,
  Settings,
  BriefcaseBusiness,
  ShieldCheck,
} from "lucide-react";

import Meals from "./Meals";
import SettingsPage from "./Settings";
import Profile from "./Profile";
import TodayMealInformation from "./meals/TodayMealInformation";
import TurnMealOff from "./meals/TurnMealOff";
import TurnMealOn from "./meals/TurnMealOn";
import AddGuestMeal from "./meals/AddGuestMeal";
import ChangeMealRequest from "./meals/ChangeMealRequest";
import MealHistory from "./meals/MealHistory";
import DashboardLayout from "../components/layout/DashboardLayout";
import RecordCards from "../components/dashboard/RecordCards";
import ConsumptionChart from "../components/dashboard/ConsumptionChart";
import PastMonthsButton from "../components/dashboard/PastMonthsButton";
import UnderDevelopment from "../components/common/UnderDevelopment";
import ManagerHome from "./manager/ManagerHome";
import ManagerManagement from "./manager/ManagerManagement";
import ManagerMealManagement from "./manager/ManagerMealManagement";
import ManagerCheckIns from "./manager/ManagerCheckIns";
import ManagerMealBalance from "./manager/ManagerMealBalance";
import ManagerMealExpenses from "./manager/ManagerMealExpenses";
import ManagerCreditPayments from "./manager/ManagerCreditPayments";
import ManagerRiceManagement from "./manager/ManagerRiceManagement";
import NextMonthBilling from "./manager/NextMonthBilling";
import MonthlyBasicOverview from "./manager/MonthlyBasicOverview";
import AdminSection from "./admin/AdminSection";
import AddMember from "./admin/AddMember";
import ViewMembers from "./admin/ViewMembers";
import AdminManagerManagement from "./admin/ManagerManagement";
import InformationHome from "./information/InformationHome";
import AllMembersDirectory from "./information/AllMembersDirectory";
import MealMarketInformation from "./information/MealMarketInformation";
import PublishedMonthlyBasicOverview from "./information/MonthlyBasicOverview";

import "../css/Member_Dashboard.css";
import profileImage from "../assets/profile.png";
import { apiRequest, clearToken, getToken } from "../api/client";

// Member navigation is unchanged. Manager takes the old Meals slot and Settings
// returns to its original position.
const MEMBER_NAVIGATION = [
  { id: "meals", icon: Utensils, label: "Meals" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "settings", icon: Settings, label: "Settings" }
];

const MANAGER_NAVIGATION = [
  { id: "manager", icon: BriefcaseBusiness, label: "Manager" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "settings", icon: Settings, label: "Settings" }
];

// Admin has five items. Settings lives inside the Admin section, and the
// Profile route stays available directly without a separate bottom-nav item.
const getAdminNavigation = (hasManagerResponsibilities) => [
  hasManagerResponsibilities
    ? { id: "manager", icon: BriefcaseBusiness, label: "Manager" }
    : { id: "meals", icon: Utensils, label: "Meals" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "admin", icon: ShieldCheck, label: "Admin" }
];

const MEAL_ACTIONS = {
  today: TodayMealInformation,
  off: TurnMealOff,
  on: TurnMealOn,
  guest: AddGuestMeal,
  change: ChangeMealRequest,
  history: MealHistory,
};

function monthNameFromKey(monthKey) {
  if (!monthKey) return "Current Month";
  const [y, m] = monthKey.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
}

function normalizeProfileImage(value) {
  if (!value || typeof value !== "string") return "";
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return value;
  const apiBase = (import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000" : "")).replace(/\/+$/, "");
  if (!apiBase) return value;
  return `${apiBase}${value.startsWith("/") ? "" : "/"}${value}`;
}

function normalizeProfile(profile) {
  if (!profile) return profile;
  return {
    ...profile,
    profileImage: normalizeProfileImage(profile.profileImage),
    coverImage: normalizeProfileImage(profile.coverImage),
  };
}

// Admin accounts do not have a member/manager dashboard endpoint. Build the
// shared dashboard shell from the authenticated session already verified by
// AdminDashboard.
function buildAdminDashboard(account) {
  const user = account?.user || {};
  return {
    profile: normalizeProfile({
      ...user,
      role: account?.role,
    }),
    currentMonth: {},
    history: [],
    meta: { currentMonth: null },
  };
}

function Dashboard({
  mode = "member",
  basePath = "/dashboard",
  authAccount = null,
  hasManagerResponsibilities = false,
  onProfileUpdated = null
}) {
  const reduceMotion = useReducedMotion();
  const isManager = mode === "manager";
  const isAdmin = mode === "admin";
  const navigation = isAdmin
    ? getAdminNavigation(hasManagerResponsibilities)
    : isManager
      ? MANAGER_NAVIGATION
      : MEMBER_NAVIGATION;
  const apiBase = isManager || (isAdmin && hasManagerResponsibilities)
    ? "/api/manager"
    : isAdmin
      ? "/api/admin"
      : "/api/member";
  const mealInfoApiBase = isAdmin ? "/api/admin" : apiBase;
  const [isScrolled, setIsScrolled] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { section, action } = useParams();

  const requestedSection = section || "home";
  // Profile and legacy settings URLs remain valid for Admin even though they
  // are no longer bottom-navigation items.
  const isAdminUtilitySection = isAdmin && (
    ["profile", "settings"].includes(requestedSection) ||
    (hasManagerResponsibilities && requestedSection === "meal-management")
  );
  const isKnownSection = navigation.some((item) => item.id === requestedSection) || isAdminUtilitySection;
  const activeTab = isKnownSection ? requestedSection : "home";
  const mealAction = activeTab === "meals" ? action : undefined;
  const mealManagementAction = requestedSection === "meal-management" ? action : undefined;
  const isKnownMealAction = mealAction === undefined || Object.prototype.hasOwnProperty.call(MEAL_ACTIONS, mealAction);
  const MealActionComponent = mealAction && isKnownMealAction ? MEAL_ACTIONS[mealAction] : null;

  const params = new URLSearchParams(location.search);
  const isDemoPreview = !isManager && !isAdmin && import.meta.env.DEV && params.get("preview") === "demo";
  const hasAccess = isDemoPreview || Boolean(dashboard);
  const currentToken = getToken();
  const sessionKey = isDemoPreview
    ? "demo-preview"
    : currentToken
      ? `${isAdmin ? "admin" : isManager ? "manager" : "member"}:${currentToken}`
      : "anon";
  const loadedSessionKeyRef = useRef(null);
  const loadedAdminAccountRef = useRef(null);
  const inFlightSessionKeyRef = useRef(null);
  // Prevents a scroll event from reverting the compact profile while a
  // Home -> section navigation is being committed.
  const suppressHomeScrollSyncRef = useRef(false);
  // Ignores repeated clicks for the same pending destination until the route commits.
  const pendingTargetRef = useRef(null);

  useEffect(() => {
    // Re-enable Home scroll/profile syncing and clear the pending guard once the
    // navigation has rendered.
    suppressHomeScrollSyncRef.current = false;
    pendingTargetRef.current = null;
  }, [location.pathname]);

  const navigateTo = useCallback((path) => {
    navigate({ pathname: path, search: location.search });
  }, [navigate, location.search]);

  const getCompactThreshold = useCallback(() => (window.innerWidth <= 600 ? 190 : 300), []);

  const loadDashboard = useCallback(async ({ force = false } = {}) => {
    // Admin session data was already verified by AdminDashboard; no member or
    // manager dashboard endpoint accepts the admin role.
    if (isAdmin) {
      if (!authAccount) {
        setDashboard(null);
        setUnauthorized(true);
        setLoading(false);
        return;
      }
      if (authAccount.user) {
        if (!force && dashboard && loadedSessionKeyRef.current === sessionKey) return;
        if (!force && inFlightSessionKeyRef.current === sessionKey) return;
        inFlightSessionKeyRef.current = sessionKey;
        setLoading(true);
        setError("");
        setUnauthorized(false);
        try {
          const data = await apiRequest("/api/admin/dashboard");
          setDashboard(data.dashboard
            ? { ...data.dashboard, profile: normalizeProfile(data.dashboard.profile) }
            : data.dashboard);
          loadedSessionKeyRef.current = sessionKey;
        } catch (err) {
          if (err.status === 401) {
            clearToken();
            setDashboard(null);
            setUnauthorized(true);
          } else {
            setError(err.message || "Unable to load admin dashboard");
          }
        } finally {
          if (inFlightSessionKeyRef.current === sessionKey) inFlightSessionKeyRef.current = null;
          setLoading(false);
        }
        return;
      }
      if (loadedSessionKeyRef.current === sessionKey && loadedAdminAccountRef.current === authAccount) return;
      loadedAdminAccountRef.current = authAccount;
      setDashboard(buildAdminDashboard(authAccount));
      setError("");
      setUnauthorized(false);
      setLoading(false);
      loadedSessionKeyRef.current = sessionKey;
      return;
    }

    // Avoid duplicate fetches when Dashboard stays mounted across /dashboard/* navigations.
    if (!force && dashboard && loadedSessionKeyRef.current === sessionKey) return;
    if (!force && inFlightSessionKeyRef.current === sessionKey) return;

    inFlightSessionKeyRef.current = sessionKey;
    setLoading(true);
    setError("");
    setUnauthorized(false);
    try {
      if (isDemoPreview) {
        const data = await apiRequest("/api/dev/demo/member-dashboard", { token: null });
        setDashboard(data.dashboard);
        loadedSessionKeyRef.current = sessionKey;
        return;
      }

      const token = getToken();
      if (!token) {
        setDashboard(null);
        loadedSessionKeyRef.current = null;
        setUnauthorized(true);
        return;
      }

      const data = await apiRequest(`${apiBase}/dashboard`);
      const nextDashboard = data.dashboard
        ? { ...data.dashboard, profile: normalizeProfile(data.dashboard.profile) }
        : data.dashboard;
      setDashboard(nextDashboard);
      loadedSessionKeyRef.current = sessionKey;
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        clearToken();
        setDashboard(null);
        loadedSessionKeyRef.current = null;
        setUnauthorized(true);
      } else {
        setError(err.message || "Unable to load dashboard");
      }
    } finally {
      if (inFlightSessionKeyRef.current === sessionKey) {
        inFlightSessionKeyRef.current = null;
      }
      setLoading(false);
    }
  }, [apiBase, authAccount, isAdmin, isDemoPreview, sessionKey, dashboard]);

  useEffect(() => {
    // If auth identity/preview mode changes while Dashboard remains mounted, clear stale data.
    if (loadedSessionKeyRef.current && loadedSessionKeyRef.current !== sessionKey) {
      setDashboard(null);
      setError("");
      setUnauthorized(false);
      loadedSessionKeyRef.current = null;
    }
  }, [sessionKey]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleProfileUpdated = useCallback((patch = {}) => {
    setDashboard((prev) => prev ? ({ ...prev, profile: { ...prev.profile, ...patch } }) : prev);
    if (typeof onProfileUpdated === "function") {
      onProfileUpdated(patch);
    }
  }, [onProfileUpdated]);

  // Selected navigation item
  const selectedTab = navigation.find(
    (item) => item.id === activeTab
  ) || navigation.find((item) => item.id === "home");

  // Handle dashboard scrolling
  const handleScroll = (event) => {
    if (activeTab !== "home" || suppressHomeScrollSyncRef.current) return;

    const scrollPosition = event.currentTarget.scrollTop;

    const compactThreshold =
      window.innerWidth <= 600 ? 190 : 300;

    const expandThreshold = compactThreshold - 50;

    setIsScrolled((previous) => {
      if (previous) {
        return scrollPosition > expandThreshold;
      }

      return scrollPosition >= compactThreshold;
    });
  };

  // Handle navigation
  const handleNavigation = (id) => {
    const targetPath = `${basePath}/${id}`;

    // Ignore duplicate clicks/requests for the route we are already on or
    // a navigation that is still being committed.
    if (targetPath === location.pathname || pendingTargetRef.current === targetPath) return;
    pendingTargetRef.current = targetPath;

    const container = document.querySelector(".dashboard-scroll");
    const threshold = getCompactThreshold();

    if (id !== "home") {
      // Start the ProfileHeader expanded -> compact transition AND the section
      // content transition in the same render. handleScroll() is suppressed so a
      // resulting scroll event cannot revert the compact state.
      suppressHomeScrollSyncRef.current = true;
      setIsScrolled(true);

      // Destination sections start at the top; this is applied together with the
      // section swap so there is no visible content jump.
      if (container) {
        container.scrollTop = 0;
      }

      navigateTo(targetPath);
      return;
    }

    // Returning to Home: keep the scroll position and sync the profile mode to it.
    if (container) {
      setIsScrolled(container.scrollTop >= threshold);
    } else {
      setIsScrolled(false);
    }
    navigateTo(targetPath);
  };

  const history = (dashboard?.history || []).map((h, idx, arr) => ({
    ...h,
    month: h.label,
    isCurrent: idx === arr.length - 1,
  }));

  const profile = dashboard?.profile || null;
  const currentMonthLabel = monthNameFromKey(dashboard?.meta?.currentMonth);
  // The manager menu lives at <basePath>/manager, so an action there is the menu section.
  const managerAction = activeTab === "manager"
    ? (requestedSection === "manager" ? (action || "menu") : "menu")
    : undefined;
  const isManagerMealBalanceAction = ["meal-balance", "meal-funds", "meal-funds-details"]
    .includes(managerAction);
  const isManagerMealExpensesAction = managerAction === "meal-expenses";
  const isManagerCreditPaymentsAction = managerAction === "credit-payments";
  const isManagerRiceAction = ["rice-management", "rice-collection", "rice-distribution"]
    .includes(managerAction);
  const isNextMonthBillingAction = managerAction === "next-month-billing";
  const isMonthlyBasicOverviewAction = managerAction === "monthly-basic-overview";
  const adminAction = activeTab === "admin"
    ? (requestedSection === "admin" ? (action || "menu") : "menu")
    : undefined;
  const informationAction = activeTab === "information" ? action : undefined;
  const pageKey = mealAction
    ? `meals-${mealAction}`
    : activeTab === "information"
    ? `information-${informationAction || "home"}`
    : activeTab === "manager"
      ? `manager-${managerAction}`
      : activeTab === "meal-management"
        ? `meal-management-${mealManagementAction || "menu"}`
      : activeTab === "admin"
        ? `admin-${adminAction}`
        : activeTab;

  // Keep the old Admin settings URL working after moving Settings into Admin.
  if (isAdmin && section === "settings") {
    return <Navigate to={{ pathname: `${basePath}/admin/settings`, search: location.search }} replace />;
  }
  // Normalize unknown dashboard URLs (preserves query, including dev demo preview).
  if (section && !isKnownSection) {
    return <Navigate to={{ pathname: `${basePath}/home`, search: location.search }} replace />;
  }
  if (activeTab === "meals" && mealAction && !isKnownMealAction) {
    return <Navigate to={{ pathname: `${basePath}/meals`, search: location.search }} replace />;
  }

  return (
    <DashboardLayout
      navigation={navigation}
      activeTab={activeTab}
      onNavigate={handleNavigation}
      profileImage={profile?.profileImage || profileImage}
      profile={profile}
      onScroll={handleScroll}
      isScrolled={isScrolled}
    >

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={pageKey}
          style={{ width: "100%" }}
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: 20 }}
          transition={{ duration: reduceMotion ? 0.12 : 0.24, ease: "easeOut" }}
        >
        {loading ? (
          <motion.section
            key="dashboard-loading"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            <div style={{ padding: 24, margin: "20px 6%", background: "var(--dash-surface, #fff)", borderRadius: 16, border: "1px solid var(--dash-border, #e8efe9)" }}>
              <p style={{ color: "var(--dash-text-muted, #5f7267)" }}>Loading dashboard...</p>
            </div>
          </motion.section>
        ) : unauthorized ? (
          <motion.section
            key="dashboard-unauthorized"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            <div style={{ padding: 24, margin: "20px 6%", background: "var(--dash-surface, #fff)", borderRadius: 16, border: "1px solid var(--dash-status-error-border, #f0d6d6)" }}>
              <h3 style={{ marginBottom: 8, color: "var(--dash-status-error-text, #8a2a2a)" }}>Sign in required</h3>
              <p style={{ color: "var(--dash-text-soft, #6b5b5b)", marginBottom: 12 }}>
                {isDemoPreview
                  ? "Demo preview is unavailable. Run the demo seed script and use the dev preview."
                  : `Please log in to view your ${isAdmin ? "admin" : isManager ? "manager" : "member"} dashboard.`}
              </p>
              <button onClick={() => navigateTo("/login")} style={{ padding: "10px 14px", borderRadius: 10, border: "none", background: "var(--dash-primary, #217c45)", color: "#fff", cursor: "pointer" }}>
                Go to Login
              </button>
            </div>
          </motion.section>
        ) : error ? (
          <motion.section
            key="dashboard-error"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            <div style={{ padding: 24, margin: "20px 6%", background: "var(--dash-surface, #fff)", borderRadius: 16, border: "1px solid var(--dash-status-error-border, #f0d6d6)" }}>
              <h3 style={{ marginBottom: 8, color: "var(--dash-status-error-text, #8a2a2a)" }}>Could not load dashboard</h3>
              <p style={{ color: "var(--dash-text-soft, #6b5b5b)", marginBottom: 12 }}>{error}</p>
              <button onClick={() => loadDashboard({ force: true })} style={{ padding: "10px 14px", borderRadius: 10, border: "none", background: "var(--dash-primary, #217c45)", color: "#fff", cursor: "pointer" }}>
                Retry
              </button>
            </div>
          </motion.section>
        ) : !hasAccess ? (
          <motion.section
            key="dashboard-no-access"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            <div style={{ padding: 24, margin: "20px 6%", background: "var(--dash-surface, #fff)", borderRadius: 16, border: "1px solid var(--dash-status-error-border, #f0d6d6)" }}>
              <h3 style={{ marginBottom: 8, color: "var(--dash-status-error-text, #8a2a2a)" }}>Sign in required</h3>
              <p style={{ color: "var(--dash-text-soft, #6b5b5b)", marginBottom: 12 }}>
                Please log in to view your {isAdmin ? "admin" : isManager ? "manager" : "member"} dashboard.
              </p>
              <button onClick={() => navigateTo("/login")} style={{ padding: "10px 14px", borderRadius: 10, border: "none", background: "var(--dash-primary, #217c45)", color: "#fff", cursor: "pointer" }}>
                Go to Login
              </button>
            </div>
          </motion.section>
        ) : activeTab === "home" ? (

          <motion.section
            key="home"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            {isDemoPreview && (
              <div style={{ margin: "16px 6% 0", padding: "10px 14px", borderRadius: 12, background: "var(--dash-status-warning-bg, #fff8e6)", border: "1px solid var(--dash-status-warning-border, #ecdca8)", color: "var(--dash-status-warning-text, #7a5a00)", fontSize: 12 }}>
                Demo preview mode (development only). Showing isolated demo data.
              </div>
            )}
            <RecordCards currentMonth={dashboard.currentMonth} monthLabel={currentMonthLabel} />

            <ConsumptionChart monthlyData={history} />

            <PastMonthsButton
              onClick={() => {
                const el = document.querySelector(`.${"dashboard-scroll"}`);
                if (el) el.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
            <p style={{ margin: "0 6% 20px", color: "var(--dash-text-muted, #7f9187)", fontSize: 12 }}>
              Showing the last 6 months. Missing records are shown as "Not recorded" (not zero).
            </p>

            <div className="dashboard-bottom-space"></div>

          </motion.section>

        ) : activeTab === "meals" ? (
          mealAction ? (
            <MealActionComponent
              key={pageKey}
              onBack={() => navigateTo(`${basePath}/meals`)}
              isDemoPreview={isDemoPreview}
              apiBase={MealActionComponent === TodayMealInformation ? mealInfoApiBase : apiBase}
            />
          ) : (
            <Meals
              key="meals"
              onNavigate={(mealId) => navigateTo(`${basePath}/meals/${mealId}`)}
            />
          )
        ) : activeTab === "balance" ? (
          <UnderDevelopment
            key="balance"
            title="Balance"
            Icon={Wallet}
            onBack={() => handleNavigation("home")}
          />
        ) : activeTab === "information" ? (
          informationAction === "monthly-basic-overview" ? (
            <PublishedMonthlyBasicOverview
              key="information-monthly-basic"
              onBack={() => navigateTo(`${basePath}/information`)}
            />
          ) : informationAction === "meal-market-information" ? (
            <MealMarketInformation
              key="information-meal-market"
              onBack={() => navigateTo(`${basePath}/information`)}
            />
          ) : informationAction === "all-members" ? (
            <AllMembersDirectory
              key="information-all-members"
              onBack={() => navigateTo(`${basePath}/information`)}
            />
          ) : (
            <InformationHome
              key="information-home"
              onOpenAllMembers={() => navigateTo(`${basePath}/information/all-members`)}
              onOpenMealMarketInformation={() => navigateTo(
                `${basePath}/information/meal-market-information`
              )}
              onOpenMonthlyBasicOverview={() => navigateTo(
                `${basePath}/information/monthly-basic-overview`
              )}
            />
          )
        ) : activeTab === "manager" ? (
          isMonthlyBasicOverviewAction ? (
            <MonthlyBasicOverview
              key={pageKey}
              apiBase={apiBase}
              onBack={() => navigateTo(`${basePath}/manager`)}
            />
          ) : isNextMonthBillingAction ? (
            <NextMonthBilling
              key={pageKey}
              apiBase={apiBase}
              preparedBy={profile?.name}
              onBack={() => navigateTo(`${basePath}/manager`)}
            />
          ) : isManagerRiceAction ? (
            <ManagerRiceManagement
              key={pageKey}
              view={managerAction}
              block={params.get("block") || ""}
              apiBase={apiBase}
              sectionBasePath={`${basePath}/manager`}
              onNavigate={navigateTo}
              onBack={() => navigateTo(`${basePath}/manager`)}
            />
          ) : isManagerCreditPaymentsAction ? (
            <ManagerCreditPayments
              key={pageKey}
              apiBase={apiBase}
              onBack={() => navigateTo(`${basePath}/manager`)}
            />
          ) : isManagerMealExpensesAction ? (
            <ManagerMealExpenses
              key={pageKey}
              apiBase={apiBase}
              onBack={() => navigateTo(`${basePath}/manager`)}
            />
          ) : isManagerMealBalanceAction ? (
            <ManagerMealBalance
              key={pageKey}
              apiBase={apiBase}
              onBack={() => navigateTo(`${basePath}/manager`)}
            />
          ) : isAdmin ? (
            <ManagerManagement
              key={pageKey}
              action={managerAction}
              apiBase={apiBase}
              basePath={basePath}
              onNavigate={navigateTo}
              profile={profile}
              dashboardMeta={dashboard?.meta}
            />
          ) : (
            managerAction === "menu" ? (
              <ManagerHome
                key={pageKey}
                onOpenMealManagement={() => navigateTo(`${basePath}/manager/meal-management`)}
                onOpenCheckIns={() => navigateTo(`${basePath}/manager/check-ins`)}
                onOpenMealBalance={() => navigateTo(`${basePath}/manager/meal-balance`)}
                onOpenRiceManagement={() => navigateTo(`${basePath}/manager/rice-management`)}
                onOpenMealExpenses={() => navigateTo(`${basePath}/manager/meal-expenses`)}
                onOpenCreditPayments={() => navigateTo(`${basePath}/manager/credit-payments`)}
                onOpenNextMonthBilling={() => navigateTo(`${basePath}/manager/next-month-billing`)}
                onOpenMonthlyBasicOverview={() => navigateTo(`${basePath}/manager/monthly-basic-overview`)}
              />
            ) : managerAction === "check-ins" ? (
              <ManagerCheckIns
                key={pageKey}
                onBack={() => navigateTo(`${basePath}/manager`)}
              />
            ) : (
              <ManagerMealManagement
                key={pageKey}
                action={managerAction}
                mealActions={MEAL_ACTIONS}
                apiBase={apiBase}
                personalApiBase={isAdmin ? "/api/admin" : "/api/member"}
                sectionPath={`${basePath}/manager`}
                landingPath={`${basePath}/manager/meal-management`}
                onBack={() => navigateTo(`${basePath}/manager`)}
                onNavigate={navigateTo}
              />
            )
          )
        ) : activeTab === "meal-management" ? (
          <ManagerMealManagement
            key={pageKey}
            action={mealManagementAction}
            mealActions={MEAL_ACTIONS}
            apiBase={apiBase}
            personalApiBase={isAdmin ? "/api/admin" : "/api/member"}
            sectionPath={`${basePath}/meal-management`}
            onNavigate={navigateTo}
          />
        ) : activeTab === "admin" ? (
          adminAction === "add-member" ? (
            <AddMember
              key={pageKey}
              onBack={() => navigateTo(`${basePath}/admin`)}
            />
          ) : adminAction === "view-members" ? (
            <ViewMembers
              key={pageKey}
              onBack={() => navigateTo(`${basePath}/admin`)}
            />
          ) : adminAction === "manager-management" ? (
            <AdminManagerManagement
              key={pageKey}
              onBack={() => navigateTo(`${basePath}/admin`)}
            />
          ) : adminAction === "settings" ? (
            <motion.div
              key="admin-settings"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <SettingsPage
                onBack={() => navigateTo(`${basePath}/admin`)}
                profile={profile}
                isDemoPreview={isDemoPreview}
                onProfileUpdated={handleProfileUpdated}
              />
            </motion.div>
          ) : adminAction === "check-ins" ? (
            <ManagerCheckIns
              key={pageKey}
              onBack={() => navigateTo(`${basePath}/admin`)}
            />
          ) : (
            <AdminSection
              key={pageKey}
              hasManagerResponsibilities={hasManagerResponsibilities}
              onOpenMealManagement={() => navigateTo(`${basePath}/meal-management`)}
              onOpenAddMember={() => navigateTo(`${basePath}/admin/add-member`)}
              onOpenViewMembers={() => navigateTo(`${basePath}/admin/view-members`)}
              onOpenManagerManagement={() => navigateTo(`${basePath}/admin/manager-management`)}
              onOpenManager={() => handleNavigation("manager")}
              onOpenSettings={() => navigateTo(`${basePath}/admin/settings`)}
              onOpenCheckIns={() => navigateTo(`${basePath}/admin/check-ins`)}
            />
          )
        ) : activeTab === "profile" ? (
          <Profile
            key="profile"
            profile={profile}
            isDemoPreview={isDemoPreview}
            onProfileUpdated={handleProfileUpdated}
          />
        ) : activeTab === "settings" ? (
          <SettingsPage
            key="settings"
            profile={profile}
            isDemoPreview={isDemoPreview}
            onProfileUpdated={handleProfileUpdated}
          />
        ) : (
        <UnderDevelopment
          key={activeTab}
          title={selectedTab.label}
          Icon={selectedTab.icon}
          onBack={() => handleNavigation("home")}
        />

        )}
        </motion.div>
      </AnimatePresence>

    </DashboardLayout>
  );
}

export default Dashboard;
