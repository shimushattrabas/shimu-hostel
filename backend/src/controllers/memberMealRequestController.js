import {
  getMemberGuestMealRequests,
  getDailyMealRequest,
  getMealSettings,
  getUpcomingMealRequests,
  saveMealSettings,
  updateDailyMealRequest,
  getMealPauseStatus,
  saveMealPause,
  getAvailableGuestMealSlots,
} from "../services/mealRequestService.js";

const respondWithError = (res, error, fallbackMessage) => {
  console.error(`${fallbackMessage}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? fallbackMessage : error.message,
  });
};

export const getMyMealSettings = async (req, res) => {
  try {
    const settings = await getMealSettings({ account: req.account });
    return res.status(200).json({ success: true, ...settings });
  } catch (error) {
    return respondWithError(res, error, "Unable to load weekly meal setup");
  }
};

export const updateMyMealSettings = async (req, res) => {
  try {
    const settings = await saveMealSettings({
      account: req.account,
      weeklyMeals: req.body?.weeklyMeals,
      weeklyRice: req.body?.weeklyRice,
    });
    return res.status(200).json({ success: true, ...settings });
  } catch (error) {
    return respondWithError(res, error, "Unable to save weekly meal setup");
  }
};

export const getMyDailyMealRequest = async (req, res) => {
  try {
    const request = await getDailyMealRequest({
      account: req.account,
      date: req.query.date,
    });
    return res.status(200).json({ success: true, request });
  } catch (error) {
    return respondWithError(res, error, "Unable to load meal request");
  }
};

export const getMyUpcomingMealRequests = async (req, res) => {
  try {
    const result = await getUpcomingMealRequests({ account: req.account });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return respondWithError(res, error, "Unable to load upcoming meal requests");
  }
};

export const getMyGuestMealRequests = async (req, res) => {
  try {
    const requests = await getMemberGuestMealRequests({ account: req.account });
    const availableSlots = getAvailableGuestMealSlots({});
    return res.status(200).json({ success: true, requests, availableSlots });
  } catch (error) {
    return respondWithError(res, error, "Unable to load guest meal requests");
  }
};

export const updateMyDailyMealRequest = async (req, res) => {
  try {
    const request = await updateDailyMealRequest({
      account: req.account,
      date: req.body?.date,
      slots: req.body?.slots,
      guests: req.body?.guests,
    });
    return res.status(200).json({ success: true, request });
  } catch (error) {
    return respondWithError(res, error, "Unable to save meal request");
  }
};

export const getMyMealPause = async (req, res) => {
  try {
    const pause = await getMealPauseStatus({ account: req.account });
    return res.status(200).json({ success: true, pause });
  } catch (error) {
    return respondWithError(res, error, "Unable to load meal pause status");
  }
};

export const updateMyMealPause = async (req, res) => {
  try {
    const pause = await saveMealPause({
      account: req.account,
      action: req.body?.action,
      date: req.body?.date,
      mealSlot: req.body?.mealSlot,
    });
    return res.status(200).json({ success: true, pause });
  } catch (error) {
    return respondWithError(res, error, "Unable to save meal pause");
  }
};
