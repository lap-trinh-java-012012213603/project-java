export async function uploadFileToPresignedUrl(
  uploadUrl: string,
  file: File,
  contentType?: string
): Promise<void> {
  const resolvedContentType = contentType || file.type || "application/octet-stream";
  const response = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      "Content-Type": resolvedContentType,
    },
    body: file,
  });

  if (!response.ok) {
    throw new Error("Không thể tải ảnh lên. Vui lòng thử lại.");
  }
}
