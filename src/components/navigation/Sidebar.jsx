
import { Home } from "lucide-react";
function Sidebar({ navigation, activeTab, onNavigate, profileImage }) {
  return (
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
            className={`sidebar-link ${
              activeTab === item.id ? "active" : ""
            }`}
            onClick={() => onNavigate(item.id)}
          >
            <Icon size={20} />
            <span>{item.label}</span>
          </button>
        );
      })}

      <div className="sidebar-profile">
        <img src={profileImage} alt="Member profile" />

        <div>
          <strong>Muhammad Yeasin Arafat</strong>
          <small>Hostel Member</small>
        </div>
      </div>
    </aside>
  );
}

export default Sidebar;
