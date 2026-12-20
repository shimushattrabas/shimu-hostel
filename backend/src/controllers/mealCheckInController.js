import {
  confirmMealCheckIn,
  getMealCheckInDetails,
  getPendingMealCheckIns,
  updateMealCheckIn,
} from "../services/mealCheckInService.js";

const respondWithError = (res, error, fallbackMessage) => {
  console.error(`${fallbackMessage}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? fallbackMessage : error.message,
  });
};

export const getManagerMealCheckIns = async (req, res) => {
  try {
    const checkIns = await getPendingMealCheckIns({ account: req.account });
    return res.status(200).json({ success: true, checkIns });
  } catch (error) {
    return respondWithError(res, error, "Unable to load pending meal check-ins");
  }
};

export const getManagerMealCheckIn = async (req, res) => {
  try {
    const checkIn = await getMealCheckInDetails({
      account: req.account,
      id: req.params.id,
    });
    return res.status(200).json({ success: true, checkIn });
  } catch (error) {
    return respondWithError(res, error, "Unable to load meal check-in");
  }
};

export const updateManagerMealCheckIn = async (req, res) => {
  try {
    const checkIn = await updateMealCheckIn({
      account: req.account,
      id: req.params.id,
      entries: req.body?.entries,
      updatedAt: req.body?.updatedAt,
    });
    return res.status(200).json({ success: true, checkIn });
  } catch (error) {
    return respondWithError(res, error, "Unable to save meal check-in changes");
  }
};

export const confirmManagerMealCheckIn = async (req, res) => {
  try {
    const result = await confirmMealCheckIn({
      account: req.account,
      id: req.params.id,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return respondWithError(res, error, "Unable to confirm meal check-in");
  }
};
