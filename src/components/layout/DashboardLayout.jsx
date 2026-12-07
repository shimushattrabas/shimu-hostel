
import Sidebar from "../navigation/Sidebar";
import BottomNav from "../navigation/BottomNav";
import ProfileHeader from "../profile/ProfileHeader";

function DashboardLayout({
  children,
  navigation,
  activeTab,
  onNavigate,
  profileImage,
  onScroll,
  isScrolled
}) {
  const isHome = activeTab === "home";

  // Dashboard-এ scroll করলে অথবা অন্য section-এ গেলে compact হবে
  const isCompact = !isHome || isScrolled;

  return (
    <div className="dashboard-layout">

      <Sidebar
        navigation={navigation}
        activeTab={activeTab}
        onNavigate={onNavigate}
        profileImage={profileImage}
      />

      <main className="dashboard-main">
        <div
          className="dashboard-scroll"
          onScroll={onScroll}
        >

          <ProfileHeader
            profileImage={profileImage}
            isCompact={isCompact}
            showCover={isHome}
          />

          {children}

        </div>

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
