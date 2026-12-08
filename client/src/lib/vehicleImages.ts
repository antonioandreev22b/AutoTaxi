
import { supabase } from "./supabase";

const BUCKET_NAME = "vehicle-images";

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

// Проверка на избраната снимка

export function validateVehicleImage(file: File): void {
  if (!ALLOWED_IMAGE_TYPES[file.type]) {
    throw new Error(
      "Позволени са само JPG, PNG и WEBP изображения."
    );
  }

  if (file.size === 0) {
    throw new Error("Избраният файл е празен.");
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error(
      "Размерът на снимката не трябва да надвишава 5 MB."
    );
  }
}

// Качване на снимка

export async function uploadVehicleImage(
  file: File,
  companyId: string,
  vehicleId: string
): Promise<string> {
  validateVehicleImage(file);

  if (!companyId || !vehicleId) {
    throw new Error(
      "Липсва идентификатор на компанията или автомобила."
    );
  }

  const extension = ALLOWED_IMAGE_TYPES[file.type];

  const fileName = `${crypto.randomUUID()}.${extension}`;

  const imagePath =
    `${companyId}/${vehicleId}/${fileName}`;

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(imagePath, file, {
      contentType: file.type,
      cacheControl: "3600",
      upsert: false,
    });

  if (error) {
    throw new Error(
      `Грешка при качване на снимката: ${error.message}`
    );
  }

  return data.path;
}

// Получаване на временен URL адрес

export async function getVehicleImageUrl(
  imagePath: string | null | undefined
): Promise<string | null> {
  if (!imagePath) {
    return null;
  }

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(imagePath, 3600);

  if (error) {
    console.error(
      "Грешка при зареждане на снимката:",
      error.message
    );

    return null;
  }

  return data.signedUrl;
}

// Зареждане на няколко снимки

export async function getVehicleImageUrls(
  imagePaths: (string | null | undefined)[]
): Promise<Record<string, string>> {
  const validPaths = [
    ...new Set(
      imagePaths.filter(
        (path): path is string => Boolean(path)
      )
    ),
  ];

  if (validPaths.length === 0) {
    return {};
  }

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrls(validPaths, 3600);

  if (error) {
    console.error(
      "Грешка при зареждане на снимките:",
      error.message
    );

    return {};
  }

  const urls: Record<string, string> = {};

  for (const image of data ?? []) {
    if (image.path && image.signedUrl && !image.error) {
      urls[image.path] = image.signedUrl;
    }
  }

  return urls;
}

// Изтриване на снимка

export async function deleteVehicleImage(
  imagePath: string | null | undefined
): Promise<void> {
  if (!imagePath) {
    return;
  }

  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .remove([imagePath]);

  if (error) {
    throw new Error(
      `Грешка при изтриване на снимката: ${error.message}`
    );
  }
}
