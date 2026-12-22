import {
  getUpcomingMealRequests,
  updateDailyMealRequest,
  saveMealPause,
} from "../services/mealRequestService.js";
import {
  getManagerMemberDirectory,
  getManagerMemberMealAccount,
  getManagerMemberProfile,
} from "../services/managerMemberMealService.js";

const respondWithError = (res, error, fallbackMessage) => {
  console.error(`${fallbackMessage}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? fallbackMessage : error.message,
  });
};

const getTargetAccount = (req) => getManagerMemberMealAccount({
  account: req.account,
  memberId: req.params.memberId,
});

export const getManagerMembers = async (req, res) => {
  try {
    const result = await getManagerMemberDirectory({ account: req.account });
    return res.status(200).json(result);
  } catch (error) {
    return respondWithError(res, error, "Unable to load members in your assigned block");
  }
};

export const getManagerMember = async (req, res) => {
  try {
    const result = await getManagerMemberProfile({
      account: req.account,
      memberId: req.params.memberId,
    });
    return res.status(200).json(result);
  } catch (error) {
    return respondWithError(res, error, "Unable to load member profile");
  }
};

export const getManagerMemberUpcomingMealRequests = async (req, res) => {
  try {
    const account = await getTargetAccount(req);
    const result = await getUpcomingMealRequests({ account });
    return res.status(200).json({ success: true, ...result });
  } catch (error) {
    return respondWithError(res, error, "Unable to load member meal requests");
  }
};

export const updateManagerMemberMealRequest = async (req, res) => {
  try {
    const account = await getTargetAccount(req);
    const request = await updateDailyMealRequest({
      account,
      date: req.body?.date,
      slots: req.body?.slots,
      guests: req.body?.guests,
    });
    return res.status(200).json({ success: true, request });
  } catch (error) {
    return respondWithError(res, error, "Unable to save member meal request");
  }
};

export const updateManagerMemberMealPause = async (req, res) => {
  try {
    const account = await getTargetAccount(req);
    const pause = await saveMealPause({
      account,
      action: req.body?.action,
      date: req.body?.date,
      mealSlot: req.body?.mealSlot,
    });
    return res.status(200).json({ success: true, pause });
  } catch (error) {
    return respondWithError(res, error, "Unable to update member meal availability");
  }
};

