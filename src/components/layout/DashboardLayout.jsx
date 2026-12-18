import Sidebar from "../navigation/Sidebar";
import BottomNav from "../navigation/BottomNav";
import ProfileHeader from "../profile/ProfileHeader";

function DashboardLayout({
  children,
  navigation,
  activeTab,
  onNavigate,
  profileImage,
  profile,
  onScroll,
  isScrolled,
  profileActions = [],
  onProfileAction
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
        profile={profile}
      />

      <main className="dashboard-main">

        <div
          className="dashboard-scroll"
          onScroll={onScroll}
        >

          <ProfileHeader
            profileImage={profileImage}
            mode={profileMode}
            profile={profile}
            profileActions={profileActions}
            onProfileAction={onProfileAction}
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
