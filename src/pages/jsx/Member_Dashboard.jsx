
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import {
  Utensils,
  Wallet,
  Home,
  Info,
  Settings,
  ArrowRight,
  CalendarDays,
  TrendingUp,
  ChevronRight,
  Clock
} from "lucide-react";

import "../css/Member_Dashboard.css";
import profileImage from "../../assets/profile.png";

const navigation = [
  { id: "meals", icon: Utensils, label: "Meals" },
  { id: "balance", icon: Wallet, label: "Balance" },
  { id: "home", icon: Home, label: "Home" },
  { id: "information", icon: Info, label: "Information" },
  { id: "settings", icon: Settings, label: "Settings" }
];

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

  const handleScroll = (event) => {
    const scrollPosition = event.currentTarget.scrollTop;

    setIsScrolled((previous) => {
      if (previous) {
        return scrollPosition > 160;
      }

      return scrollPosition > 240;
    });
  };

  const handleNavigation = (id) => {
    setActiveTab(id);
    setIsScrolled(false);

    const container = document.querySelector(".dashboard-scroll");
    if (container) container.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="dashboard-layout">

      {/* Desktop Sidebar */}
      <aside className="desktop-sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-logo">
            <Home size={23} />
          </div>
          <span>Shimu Hostel</span>
        </div>

        <p className="sidebar-caption">MENU</p>

        {navigation.map((item) => {
          const Icon = item.icon;

          return (
            <button
              key={item.id}
              className={`sidebar-link ${activeTab === item.id ? "active" : ""}`}
              onClick={() => handleNavigation(item.id)}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="sidebar-profile">
          <img
            src={profileImage}
            alt="Member profile"
          />
          <div>
            <strong>Muhammad Yeasin Arafat</strong>
            <small>Hostel Member</small>
          </div>
        </div>
      </aside>

      {/* Main Area */}
      <main className="dashboard-main">

        {/* Scrollable Content */}
        <div
          className="dashboard-scroll"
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

                {/* Cover Photo */}
                <div className="profile-cover">
                  <img
                    src="https://images.unsplash.com/photo-1511818966892-d7d671e672a2?w=1400"
                    alt="Hostel cover"
                  />

                  <div className="cover-overlay">
                    <span>SHIMU HOSTEL</span>
                  </div>
                </div>

                {/* Profile Section */}
                <motion.section
                  className={`profile-section ${isScrolled ? "is-scrolled" : ""}`}
                  layout
                  transition={{
                    type: "spring",
                    stiffness: 180,
                    damping: 25
                  }}>

                  <motion.div
                    className="profile-avatar"
                    layout >
                    <img
                      src={profileImage}
                      alt="Muhammad Yeasin Arafat"
                    />
                  </motion.div>

                  <motion.div
                    className="profile-details"
                    layout >
                    <h1>Muhammad Yeasin Arafat</h1>

                    <p className="profile-description">
                      Hostel Member
                    </p>

                    <div className="profile-meta">
                      <span>
                        <Home size={15} />
                        Block A
                      </span>

                      <span>
                        <span className="meta-dot"></span>
                        Room 101
                      </span>

                      <span>
                        <CalendarDays size={15} />
                        Joined Jan 2026
                      </span>
                    </div>
                  </motion.div>

                  <div className="member-status">
                    <span></span>
                    Active Member
                  </div>

                </motion.section>

                {/* Monthly Records */}
                <section className="records-section">

                  <div className="section-heading">
                    <div>
                      <span className="section-eyebrow">
                        YOUR ACTIVITY
                      </span>
                      <h2>
                        Your Records
                        <span className="month-label">
                          December
                        </span>
                      </h2>
                    </div>

                    <div className="month-icon">
                      <CalendarDays size={21} />
                    </div>
                  </div>

                  {/* Meal Card */}
                  <motion.div
                    className="record-card meal-card"
                    whileHover={{ y: -4 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="record-icon meal-icon">
                      <Utensils size={25} />
                    </div>

                    <div className="record-info">
                      <span>MEALS CONSUMED</span>
                      <strong>54</strong>
                      <small>Total meals this month</small>
                    </div>

                    <div className="record-decoration meal-decoration">
                      <Utensils size={85} />
                    </div>
                  </motion.div>

                  {/* Rice Card */}
                  <motion.div
                    className="record-card rice-card"
                    whileHover={{ y: -4 }}
                    transition={{ duration: 0.2 }}
                  >
                    <div className="record-icon rice-icon">
                      <TrendingUp size={25} />
                    </div>

                    <div className="record-info">
                      <span>RICE CONSUMED</span>
                      <strong>43</strong>
                      <small>Total rice this month</small>
                    </div>

                    <div className="record-decoration rice-decoration">
                      <TrendingUp size={85} />
                    </div>
                  </motion.div>

                </section>

                {/* Consumption Chart */}
                <section className="chart-section">

                  <div className="chart-heading">
                    <div>
                      <span className="section-eyebrow">
                        MONTHLY OVERVIEW
                      </span>
                      <h2>Consumption History</h2>
                    </div>

                    <div className="chart-trend">
                      <TrendingUp size={17} />
                    </div>
                  </div>

                  <div className="chart-legend">
                    <span>
                      <i className="legend-meals"></i>
                      Meals
                    </span>

                    <span>
                      <i className="legend-rice"></i>
                      Rice
                    </span>
                  </div>

                  <div className="bar-chart">

                    {monthlyData.map((data) => (
                      <div className="chart-column" key={data.month}>

                        <div className="bars">
                          <motion.div
                            className={`bar meals-bar ${
                              data.month === "Dec" ? "current-bar" : ""
                            }`}
                            initial={{ height: 0 }}
                            animate={{ height: `${(data.meals / 60) * 100}%` }}
                            transition={{ duration: 0.8, delay: 0.15 }}
                            title={`${data.meals} meals`}
                          />

                          <motion.div
                            className={`bar rice-bar ${
                              data.month === "Dec" ? "current-bar" : ""
                            }`}
                            initial={{ height: 0 }}
                            animate={{ height: `${(data.rice / 60) * 100}%` }}
                            transition={{ duration: 0.8, delay: 0.25 }}
                            title={`${data.rice} rice`}
                          />
                        </div>

                        <span className={data.month === "Dec" ? "current-month" : ""}>
                          {data.month}
                        </span>

                      </div>
                    ))}

                  </div>

                  <div className="chart-footer">
                    <span>Last 6 months</span>
                    <span>December 2026</span>
                  </div>

                </section>

                {/* Past Months Button */}
                <motion.button
                  className="past-months-button"
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleNavigation("balance")}
                >
                  <div>
                    <CalendarDays size={21} />
                    <span>
                      <strong>See Past Months</strong>
                      <small>Explore your previous records</small>
                    </span>
                  </div>

                  <ChevronRight size={22} />
                </motion.button>

                <div className="dashboard-bottom-space"></div>

              </motion.section>

            ) : (

              <motion.section
                key={activeTab}
                className="under-development"
                initial={{ opacity: 0, y: 25, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.35 }}
              >

                <div className="development-icon">
                  {(() => {
                    const selected = navigation.find(
                      (item) => item.id === activeTab
                    );
                    const Icon = selected.icon;
                    return <Icon size={38} />;
                  })()}
                </div>

                <span className="development-tag">
                  COMING SOON
                </span>

                <h1>
                  {navigation.find((item) => item.id === activeTab).label}
                </h1>

                <p>
                  This section is currently under development.
                  We're working to make it available soon.
                </p>

                <div className="development-progress">
                  <span></span>
                </div>

                <button
                  onClick={() => handleNavigation("home")}
                  className="development-home-button"
                >
                  <Home size={18} />
                  Back to Dashboard
                </button>

              </motion.section>

            )}

          </AnimatePresence>

        </div>

        {/* Permanent Bottom Navigation */}
        <nav className="mobile-bottom-nav">

          {navigation.map((item) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;

            return (
              <button
                key={item.id}
                className={`nav-item ${selected ? "selected" : ""}`}
                onClick={() => handleNavigation(item.id)}
                aria-label={item.label}
                aria-current={selected ? "page" : undefined}
              >
                <motion.div
                  className="nav-icon"
                  animate={{
                    scale: selected ? 1.18 : 1,
                    y: selected ? -5 : 0
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 350,
                    damping: 20
                  }}
                >
                  <Icon size={23} strokeWidth={selected ? 2.6 : 2} />
                </motion.div>

                {selected && (
                  <motion.span
                    className="nav-indicator"
                    layoutId="nav-indicator"
                  />
                )}

              </button>
            );
          })}

        </nav>

      </main>
    </div>
  );
}

export default Dashboard;
