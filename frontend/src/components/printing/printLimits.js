export const SCM_PRINT_MAX_ROWS = 5000;
export const SCM_PRINT_ROWS_CHUNK = 500;
export const SCM_PRINT_RETRY_ROW_LADDER = [2000, 1000, 500, 250, 100];

const PRINT_TEXT_CONTROL_CHARS = /[\u0000-\u001F\u007F\u200B-\u200D\uFEFF\uFE0F]/g;

export function clampPrintText(value, maxChars = 2000) {
  if (value === null || value === undefined) {
    return "";
  }

  const text = String(value).replace(PRINT_TEXT_CONTROL_CHARS, " ").trim();

  if (!Number.isFinite(maxChars) || maxChars <= 0 || text.length <= maxChars) {
    return text;
  }

  return `${text.slice(0, Math.max(0, maxChars - 1))}…`;
}
