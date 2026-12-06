
import Sidebar from "../navigation/Sidebar";
import BottomNav from "../navigation/BottomNav";

function DashboardLayout({
  children,
  navigation,
  activeTab,
  onNavigate,
  profileImage,
  onScroll
}) {
  return (
    <div className="dashboard-layout">

      {/* Desktop Sidebar */}
      <Sidebar
        navigation={navigation}
        activeTab={activeTab}
        onNavigate={onNavigate}
        profileImage={profileImage}
      />

      {/* Main Area */}
      <main className="dashboard-main">

        {/* Scrollable Content */}
        <div
          className="dashboard-scroll"
          onScroll={onScroll}
        >
          {children}
        </div>

        {/* Permanent Bottom Navigation */}
        <BottomNav
          navigation={navigation}
          activeTab={activeTab}
          onNavigate={onNavigate}
        />

      </main>
    </div>
  );
}

export default DashboardLayout;
