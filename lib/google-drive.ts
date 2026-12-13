import { createSign, randomUUID } from "crypto";

import { getBillingBrandLabel } from "@/lib/billing-submissions";
import type { BillingBrand } from "@prisma/client";

const DRIVE_FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_UPLOAD_SCOPE = "https://www.googleapis.com/auth/drive";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_API_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export type DriveEvidenceUpload = {
  fileId: string;
  url: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: Date;
};

type ServiceAccountConfig = {
  clientEmail: string;
  privateKey: string;
};

type OAuthConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

type ManagerUploadCategoryFolder =
  | "Posting Instagram"
  | "Posting Threads"
  | "Comment Instagram"
  | "Comment Threads"
  | "Reply Comment"
  | "Repost Instagram Story"
  | "Approaching"
  | "Follow Up"
  | "Kontrak Sales";

function base64UrlEncode(value: string | Buffer) {
  return Buffer.from(value).toString("base64url");
}

function readServiceAccountConfig(): ServiceAccountConfig {
  const jsonBase64 = process.env.GOOGLE_SERVICE_ACCOUNT_JSON_BASE64;
  const jsonRaw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;

  if (jsonBase64 || jsonRaw) {
    try {
      const parsed = JSON.parse(
        jsonBase64
          ? Buffer.from(jsonBase64, "base64").toString("utf8")
          : String(jsonRaw),
      ) as {
        client_email?: string;
        private_key?: string;
      };

      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON tidak valid.");
    }
  }

  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!clientEmail || !privateKey) {
    throw new Error("Konfigurasi Google Drive belum lengkap.");
  }

  return { clientEmail, privateKey };
}

function readOAuthConfig(): OAuthConfig | null {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim();

  if (!clientId && !clientSecret && !refreshToken) {
    return null;
  }

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Konfigurasi OAuth Google Drive belum lengkap.");
  }

  return { clientId, clientSecret, refreshToken };
}

function getRootFolderId() {
  const folderId = process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();

  if (!folderId) {
    throw new Error("GOOGLE_DRIVE_FOLDER_ID belum diatur.");
  }

  return folderId;
}

function shouldUseMockDrive() {
  if (process.env.GOOGLE_DRIVE_UPLOAD_MODE === "mock") {
    return true;
  }

  return process.env.NODE_ENV !== "production" && !process.env.GOOGLE_DRIVE_FOLDER_ID;
}

function getMaxUploadBytes() {
  const configuredMb = Number(process.env.GOOGLE_DRIVE_MAX_UPLOAD_MB ?? "10");
  const safeMb = Number.isFinite(configuredMb) && configuredMb > 0 ? configuredMb : 10;

  return Math.round(safeMb * 1024 * 1024);
}

function sanitizeFilePart(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "file";
}

function monthFolderName(date: Date) {
  return date.toLocaleDateString("id-ID", {
    month: "long",
    timeZone: "Asia/Jakarta",
  });
}

function datePrefix(date: Date) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Jakarta",
    year: "numeric",
  });

  return formatter.format(date);
}

function buildSafeFileName(input: {
  brand?: BillingBrand | null;
  date: Date;
  employeeName: string;
  originalName: string;
  title: string;
  mimeType: string;
}) {
  const extension = EXTENSION_BY_MIME[input.mimeType] ?? "bin";
  const brandLabel = input.brand ? getBillingBrandLabel(input.brand) : "Sales-Marketing";
  const parts = [
    datePrefix(input.date),
    brandLabel,
    input.title,
    input.employeeName,
  ].map(sanitizeFilePart);

  return `${parts.join("_")}.${extension}`;
}

function buildManagerSafeFileName(input: {
  brandLabel: string;
  category: string;
  date: Date;
  managerName: string;
  mimeType: string;
  sequence?: number;
}) {
  const extension = EXTENSION_BY_MIME[input.mimeType] ?? "bin";
  const sequence = String(input.sequence ?? 1).padStart(2, "0");
  const parts = [
    datePrefix(input.date),
    input.managerName,
    input.brandLabel,
    input.category,
    sequence,
  ].map(sanitizeFilePart);

  return `${parts.join("_")}.${extension}`;
}

