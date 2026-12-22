import { getCloudinary } from "../config/cloudinary.js";
import { AppError } from "../utils/appError.js";

const ALLOWED_FOLDERS = new Set(["products", "categories", "avatars", "stores"]);

export async function uploadImageBuffer(file, folder = "products") {
  if (!file?.buffer) {
    throw new AppError("Image file is required (form field name: 'image')", 400);
  }

  const safeFolder = ALLOWED_FOLDERS.has(folder) ? folder : "products";
  const cloudinary = getCloudinary();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `meramart/${safeFolder}`,
        resource_type: "image",
        transformation: [{ quality: "auto", fetch_format: "auto" }],
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            new AppError(error?.message || "Image upload to Cloudinary failed", 502)
          );
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
          width: result.width,
          height: result.height,
          format: result.format,
          bytes: result.bytes,
        });
      }
    );

    stream.end(file.buffer);
  });
}
