import {
  createManagerAssignment,
  getManagerAssignmentOptions,
} from "../services/managerAssignmentService.js";

const respondWithError = (res, error, fallbackMessage) => {
  const status = error.statusCode || 500;
  if (status === 500) console.error(`${fallbackMessage}:`, error.message);
  return res.status(status).json({
    success: false,
    message: status === 500 ? fallbackMessage : error.message,
  });
};

export const getManagerAssignmentOptionsController = async (req, res) => {
  try {
    const result = await getManagerAssignmentOptions({ account: req.account });
    return res.status(200).json(result);
  } catch (error) {
    return respondWithError(res, error, "Unable to retrieve manager assignment options");
  }
};

export const addManagerAssignmentAsManager = async (req, res) => {
  try {
    const result = await createManagerAssignment({
      accountId: req.body?.accountId,
      startMonth: req.body?.startMonth,
      block: req.body?.block,
      actor: req.account,
    });
    return res.status(201).json(result);
  } catch (error) {
    return respondWithError(res, error, "Unable to create manager assignment");
  }
};
