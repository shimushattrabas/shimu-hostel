
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import {
  Utensils,
  Wallet,
  Home,
  Info,
  Settings
} from "lucide-react";

import Meals from "./Meals";
import Information from "./Information";
import Balance from "./Balance";
import SettingsPage from "./Settings";
import DashboardLayout from "../components/layout/DashboardLayout";
import RecordCards from "../components/dashboard/RecordCards";
import ConsumptionChart from "../components/dashboard/ConsumptionChart";
import PastMonthsButton from "../components/dashboard/PastMonthsButton";
import UnderDevelopment from "../components/common/UnderDevelopment";

import "../css/Member_Dashboard.css";
import profileImage from "../assets/profile.png";

// Navigation configuration
const navigation = [
  { id: "meals", icon: Utensils, label: "Meals" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "settings", icon: Settings, label: "Settings" }
];

// Monthly consumption data
const monthlyData = [
  { month: "Jul", meals: 42, rice: 35 },
  { month: "Aug", meals: 48, rice: 39 },
  { month: "Sep", meals: 38, rice: 31 },
  { month: "Oct", meals: 52, rice: 43 },
  { month: "Nov", meals: 45, rice: 37 },
  { month: "Dec", meals: 54, rice: 43 }
];

function Dashboard() {
  const [activeTab, setActiveTab] = useState("home");
  const [isScrolled, setIsScrolled] = useState(false);

  // Selected navigation item
  const selectedTab = navigation.find(
    (item) => item.id === activeTab
  );

  // Handle dashboard scrolling
  const handleScroll = (event) => {
    if (activeTab !== "home") return;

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
    setActiveTab(id);
    setIsScrolled(false);

    const container = document.querySelector(".dashboard-scroll");

    if (container) {
      container.scrollTop = 0;
    }
  };

  return (
    <DashboardLayout
      navigation={navigation}
      activeTab={activeTab}
      onNavigate={handleNavigation}
      profileImage={profileImage}
      onScroll={handleScroll}
      isScrolled={isScrolled}
    >

      <AnimatePresence mode="wait">

        {activeTab === "home" ? (

          <motion.section
            key="home"
            className="member-dashboard"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.35 }}
          >

            <RecordCards />

            <ConsumptionChart monthlyData={monthlyData} />

            <PastMonthsButton
              onClick={() => handleNavigation("balance")}
            />

            <div className="dashboard-bottom-space"></div>

          </motion.section>

        ) : activeTab === "meals" ? (
          <Meals
            key="meals"
            profileImage={profileImage}
          />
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
