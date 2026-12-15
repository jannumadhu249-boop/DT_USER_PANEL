/**
 * Fetch the latest shared document (admin-uploaded for all members)
 * and return its file_path, original_name, and mime_type for direct download.
 */
export const getLatestSharedDocument = async (listUrl, token) => {
  const response = await fetch(listUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || !data?.success) {
    throw new Error(
      data?.message || "Failed to load available documents. Please try again later."
    );
  }

  const docs = Array.isArray(data.data) ? data.data.filter((doc) => !doc?.deleted) : [];
  if (!docs.length) {
    throw new Error("The document is not available yet. Please contact support or try again later.");
  }

  // API returns newest first; fall back to newest by createdAt if needed
  const latest = [...docs].sort((a, b) => {
    const aTime = new Date(a.createdAt || 0).getTime();
    const bTime = new Date(b.createdAt || 0).getTime();
    return bTime - aTime;
  })[0];

  const filePath = latest.file_path;
  if (!filePath) {
    throw new Error("File path not found. Please contact support.");
  }

  return {
    filePath,
    fileName: latest.original_name || latest.document_name || latest.file_name || "document",
    mimeType: latest.mime_type || "application/octet-stream",
  };
};

const getFilenameFromContentDisposition = (headerValue) => {
  if (!headerValue) return null;
  const utfMatch = headerValue.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    try {
      return decodeURIComponent(utfMatch[1].trim().replace(/"/g, ""));
    } catch {
      return utfMatch[1].trim().replace(/"/g, "");
    }
  }
  const plainMatch = headerValue.match(/filename="?([^";]+)"?/i);
  return plainMatch?.[1]?.trim() || null;
};

const looksLikePdf = async (blob) => {
  const slice = blob.slice(0, 5);
  const text = await slice.text();
  return text.startsWith("%PDF");
};

/**
 * Download a file directly using the file_path from the GET API response.
 * No separate Download API call needed.
 */
export const downloadFromFilePath = async ({
  filePath,
  fileName = "document",
  token,
  baseUrl = "",
}) => {
  if (!filePath) {
    throw new Error("File path is required for download.");
  }

  // Build full URL for the file
  // If baseUrl not provided, construct from window.location
  let fullUrl;
  if (baseUrl) {
    fullUrl = `${baseUrl}/${filePath}`;
  } else {
    // Fallback: use current origin as base
    const protocol = window.location.protocol;
    const host = window.location.host;
    fullUrl = `${protocol}//${host}/${filePath}`;
  }

  const response = await fetch(fullUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let errorMessage = "Failed to download document";
    try {
      const errorData = await response.json();
      errorMessage = errorData.message || errorMessage;
    } catch {
      errorMessage = `${errorMessage} (${response.status} ${response.statusText})`;
    }
    throw new Error(errorMessage);
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error("The document is empty or unavailable. Please try again later.");
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const isPdfType =
    contentType.includes("application/pdf") ||
    contentType.includes("application/octet-stream") ||
    contentType.includes("binary/octet-stream");

  // For non-PDF types, attempt to read as JSON (error response)
  if (!isPdfType && !contentType.includes("word") && !contentType.includes("document")) {
    try {
      const text = await blob.text();
      const parsed = JSON.parse(text);
      if (parsed?.message) {
        throw new Error(parsed.message);
      }
    } catch (err) {
      if (err instanceof SyntaxError) {
        // Not JSON, might be a valid document
      } else {
        throw err;
      }
    }
  }

  // Add file extension if missing
  let finalFileName = fileName;
  if (!finalFileName.includes(".")) {
    // Determine extension from content type
    if (contentType.includes("word") || contentType.includes("wordprocessingml")) {
      finalFileName += ".docx";
    } else if (contentType.includes("pdf")) {
      finalFileName += ".pdf";
    } else {
      finalFileName += ".doc";
    }
  }

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = finalFileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);

  return finalFileName;
};

/**
 * Download a shared document by document_id and trigger a browser file save.
 */
export const downloadSharedDocument = async ({
  downloadBaseUrl,
  documentId,
  token,
  fallbackFileName = "document.pdf",
}) => {
  const response = await fetch(`${downloadBaseUrl}${documentId}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let errorMessage = "Failed to download document";
    try {
      const errorData = await response.json();
      errorMessage = errorData.message || errorMessage;
    } catch {
      errorMessage = `${errorMessage} (${response.status} ${response.statusText})`;
    }
    throw new Error(errorMessage);
  }

  const blob = await response.blob();
  if (!blob || blob.size === 0) {
    throw new Error("The document is empty or unavailable. Please try again later.");
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  const isPdfType =
    contentType.includes("application/pdf") ||
    contentType.includes("application/octet-stream") ||
    contentType.includes("binary/octet-stream");

  if (!isPdfType) {
    const isPdf = await looksLikePdf(blob);
    if (!isPdf) {
      let message =
        "The document is not available yet. Please contact support or try again later.";
      try {
        const parsed = JSON.parse(await blob.text());
        if (parsed?.message) message = parsed.message;
      } catch {
        // ignore parse errors; keep default message
      }
      throw new Error(message);
    }
  }

  const headerName = getFilenameFromContentDisposition(
    response.headers.get("content-disposition")
  );
  const fileName = headerName || fallbackFileName;

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);

  return fileName;
};
