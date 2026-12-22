import app from "../src/app.js";

// Export Express app directly for Vercel Node.js serverless functions.
// MongoDB Atlas connection is cached globally in src/config/db.js to prevent 504 timeouts.
export default app;
