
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

  const profileMode =
    activeTab === "settings"
      ? "hidden"
      : activeTab === "home"
        ? isScrolled
          ? "scrollCompact"
          : "expanded"
        : "compact";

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
            mode={profileMode}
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
