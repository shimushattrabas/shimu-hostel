import { History } from "lucide-react";

import UnderDevelopment from "../../components/common/UnderDevelopment";

function MealHistory({ onBack }) {
  return (
    <UnderDevelopment
      title="Meal History"
      Icon={History}
      onBack={onBack}
      backLabel="Back to Meals"
    />
  );
}

export default MealHistory;
