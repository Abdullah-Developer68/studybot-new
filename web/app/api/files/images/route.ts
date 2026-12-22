import { withSession } from "@/lib/api-auth";
import {
  imageAddress,
  normalizeImage,
  storeImage,
} from "@/lib/document-images";
import type { ImageData } from "@/lib/layout/docx-writer";

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const refuse = (code: string, message: string, status = 400) =>
  Response.json({ error: { code, message } }, { status });

// Saves a picture for a document and returns the address its Markdown uses
export const POST = withSession(async (req, _ctx, session) => {
  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  if (!(file instanceof File))
    return refuse("BAD_REQUEST", "No picture uploaded");
  if (file.size > MAX_IMAGE_BYTES) {
    return refuse("TOO_LARGE", "Pictures can be up to 15 MB");
  }
  let image: ImageData;
  try {
    image = await normalizeImage(new Uint8Array(await file.arrayBuffer()));
  } catch {
    return refuse(
      "UNSUPPORTED_TYPE",
      "This file isn't a picture that can be shown",
    );
  }
  const id = crypto.randomUUID();
  try {
    await storeImage({
      userId: session.user.id,
      id,
      name: file.name || "image",
      image,
    });
  } catch (err) {
    console.error("[files/images] storing failed:", err);
    return refuse(
      "STORAGE_FAILED",
      "Could not save the picture. Please try again.",
      500,
    );
  }
  return Response.json(
    {
      image: {
        src: imageAddress(id),
        width: image.width,
        height: image.height,
      },
    },
    { status: 201 },
  );
});
