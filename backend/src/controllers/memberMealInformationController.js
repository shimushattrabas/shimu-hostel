import { getMemberMealMarketInformation } from "../services/memberMealInformationService.js";

export const getMemberMealMarketInformationController = async (req, res) => {
  try {
    const data = await getMemberMealMarketInformation({ account: req.account });
    return res.status(200).json(data);
  } catch (error) {
    console.error("Unable to load meal market information:", error.message);
    const status = error.statusCode || 500;
    return res.status(status).json({
      success: false,
      message: status === 500 ? "Unable to load meal market information" : error.message,
    });
  }
};