function assertValidEvidenceFile(file: File) {
  if (!file || file.size === 0) {
    return false;
  }

  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    throw new Error("Format file bukti belum didukung. Gunakan JPG, JPEG, PNG, WEBP, atau PDF.");
  }

  if (file.size > getMaxUploadBytes()) {
    throw new Error(`Ukuran file terlalu besar. Maksimal ${process.env.GOOGLE_DRIVE_MAX_UPLOAD_MB ?? "10"} MB.`);
  }

  return true;
}

async function getAccessToken() {
  const oauth = readOAuthConfig();

  if (oauth) {
    const response = await fetch(GOOGLE_TOKEN_URL, {
      body: new URLSearchParams({
        client_id: oauth.clientId,
        client_secret: oauth.clientSecret,
        grant_type: "refresh_token",
        refresh_token: oauth.refreshToken,
      }),
      method: "POST",
    });

    if (!response.ok) {
      throw new Error("Google Drive menolak refresh token upload.");
    }

    const payloadJson = await response.json() as { access_token?: string };

    if (!payloadJson.access_token) {
      throw new Error("Token Google Drive tidak tersedia.");
    }

    return payloadJson.access_token;
  }

  const serviceAccount = readServiceAccountConfig();
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(JSON.stringify({
    aud: GOOGLE_TOKEN_URL,
    exp: now + 3600,
    iat: now,
    iss: serviceAccount.clientEmail,
    scope: DRIVE_UPLOAD_SCOPE,
  }));
  const unsignedToken = `${header}.${payload}`;
  const signature = createSign("RSA-SHA256")
    .update(unsignedToken)
    .sign(serviceAccount.privateKey);
  const assertion = `${unsignedToken}.${base64UrlEncode(signature)}`;
  const response = await fetch(GOOGLE_TOKEN_URL, {
    body: new URLSearchParams({
      assertion,
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    }),
    method: "POST",
  });

  if (!response.ok) {
    throw new Error("Google Drive menolak autentikasi upload.");
  }

  const payloadJson = await response.json() as { access_token?: string };

  if (!payloadJson.access_token) {
    throw new Error("Token Google Drive tidak tersedia.");
  }

  return payloadJson.access_token;
}

async function driveFetch<T>(accessToken: string, url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    throw new Error("Google Drive gagal memproses file bukti.");
  }

  return response.json() as Promise<T>;
}

async function findOrCreateFolder(accessToken: string, parentId: string, name: string) {
  const query = [
    `'${parentId.replace(/'/g, "\\'")}' in parents`,
    `name = '${name.replace(/'/g, "\\'")}'`,
    `mimeType = '${DRIVE_FOLDER_MIME}'`,
    "trashed = false",
  ].join(" and ");
  const searchParams = new URLSearchParams({
    fields: "files(id,name)",
    pageSize: "1",
    q: query,
  });
  const existing = await driveFetch<{ files?: Array<{ id: string }> }>(
    accessToken,
    `${DRIVE_API_URL}?${searchParams.toString()}`,
  );

  if (existing.files?.[0]?.id) {
    return existing.files[0].id;
  }

  const created = await driveFetch<{ id: string }>(accessToken, DRIVE_API_URL, {
    body: JSON.stringify({
      mimeType: DRIVE_FOLDER_MIME,
      name,
      parents: [parentId],
    }),
    headers: {
      "Content-Type": "application/json",
    },
    method: "POST",
  });

  return created.id;
}

async function resolveEvidenceFolder(accessToken: string, input: { employeeName: string; date: Date }) {
  const employeeFolder = await findOrCreateFolder(accessToken, getRootFolderId(), sanitizeFilePart(input.employeeName));
  const yearFolder = await findOrCreateFolder(
    accessToken,
    employeeFolder,
    input.date.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }),
  );

  return findOrCreateFolder(accessToken, yearFolder, monthFolderName(input.date));
}

function monthFolderWithNumber(date: Date) {
  const monthNumber = date.toLocaleDateString("en-CA", {
    month: "2-digit",
    timeZone: "Asia/Jakarta",
  });

  return `${monthNumber} - ${monthFolderName(date)}`;
}

