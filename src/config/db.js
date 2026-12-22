import mongoose from "mongoose";
import { env, requireEnv } from "./env.js";

const globalCache = globalThis.__meramartMongooseCache || {
  conn: null,
  promise: null,
};

globalThis.__meramartMongooseCache = globalCache;

/**
 * Serverless-safe cached MongoDB Atlas connection via Mongoose.
 * Reuses an active connection across warm Vercel invocations to avoid 504 timeouts.
 */
export async function connectDB() {
  if (globalCache.conn && mongoose.connection.readyState === 1) {
    return {
      connection: mongoose.connection,
      db: mongoose.connection.db,
      client: mongoose.connection.getClient(),
    };
  }

  if (!globalCache.promise) {
    const uri = requireEnv("MONGODB_URI");

    mongoose.set("strictQuery", true);

    globalCache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: env.isProduction ? 10 : 5,
        serverSelectionTimeoutMS: 10000,
        socketTimeoutMS: 45000,
      })
      .then((mongooseInstance) => mongooseInstance)
      .catch((error) => {
        globalCache.promise = null;
        throw error;
      });
  }

  globalCache.conn = await globalCache.promise;

  return {
    connection: mongoose.connection,
    db: mongoose.connection.db,
    client: mongoose.connection.getClient(),
  };
}

export function getDbStatus() {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };
  return states[mongoose.connection.readyState] || "unknown";
}

export function getNativeDb() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    throw new Error("MongoDB is not connected yet. Call connectDB() first.");
  }
  return mongoose.connection.db;
}

export function getNativeClient() {
  if (mongoose.connection.readyState !== 1) {
    throw new Error("MongoDB is not connected yet. Call connectDB() first.");
  }
  return mongoose.connection.getClient();
}
