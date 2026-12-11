export class AppError extends Error {
  key: string;
  status: number;

  constructor(key: string, status = 400) {
    super(key);
    this.key = key;
    this.status = status;
  }
}

export type ActionResult =
  | { ok: true; id?: string; message?: string; extra?: string; warning?: string; matches?: { id: string; fileId: string; name: string }[] }
  | { ok: false; error: string; matches?: { id: string; fileId: string; name: string }[] };

export function fail(error: unknown): ActionResult {
  if (error instanceof AppError) return { ok: false, error: error.key };
  console.error("Request failed");
  return { ok: false, error: "errors.generic" };
}
