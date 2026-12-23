import {
  createManagerRiceContribution,
  createManagerRiceDistribution,
  getManagerRiceDashboard,
  getManagerRiceDistributions,
  getManagerRiceMemberDetail,
  updateManagerRiceContribution,
} from "../services/managerRiceService.js";

const serializeRecord = (record) => ({
  id: String(record._id),
  block: record.block,
  date: record.date,
  quantity: record.quantity,
  note: record.note || "",
  createdAt: record.createdAt,
});

const handleRiceError = (res, error, message) => {
  console.error(`${message}:`, error.message);
  const status = error.statusCode || 500;
  return res.status(status).json({
    success: false,
    message: status === 500 ? message : error.message,
  });
};

export const getManagerRice = async (req, res) => {
  try {
    const data = await getManagerRiceDashboard({
      account: req.account,
      block: req.query.block,
    });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleRiceError(res, error, "Unable to load rice management");
  }
};

export const getManagerMemberRice = async (req, res) => {
  try {
    const data = await getManagerRiceMemberDetail({
      account: req.account,
      memberId: req.params.memberId,
      block: req.query.block,
    });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleRiceError(res, error, "Unable to load member rice contributions");
  }
};

export const addManagerRiceContribution = async (req, res) => {
  try {
    const result = await createManagerRiceContribution({
      account: req.account,
      memberId: req.params.memberId,
      block: req.body?.block,
      date: req.body?.date,
      quantity: req.body?.quantity,
      idempotencyKey: req.body?.idempotencyKey,
    });
    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      contribution: serializeRecord(result.contribution),
      duplicate: result.duplicate,
    });
  } catch (error) {
    return handleRiceError(res, error, "Unable to add rice contribution");
  }
};

export const editManagerRiceContribution = async (req, res) => {
  try {
    const result = await updateManagerRiceContribution({
      account: req.account,
      memberId: req.params.memberId,
      contributionId: req.params.contributionId,
      block: req.body?.block,
      date: req.body?.date,
      quantity: req.body?.quantity,
    });
    return res.status(200).json({
      success: true,
      contribution: serializeRecord(result.contribution),
    });
  } catch (error) {
    return handleRiceError(res, error, "Unable to edit rice contribution");
  }
};

export const getManagerRiceDistributionHistory = async (req, res) => {
  try {
    const data = await getManagerRiceDistributions({
      account: req.account,
      block: req.query.block,
    });
    return res.status(200).json({ success: true, ...data });
  } catch (error) {
    return handleRiceError(res, error, "Unable to load rice distribution history");
  }
};

export const addManagerRiceDistribution = async (req, res) => {
  try {
    const result = await createManagerRiceDistribution({
      account: req.account,
      block: req.body?.block,
      date: req.body?.date,
      quantity: req.body?.quantity,
      note: req.body?.note,
      idempotencyKey: req.body?.idempotencyKey,
    });
    return res.status(result.duplicate ? 200 : 201).json({
      success: true,
      distribution: serializeRecord(result.distribution),
      duplicate: result.duplicate,
    });
  } catch (error) {
    return handleRiceError(res, error, "Unable to add rice distribution");
  }
};
