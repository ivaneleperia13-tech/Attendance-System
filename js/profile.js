import { db } from "./firebase-config.js?v=20260804-9";
import { doc, updateDoc } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 256;
const MAX_DATA_URL_BYTES = 200 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not read that image."));
    };
    image.src = objectUrl;
  });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not process that image."));
    reader.readAsDataURL(blob);
  });
}

async function makeProfilePhotoDataUrl(file) {
  const image = await loadImage(file);
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
  if (!blob) throw new Error("Could not process that image.");

  const photoURL = await blobToDataUrl(blob);
  if (photoURL.length > MAX_DATA_URL_BYTES) {
    throw new Error("Image is too detailed. Please choose a different photo.");
  }
  return photoURL;
}

export async function uploadProfilePhoto(uid, file) {
  if (!uid) throw new Error("Missing user id.");
  if (!file || !ALLOWED_TYPES.includes(file.type)) {
    throw new Error("Please choose a JPEG, PNG, or WebP image.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Image must be 5 MB or smaller.");
  }

  const photoURL = await makeProfilePhotoDataUrl(file);
  await updateDoc(doc(db, "users", uid), { photoURL });
  return photoURL;
}
