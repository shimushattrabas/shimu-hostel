
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import {
  Utensils,
  Wallet,
  Home,
  Info,
  Settings
} from "lucide-react";

import DashboardLayout from "../components/layout/DashboardLayout";
import ProfileHeader from "../components/profile/ProfileHeader";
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
    const scrollPosition = event.currentTarget.scrollTop;

    setIsScrolled((previous) => {
      if (previous) {
        return scrollPosition > 160;
      }

      return scrollPosition > 240;
    });
  };

  // Handle navigation
  const handleNavigation = (id) => {
    setActiveTab(id);
    setIsScrolled(false);

    const container = document.querySelector(".dashboard-scroll");

    if (container) {
      container.scrollTo({
        top: 0,
        behavior: "smooth"
      });
    }
  };

  return (
    <DashboardLayout
      navigation={navigation}
      activeTab={activeTab}
      onNavigate={handleNavigation}
      profileImage={profileImage}
      onScroll={handleScroll}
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

            <ProfileHeader
              profileImage={profileImage}
              isScrolled={isScrolled}
            />

            <RecordCards />

            <ConsumptionChart monthlyData={monthlyData} />

            <PastMonthsButton
              onClick={() => handleNavigation("balance")}
            />

            <div className="dashboard-bottom-space"></div>

          </motion.section>

        ) : (

          <UnderDevelopment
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
