import { useEffect, useState, useCallback, useRef } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";

import {
  Utensils,
  Wallet,
  Home,
  Info,
  Settings,
  BriefcaseBusiness
} from "lucide-react";

import Meals from "./Meals";
import Information from "./Information";
import Balance from "./Balance";
import SettingsPage from "./Settings";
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
import ManagerManagement from "./manager/ManagerManagement";

import "../css/Member_Dashboard.css";
import profileImage from "../assets/profile.png";
import { apiRequest, clearToken, getToken } from "../api/client";

// Navigation configuration. Manager replaces Settings in the main navigation;
// its Settings entry lives in the expanded profile instead.
const MEMBER_NAVIGATION = [
  { id: "meals", icon: Utensils, label: "Meals" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "settings", icon: Settings, label: "Settings" }
];

const MANAGER_NAVIGATION = [
  { id: "meals", icon: Utensils, label: "Meals" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "manager", icon: BriefcaseBusiness, label: "Manager" }
];

const MANAGER_PROFILE_ACTIONS = [
  { id: "settings", icon: Settings, label: "Settings" }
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

function Dashboard({ mode = "member", basePath = "/dashboard" }) {
  const isManager = mode === "manager";
  const navigation = isManager ? MANAGER_NAVIGATION : MEMBER_NAVIGATION;
  const apiBase = isManager ? "/api/manager" : "/api/member";
  const [isScrolled, setIsScrolled] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthorized, setUnauthorized] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { section, action } = useParams();

  const requestedSection = section || "home";
  const isKnownSection = navigation.some((item) => item.id === requestedSection);
  const activeTab = isKnownSection ? requestedSection : "home";
  const mealAction = activeTab === "meals" ? action : undefined;
  const isKnownMealAction = mealAction === undefined || Object.prototype.hasOwnProperty.call(MEAL_ACTIONS, mealAction);
  const MealActionComponent = mealAction && isKnownMealAction ? MEAL_ACTIONS[mealAction] : null;

  const params = new URLSearchParams(location.search);
  const isDemoPreview = !isManager && import.meta.env.DEV && params.get("preview") === "demo";
  const hasAccess = isDemoPreview || Boolean(dashboard);
  const currentToken = getToken();
  const sessionKey = isDemoPreview
    ? "demo-preview"
    : (currentToken ? `${isManager ? "manager" : "member"}:${currentToken}` : "anon");
  const loadedSessionKeyRef = useRef(null);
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
      setDashboard(data.dashboard);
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
  }, [apiBase, isDemoPreview, sessionKey, dashboard]);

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

  const handleProfileAction = useCallback((id) => {
    if (id === "settings") navigateTo(`${basePath}/settings`);
  }, [basePath, navigateTo]);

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
  // The manager menu lives at /manager/manager, so an action there is the menu section.
  const managerAction = activeTab === "manager"
    ? (requestedSection === "manager" ? (action || "menu") : "menu")
    : undefined;
  const pageKey = mealAction
    ? `meals-${mealAction}`
    : activeTab === "manager"
      ? `manager-${managerAction}`
      : activeTab;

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
      profileActions={isManager ? MANAGER_PROFILE_ACTIONS : []}
      onProfileAction={handleProfileAction}
    >

      <AnimatePresence mode="sync">
        {loading ? (
          <motion.section
            key="dashboard-loading"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >
            <div style={{ padding: 24, margin: "20px 6%", background: "#fff", borderRadius: 16, border: "1px solid var(--dash-border, #e8efe9)" }}>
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
            <div style={{ padding: 24, margin: "20px 6%", background: "#fff", borderRadius: 16, border: "1px solid #f0d6d6" }}>
              <h3 style={{ marginBottom: 8, color: "#8a2a2a" }}>Sign in required</h3>
              <p style={{ color: "#6b5b5b", marginBottom: 12 }}>
                {isDemoPreview
                  ? "Demo preview is unavailable. Run the demo seed script and use the dev preview."
                  : `Please log in to view your ${isManager ? "manager" : "member"} dashboard.`}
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
            <div style={{ padding: 24, margin: "20px 6%", background: "#fff", borderRadius: 16, border: "1px solid #f0d6d6" }}>
              <h3 style={{ marginBottom: 8, color: "#8a2a2a" }}>Could not load dashboard</h3>
              <p style={{ color: "#6b5b5b", marginBottom: 12 }}>{error}</p>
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
            <div style={{ padding: 24, margin: "20px 6%", background: "#fff", borderRadius: 16, border: "1px solid #f0d6d6" }}>
              <h3 style={{ marginBottom: 8, color: "#8a2a2a" }}>Sign in required</h3>
              <p style={{ color: "#6b5b5b", marginBottom: 12 }}>
                Please log in to view your {isManager ? "manager" : "member"} dashboard.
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
              <div style={{ margin: "16px 6% 0", padding: "10px 14px", borderRadius: 12, background: "#fff8e6", border: "1px solid #ecdca8", color: "#7a5a00", fontSize: 12 }}>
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
              apiBase={apiBase}
            />
          ) : (
            <Meals
              key="meals"
              onNavigate={(mealId) => navigateTo(`${basePath}/meals/${mealId}`)}
            />
          )
        ) : activeTab === "balance" ? (
          <Balance key="balance" />
        ) : activeTab === "information" ? (
          <motion.div
            key="information"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
          >
            <Information />
          </motion.div>
        ) : activeTab === "manager" ? (
          <ManagerManagement
            key={pageKey}
            action={managerAction}
            apiBase={apiBase}
            onNavigate={navigateTo}
            profile={profile}
            dashboardMeta={dashboard?.meta}
          />
        ) : activeTab === "settings" ? (
          <SettingsPage key="settings" />
        ) : (
        <UnderDevelopment
          key={activeTab}
          title={selectedTab.label}
          Icon={selectedTab.icon}
          onBack={() => handleNavigation("home")}
        />

        )}

      </AnimatePresence>

    </DashboardLayout>
  );
}

export default Dashboard;
