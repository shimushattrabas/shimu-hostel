import "dotenv/config";

import app from "./app.js";
import connectDB from "./config/database.js";
import { startMealCheckInScheduler } from "./services/mealCheckInService.js";

const PORT = process.env.PORT || 5000;
const HOST = "0.0.0.0";

const startServer = async () => {
  try {
    await connectDB();
    startMealCheckInScheduler();

    app.listen(PORT, HOST, () => {
      console.log(
        `Shimu Hostel Backend running on ${HOST}:${PORT}`
      );

      console.log(
        `Health check: /api/health`
      );
    });

  } catch (error) {
    console.error("Server Startup Failed:", error.message);
    process.exit(1);
  }
};

startServer();
