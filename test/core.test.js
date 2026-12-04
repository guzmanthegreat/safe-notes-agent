import test from "node:test";
import assert from "node:assert/strict";
import { calculate, contextualPlan, safeFilename, validatePlan } from "../core.js";

test("safeFilename prevents directory traversal", () => {
  assert.equal(safeFilename("../../secret"), "secret.txt");
  assert.equal(safeFilename("class notes"), "class-notes.txt");
});

test("calculate only allows arithmetic", () => {
  assert.equal(calculate("(18 * 4) + 7"), 79);
  assert.throws(() => calculate("process.exit()"), /basic arithmetic/);
});

test("validatePlan rejects unsupported actions", () => {
  const base = { filename: "", content: "", expression: "", message: "" };
  assert.throws(() => validatePlan({ ...base, action: "run_shell" }), /unsupported/);
  assert.equal(validatePlan({ ...base, action: "list_notes" }).action, "list_notes");
});

test("contextualPlan resolves a follow-up about the only listed note", () => {
  const history = [{ role: "assistant", text: "Saved notes:\nshopping_list.txt" }];
  const plan = contextualPlan("read me the contents of it", history);
  assert.equal(plan.action, "read_note");
  assert.equal(plan.filename, "shopping_list.txt");
});

test("contextualPlan uses a filename supplied after a clarification", () => {
  const history = [{ role: "assistant", text: "Which note would you like me to read?" }];
  const plan = contextualPlan("shopping_list", history);
  assert.equal(plan.action, "read_note");
  assert.equal(plan.filename, "shopping_list");
});

test("contextualPlan appends to the selected note", () => {
  const plan = contextualPlan("Add eggs, milk, and cheese", [], "grocery_list.txt");
  assert.equal(plan.action, "append_note");
  assert.equal(plan.filename, "grocery_list.txt");
  assert.equal(plan.content, "eggs, milk, and cheese");
});

test("contextualPlan replaces the selected note contents", () => {
  const plan = contextualPlan("Replace the note with oat milk", [], "grocery_list.txt");
  assert.equal(plan.action, "update_note");
  assert.equal(plan.filename, "grocery_list.txt");
  assert.equal(plan.content, "oat milk");
});
