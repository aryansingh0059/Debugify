import mongoose from "mongoose";
import { getServerConfig } from "./env.js";

/**
 * Establishment of the MongoDB connection.
 * Uses the MONGODB_URI from environment variables.
 */
const connectDB = async () => {
  try {
    await mongoose.connect(getServerConfig().mongoUri);
    console.log("[Database] MongoDB connected.");
  } catch (error) {
    console.error("[Database] MongoDB connection failed.");
    process.exit(1);
  }
};

export default connectDB;