async function resolveManagerEvidenceFolder(accessToken: string, input: {
  categoryFolder: ManagerUploadCategoryFolder;
  date: Date;
  managerName: string;
}) {
  const kpiRoot = await findOrCreateFolder(accessToken, getRootFolderId(), "KPI MANAGER");
  const managerFolder = await findOrCreateFolder(accessToken, kpiRoot, sanitizeFilePart(input.managerName));
  const yearFolder = await findOrCreateFolder(
    accessToken,
    managerFolder,
    input.date.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }),
  );
  const monthFolder = await findOrCreateFolder(accessToken, yearFolder, monthFolderWithNumber(input.date));
  const dayFolder = await findOrCreateFolder(accessToken, monthFolder, datePrefix(input.date));

  return findOrCreateFolder(accessToken, dayFolder, input.categoryFolder);
}

export async function uploadSalesMarketingEvidence(input: {
  brand?: BillingBrand | null;
  date: Date;
  employeeName: string;
  file: File;
  title: string;
}): Promise<DriveEvidenceUpload | null> {
  if (!assertValidEvidenceFile(input.file)) {
    return null;
  }

  const accessToken = await getAccessToken();
  const folderId = await resolveEvidenceFolder(accessToken, {
    date: input.date,
    employeeName: input.employeeName,
  });
  const fileName = buildSafeFileName({
    brand: input.brand,
    date: input.date,
    employeeName: input.employeeName,
    mimeType: input.file.type,
    originalName: input.file.name,
    title: input.title,
  });
  const boundary = `ops-rj-${randomUUID()}`;
  const fileBuffer = Buffer.from(await input.file.arrayBuffer());
  const metadata = {
    name: fileName,
    parents: [folderId],
  };
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${input.file.type}\r\n\r\n`),
    fileBuffer,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const uploaded = await driveFetch<{
    id: string;
    mimeType?: string;
    name?: string;
    size?: string;
    webViewLink?: string;
  }>(
    accessToken,
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    {
      body,
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      method: "POST",
    },
  );

  return {
    fileId: uploaded.id,
    fileName: uploaded.name ?? fileName,
    fileSize: Number(uploaded.size ?? input.file.size),
    mimeType: uploaded.mimeType ?? input.file.type,
    uploadedAt: new Date(),
    url: uploaded.webViewLink ?? `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}

export async function uploadSalesMarketingManagerFile(input: {
  brand: BillingBrand;
  categoryFolder: ManagerUploadCategoryFolder;
  date: Date;
  file: File;
  managerName: string;
  sequence?: number;
}): Promise<DriveEvidenceUpload | null> {
  if (!assertValidEvidenceFile(input.file)) {
    return null;
  }

  const brandLabel = getBillingBrandLabel(input.brand);
  const fileName = buildManagerSafeFileName({
    brandLabel,
    category: input.categoryFolder,
    date: input.date,
    managerName: input.managerName,
    mimeType: input.file.type,
    sequence: input.sequence,
  });

  if (shouldUseMockDrive()) {
    return {
      fileId: `mock-${randomUUID()}`,
      fileName,
      fileSize: input.file.size,
      mimeType: input.file.type,
      uploadedAt: new Date(),
      url: `mock-drive://${encodeURIComponent(fileName)}`,
    };
  }

  const accessToken = await getAccessToken();
  const folderId = await resolveManagerEvidenceFolder(accessToken, {
    categoryFolder: input.categoryFolder,
    date: input.date,
    managerName: input.managerName,
  });
  const boundary = `ops-rj-${randomUUID()}`;
  const fileBuffer = Buffer.from(await input.file.arrayBuffer());
  const metadata = {
    name: fileName,
    parents: [folderId],
  };
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Type: ${input.file.type}\r\n\r\n`),
    fileBuffer,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const uploaded = await driveFetch<{
    id: string;
    mimeType?: string;
    name?: string;
    size?: string;
    webViewLink?: string;
  }>(
    accessToken,
    `${DRIVE_UPLOAD_URL}?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    {
      body,
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      method: "POST",
    },
  );

  return {
    fileId: uploaded.id,
    fileName: uploaded.name ?? fileName,
    fileSize: Number(uploaded.size ?? input.file.size),
    mimeType: uploaded.mimeType ?? input.file.type,
    uploadedAt: new Date(),
    url: uploaded.webViewLink ?? `https://drive.google.com/file/d/${uploaded.id}/view`,
  };
}
