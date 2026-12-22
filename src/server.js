import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";

async function start() {
  if (env.MONGODB_URI) {
    await connectDB();
    console.log("MongoDB Atlas connected.");
  } else {
    console.warn("Warning: MONGODB_URI is not set. Database-dependent routes will fail until configured.");
  }

  app.listen(env.PORT, () => {
    console.log(`MeraMart API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });
}

start().catch((err) => {
  console.error("Failed to start MeraMart API:", err);
  process.exit(1);
});
