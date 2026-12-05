import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { Canvas, Image, ImageData, createCanvas, loadImage } from "@napi-rs/canvas";
import config from "../config/environment.js";
import { imageSize } from "image-size";
import { AppError } from "./errors.js";
import { isValidFaceDescriptor } from "./faceDescriptor.js";

let models;
const localModels = fileURLToPath(new URL("../../../Attendance-System-Frontend/public/models/", import.meta.url));

async function loadModels() {
  const { default: faceapi } = await import("face-api.js");
  faceapi.env.monkeyPatch({
    Canvas, Image, ImageData,
    createCanvasElement: () => createCanvas(1, 1),
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(10000) }),
  });
  const nets = [faceapi.nets.tinyFaceDetector, faceapi.nets.faceLandmark68Net, faceapi.nets.faceRecognitionNet];
  const localDirectory = await stat(localModels).catch((error) => {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return undefined;
    throw error;
  });
  if (localDirectory?.isDirectory()) {
    await Promise.all(nets.map((net) => net.loadFromDisk(localModels)));
  } else {
    const base = new URL("/models", config.FRONTEND_URL).href;
    await Promise.all(nets.map((net) => net.loadFromUri(base)));
  }
  return faceapi;
}

export async function verifyFace(faceImage, storedDescriptor) {
  if (!isValidFaceDescriptor(storedDescriptor)) {
    throw new AppError("Your stored face data is invalid. Contact your manager to review your enrollment.", 409);
  }
  const photo = typeof faceImage === "string" && faceImage.length <= 900000
    ? /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(faceImage)
    : null;
  if (!photo) throw new AppError("Capture a valid face photo.", 400);

  const data = Buffer.from(photo[2], "base64");
  let dimensions;
  try {
    dimensions = imageSize(data);
  } catch {
    throw new AppError("The face photo could not be opened.", 400);
  }
  const expectedType = photo[1] === "jpeg" ? "jpg" : "png";
  if (dimensions.type !== expectedType || !dimensions.width || !dimensions.height) {
    throw new AppError("Capture a valid JPEG or PNG face photo.", 400);
  }
  if (dimensions.width * dimensions.height > 4000000) throw new AppError("The face photo is too large.", 400);

  let image;
  try {
    image = await loadImage(data);
  } catch {
    throw new AppError("The face photo could not be opened.", 400);
  }
  if (image.width * image.height > 4000000) throw new AppError("The face photo is too large.", 400);
  models ??= loadModels().catch((error) => {
    models = undefined;
    console.error("Face model initialization failed:", error.code ?? error.cause?.code ?? error.name);
    throw new AppError("Face verification is temporarily unavailable.", 503);
  });
  const faceapi = await models;
  const detections = await faceapi.detectAllFaces(image, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks().withFaceDescriptors();
  if (detections.length === 0) throw new AppError("No face was detected. Face the camera in a well-lit area and try again.", 422);
  if (detections.length > 1) throw new AppError("Keep only your face in the camera frame.", 422);
  const descriptor = Array.from(detections[0].descriptor);
  if (!isValidFaceDescriptor(descriptor)) {
    throw new AppError("A usable face could not be captured. Improve the lighting and try again.", 422);
  }
  const distance = faceapi.euclideanDistance(descriptor, storedDescriptor);
  return { isMatched: distance <= 0.55, confidence: Math.max(0, 1 - distance) };
}
