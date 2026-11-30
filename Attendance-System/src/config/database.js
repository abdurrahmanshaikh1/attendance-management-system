import mongoose from "mongoose";
import config from "./environment.js";

export async function connecDb() {
  try {
    await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected");
  } catch (error) {
    throw new Error(`MongoDB connection failed (${error.code ?? error.name}).`);
  }
}
