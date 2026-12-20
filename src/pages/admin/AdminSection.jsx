import { motion } from "framer-motion";
import {
  UserPlus,
  Users,
  BriefcaseBusiness,
  Settings,
  ChevronRight,
  Utensils,
  ClipboardCheck
} from "lucide-react";

import "../../css/AdminSection.css";

function AdminSection({
  hasManagerResponsibilities,
  onOpenMealManagement,
  onOpenAddMember,
  onOpenViewMembers,
  onOpenManagerManagement,
  onOpenManager,
  onOpenSettings,
  onOpenCheckIns
}) {
  const cards = [
    ...(hasManagerResponsibilities
      ? [{
          id: "meal-management",
          label: "Meal Management",
          description: "Manage your personal meals and review monthly member records",
          icon: Utensils,
          onClick: onOpenMealManagement
        }]
      : []),
    {
      id: "check-ins",
      label: "Meal Check-ins",
      description: "Review and confirm actual meals served across both blocks",
      icon: ClipboardCheck,
      onClick: onOpenCheckIns
    },
    {
      id: "add-member",
      label: "Add Member",
      description: "Create a real member and login account",
      icon: UserPlus,
      onClick: onOpenAddMember
    },
    ...(hasManagerResponsibilities
      ? [{
          id: "manager",
          label: "Manager Tools",
          description: "Open your manager dashboard",
          icon: BriefcaseBusiness,
          onClick: onOpenManager
        }]
      : []),
    {
      id: "view-members",
      label: "View Members",
      description: "Browse and edit member profiles",
      icon: Users,
      onClick: onOpenViewMembers
    },
    {
      id: "manager-management",
      label: "Manager Management",
      description: "Assign and review manager responsibility",
      icon: BriefcaseBusiness,
      onClick: onOpenManagerManagement
    },
    {
      id: "settings",
      label: "Settings",
      description: "Preferences and account options",
      icon: Settings,
      onClick: onOpenSettings
    }
  ];

  return (
    <motion.section
      className="admin-section"
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
    >
      <header className="admin-section-heading">
        <span className="admin-eyebrow">ADMIN CONTROLS</span>
        <h2>Admin section</h2>
        <p>Manage hostel members and dashboard preferences.</p>
      </header>

      <div className="admin-card-list">
        {cards.map((card, index) => {
          const Icon = card.icon;

          return (
            <motion.button
              key={card.id}
              type="button"
              className={`admin-card ${card.disabled ? "disabled" : ""}`}
              disabled={card.disabled}
              onClick={card.onClick}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: Math.min(index * 0.05, 0.2) }}
              whileHover={card.disabled ? undefined : { y: -2 }}
              whileTap={card.disabled ? undefined : { scale: 0.99 }}
            >
              <span className="admin-card-icon">
                <Icon size={20} />
              </span>

              <span className="admin-card-text">
                <strong>{card.label}</strong>
                <small>{card.description}</small>
              </span>

              {card.tag ? (
                <span className="admin-card-tag">{card.tag}</span>
              ) : (
                <ChevronRight className="admin-card-arrow" size={18} />
              )}
            </motion.button>
          );
        })}
      </div>
    </motion.section>
  );
}

export default AdminSection;
