import { v2 as cloudinary } from "cloudinary";
import { requireEnv } from "./env.js";

let configured = false;

export function getCloudinary() {
  if (!configured) {
    requireEnv("CLOUDINARY_URL");
    // Cloudinary automatically parses process.env.CLOUDINARY_URL
    cloudinary.config({ secure: true });
    configured = true;
  }
  return cloudinary;
}
