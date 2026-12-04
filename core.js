import path from "node:path";

export const ACTIONS = [
  "create_note",
  "append_note",
  "update_note",
  "read_note",
  "list_notes",
  "delete_note",
  "calculate",
  "respond"
];

export function safeFilename(value) {
  if (typeof value !== "string") throw new Error("A filename is required.");
  const cleaned = path.basename(value.trim()).replace(/[^a-zA-Z0-9._-]/g, "-");
  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new Error("That filename is not valid.");
  }
  return cleaned.endsWith(".txt") ? cleaned : `${cleaned}.txt`;
}

export function validatePlan(plan) {
  if (!plan || typeof plan !== "object" || !ACTIONS.includes(plan.action)) {
    throw new Error("The model returned an unsupported action.");
  }
  for (const key of ["filename", "content", "expression", "message"]) {
    if (typeof plan[key] !== "string") throw new Error(`Invalid ${key} value.`);
    if (plan[key].length > 5000) throw new Error(`${key} is too long.`);
  }
  if (["create_note", "append_note", "update_note"].includes(plan.action) && (!plan.filename.trim() || !plan.content.trim())) {
    throw new Error("A filename and note content are required.");
  }
  if (["read_note", "delete_note"].includes(plan.action) && !plan.filename.trim()) {
    throw new Error("A filename is required.");
  }
  if (plan.action === "calculate" && !plan.expression.trim()) throw new Error("An expression is required.");
  return plan;
}

export function calculate(expression) {
  const value = expression.trim();
  if (value.length > 100 || !/^[0-9+\-*/().%\s]+$/.test(value)) {
    throw new Error("Only basic arithmetic is allowed.");
  }
  // The allowlist above excludes names, strings, assignments, and property access.
  const result = Function(`"use strict"; return (${value})`)();
  if (typeof result !== "number" || !Number.isFinite(result)) {
    throw new Error("The calculation did not produce a finite number.");
  }
  return result;
}

export function contextualPlan(request, history, selectedNote = "") {
  const emptyPlan = { filename: "", content: "", expression: "", message: "" };
  const lastAssistant = [...history].reverse().find((item) => item.role === "assistant")?.text || "";

  if (/which note.*read|specify which note.*read/i.test(lastAssistant) && request.length <= 120) {
    return validatePlan({ ...emptyPlan, action: "read_note", filename: request });
  }

  const filenames = selectedNote
    ? [selectedNote]
    : [...new Set(lastAssistant.match(/[a-zA-Z0-9._-]+\.txt\b/g) || [])];
  if (filenames.length !== 1) return null;

  if (/^(?:please\s+)?(?:add|append|include)\s+/i.test(request)) {
    const content = request
      .replace(/^(?:please\s+)?(?:add|append|include)\s+/i, "")
      .replace(/\s+to\s+(?:it|that|this note)$/i, "")
      .trim();
    if (content) return validatePlan({ ...emptyPlan, action: "append_note", filename: filenames[0], content });
  }

  const replacement = request.match(/^(?:please\s+)?(?:replace|rewrite|update)(?:\s+(?:the\s+)?(?:note|contents?|it))?\s+with\s+([\s\S]+)$/i)?.[1]?.trim();
  if (replacement) {
    return validatePlan({ ...emptyPlan, action: "update_note", filename: filenames[0], content: replacement });
  }

  if (!/\b(it|that|one)\b/i.test(request)) return null;
  if (/\b(read|open|show|content)/i.test(request)) {
    return validatePlan({ ...emptyPlan, action: "read_note", filename: filenames[0] });
  }
  if (/\b(delete|remove)/i.test(request)) {
    return validatePlan({ ...emptyPlan, action: "delete_note", filename: filenames[0] });
  }
  return null;
}
