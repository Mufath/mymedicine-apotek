import { NextRequest, NextResponse } from "next/server";
import { requireApiRole } from "@/lib/rbac";
import { uploadToCloudinary, type UploadFolder } from "@/lib/cloudinary";

export async function POST(req: NextRequest) {
  const { error } = await requireApiRole(["pelanggan", "kasir", "apoteker", "admin_gudang", "pemilik"]);
  if (error) return error;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const folderRaw = String(formData.get("folder") ?? "resep");
    const folder: UploadFolder = folderRaw === "bukti_bayar" ? "bukti_bayar" : "resep";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Pilih berkas gambar terlebih dahulu sebelum mengunggah." },
        { status: 400 }
      );
    }

    const result = await uploadToCloudinary(file, folder);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : typeof err === "object" && err !== null && "message" in err
          ? String((err as { message: unknown }).message)
          : "Gagal mengunggah berkas. Silakan coba lagi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
