import {
  appendStoredNote,
  createStoredNote,
  deleteStoredNote,
  firebaseReady,
  listStoredNotes,
  logStoredAction,
  readStoredNote,
  replaceStoredNote
} from "./firebase-client.js";

const form = document.querySelector("#agent-form");
const input = document.querySelector("#request");
const submit = document.querySelector("#send-button");
const messages = document.querySelector("#messages");
const suggestions = document.querySelector("#suggestions");
const savedNotes = document.querySelector("#saved-notes");
const notesCount = document.querySelector("#notes-count");
const conversationHistory = [];
let currentNotes = [];
let selectedNote = null;
let pendingCreate = null;

const actionLabels = {
  create_note: "Create note",
  append_note: "Add to note",
  update_note: "Edit note",
  read_note: "Read note",
  list_notes: "List notes",
  delete_note: "Delete note",
  calculate: "Calculate",
  respond: "Answer"
};

function readableAction(action) {
  if (actionLabels[action]) return actionLabels[action];
  const words = String(action || "Done").replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function readableNoteName(filename) {
  return String(filename).replace(/\.txt$/i, "").replaceAll("_", " ").replaceAll("-", " ");
}

function friendlyText(text) {
  return String(text).replace(/([a-zA-Z0-9._-]+\.txt)\b/g, (filename) => readableNoteName(filename));
}

function directPlan(action, filename = "", content = "") {
  return { action, filename, content, expression: "", message: "" };
}

function resetComposer() {
  input.value = "";
  input.placeholder = "Message Safe Notes…";
  input.style.height = "auto";
}

function addUserTurn(text) {
  addMessage("user", friendlyText(text));
  conversationHistory.push({ role: "user", text });
  suggestions?.remove();
}

function startCreateFlow(title = "", userText = "") {
  if (userText) addUserTurn(userText);
  pendingCreate = title ? { stage: "content", title } : { stage: "title", title: "" };
  addMessage(
    "assistant",
    title ? `What would you like ${readableNoteName(title)} to say?` : "What would you like to call the note?"
  );
  input.placeholder = title ? "Type the note contents…" : "Type a title…";
  input.value = "";
  input.focus();
}

function startSelectedNotePrompt(prefix) {
  pendingCreate = null;
  input.value = prefix;
  input.placeholder = "Message Safe Notes…";
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

function renderNotesState(message, buttonLabel, handler) {
  savedNotes.replaceChildren();
  const state = document.createElement("div");
  state.className = "notes-state";
  const copy = document.createElement("p");
  copy.textContent = message;
  state.append(copy);
  if (buttonLabel) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = buttonLabel;
    button.addEventListener("click", handler);
    state.append(button);
  }
  savedNotes.append(state);
}

function renderNotes(notes) {
  currentNotes = [...new Set(notes)].sort();
  if (selectedNote && !currentNotes.includes(selectedNote)) selectedNote = null;
  notesCount.textContent = currentNotes.length;
  if (!currentNotes.length) {
    renderNotesState("No notes yet.", "Create your first note", () => startCreateFlow("", "Create a note"));
    return;
  }

  savedNotes.replaceChildren();
  currentNotes.forEach((filename) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `saved-note${filename === selectedNote ? " selected" : ""}`;
    button.textContent = readableNoteName(filename);
    button.title = `Open ${readableNoteName(filename)}`;
    if (filename === selectedNote) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => openNote(filename));
    savedNotes.append(button);
  });
  if (selectedNote) {
    const actions = document.createElement("div");
    actions.className = "selected-note-actions";
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "Add to note";
    add.addEventListener("click", () => startSelectedNotePrompt("Add "));
    const replace = document.createElement("button");
    replace.type = "button";
    replace.textContent = "Replace contents";
    replace.addEventListener("click", () => startSelectedNotePrompt("Replace the note with "));
    actions.append(add, replace);
    savedNotes.append(actions);
  }
}

function openNote(filename) {
  pendingCreate = null;
  resetComposer();
  selectedNote = filename;
  renderNotes(currentNotes);
  run({
    request: `Open ${readableNoteName(filename)}`,
    plan: directPlan("read_note", filename)
  });
}

async function refreshNotes() {
  try {
    await firebaseReady;
    renderNotes(await listStoredNotes());
  } catch {
    if (currentNotes.length) return;
    notesCount.textContent = "!";
    renderNotesState("Could not load your notes.", "Try again", refreshNotes);
  }
}

function safeFilename(value) {
  const cleaned = String(value || "").trim().split(/[\\/]/).pop().replace(/[^a-zA-Z0-9._-]/g, "-");
  if (!cleaned || cleaned === "." || cleaned === "..") throw new Error("That note title is not valid.");
  return cleaned.endsWith(".txt") ? cleaned : `${cleaned}.txt`;
}

function calculate(expression) {
  const value = String(expression).trim();
  if (value.length > 100 || !/^[0-9+\-*/().%\s]+$/.test(value)) throw new Error("Only basic arithmetic is allowed.");
  const result = Function(`"use strict"; return (${value})`)();
  if (typeof result !== "number" || !Number.isFinite(result)) throw new Error("The calculation did not produce a finite number.");
  return result;
}

async function executePlan(plan) {
  switch (plan.action) {
    case "create_note": {
      const filename = safeFilename(plan.filename);
      await createStoredNote(filename, plan.content);
      return `Created ${filename}`;
    }
    case "append_note": {
      const filename = safeFilename(plan.filename);
      await appendStoredNote(filename, plan.content);
      return `Added to ${filename}:\n${plan.content}`;
    }
    case "update_note": {
      const filename = safeFilename(plan.filename);
      await replaceStoredNote(filename, plan.content);
      return `Updated ${filename}:\n${plan.content}`;
    }
    case "read_note": {
      const filename = safeFilename(plan.filename);
      return `${filename}:\n${await readStoredNote(filename)}`;
    }
    case "list_notes": {
      const files = await listStoredNotes();
      return files.length ? `Saved notes:\n${files.join("\n")}` : "No notes have been saved yet.";
    }
    case "delete_note": {
      const filename = safeFilename(plan.filename);
      await deleteStoredNote(filename);
      return `Deleted ${filename}`;
    }
    case "calculate": return `${plan.expression} = ${calculate(plan.expression)}`;
    case "respond": return plan.message;
    default: throw new Error("That action is not supported.");
  }
}

function noteFilesFromResult(result) {
  if (!result.startsWith("Saved notes:\n")) return [];
  return result.split("\n").slice(1).map((name) => name.trim()).filter((name) => name.endsWith(".txt"));
}

function resultFilename(result, verb) {
  return result.match(new RegExp(`^${verb} ([a-zA-Z0-9._-]+\\.txt)$`, "i"))?.[1] || null;
}

function updateNotesFromAction(action, result) {
  if (action === "list_notes") {
    renderNotes(noteFilesFromResult(result));
    return;
  }
  if (action === "create_note") {
    const filename = resultFilename(result, "Created");
    if (filename) {
      selectedNote = filename;
      renderNotes([...currentNotes, filename]);
    }
    return;
  }
  if (action === "read_note") {
    const filename = result.split("\n")[0].replace(/:$/, "");
    if (filename.endsWith(".txt")) {
      selectedNote = filename;
      renderNotes([...currentNotes, filename]);
    }
    return;
  }
  if (["append_note", "update_note"].includes(action)) {
    const filename = result.match(/^(?:Added to|Updated) ([a-zA-Z0-9._-]+\.txt):/i)?.[1];
    if (filename) {
      selectedNote = filename;
      renderNotes([...currentNotes, filename]);
    }
    return;
  }
  if (action === "delete_note") {
    const filename = resultFilename(result, "Deleted");
    if (filename) {
      if (selectedNote === filename) selectedNote = null;
      renderNotes(currentNotes.filter((name) => name !== filename));
    }
  }
}

function readableResult(action, result, plan = {}) {
  if (action === "list_notes") {
    const files = noteFilesFromResult(result);
    if (!files.length) return "You don’t have any notes yet. Create one whenever you’re ready.";
    return `I found ${files.length} saved ${files.length === 1 ? "note" : "notes"}. You can open ${files.length === 1 ? "it" : "them"} from the sidebar.`;
  }
  if (action === "create_note") {
    const filename = resultFilename(result, "Created");
    const name = filename ? readableNoteName(filename) : "your note";
    return plan.content ? `Created ${name}.\n\n${plan.content}` : `Created ${name}.`;
  }
  if (action === "read_note") {
    const [firstLine, ...content] = result.split("\n");
    if (firstLine.endsWith(":")) {
      return `${readableNoteName(firstLine.slice(0, -1))}\n\n${content.join("\n")}`;
    }
  }
  if (action === "append_note") {
    const match = result.match(/^Added to ([a-zA-Z0-9._-]+\.txt):\n([\s\S]*)$/i);
    return match ? `Added to ${readableNoteName(match[1])}:\n\n${match[2]}` : friendlyText(result);
  }
  if (action === "update_note") {
    const match = result.match(/^Updated ([a-zA-Z0-9._-]+\.txt):\n([\s\S]*)$/i);
    return match ? `Updated ${readableNoteName(match[1])}:\n\n${match[2]}` : friendlyText(result);
  }
  if (action === "delete_note") {
    const filename = resultFilename(result, "Deleted");
    return filename ? `Deleted ${readableNoteName(filename)}.` : friendlyText(result);
  }
  return friendlyText(result);
}

function scrollToLatest() {
  messages.scrollTop = messages.scrollHeight;
}

function addMessage(role, text, options = {}) {
  const row = document.createElement("div");
  row.className = `message ${role}${options.kind ? ` ${options.kind}` : ""}`;

  if (role === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "S";
    row.append(avatar);
  }

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  if (options.action) {
    const label = document.createElement("span");
    label.className = "action-label";
    label.textContent = readableAction(options.action);
    bubble.append(label);
  }
  const copy = document.createElement("p");
  copy.textContent = text;
  bubble.append(copy);
  row.append(bubble);
  messages.append(row);
  scrollToLatest();
  return bubble;
}

function addTyping() {
  const row = document.createElement("div");
  row.className = "message assistant typing";
  row.innerHTML = '<div class="avatar" aria-hidden="true">S</div><div class="bubble"><i></i><i></i><i></i></div>';
  messages.append(row);
  scrollToLatest();
  return row;
}

document.querySelectorAll("[data-example], [data-action]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.action === "create_note") {
      startCreateFlow("", "Create a note");
      return;
    }
    if (button.dataset.action === "list_notes") {
      run({ request: "Show my notes", plan: directPlan("list_notes") });
      return;
    }
    input.value = button.dataset.example;
    input.focus();
  });
});

async function run(payload, showUserMessage = true) {
  const request = payload.request;
  const priorHistory = conversationHistory.slice(-10);
  if (showUserMessage) {
    addMessage("user", friendlyText(request));
    conversationHistory.push({ role: "user", text: request });
    input.value = "";
    input.style.height = "auto";
    suggestions?.remove();
  }

  submit.disabled = true;
  const typing = addTyping();

  try {
    let plan = payload.plan;
    if (!plan) {
      const response = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request, history: priorHistory, selectedNote })
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "The task could not be completed.");
      plan = body.plan;
    }
    typing.remove();

    if (plan.action === "delete_note" && payload.confirmed !== true) {
      const name = readableNoteName(plan.filename);
      const confirmation = `Delete ${name}? This cannot be undone.`;
      const bubble = addMessage("assistant", confirmation, { kind: "confirm", action: plan.action });
      conversationHistory.push({ role: "assistant", text: confirmation });
      const actions = document.createElement("div");
      actions.className = "confirm-actions";
      const cancel = document.createElement("button");
      cancel.className = "confirm-button secondary";
      cancel.textContent = "Cancel";
      const confirm = document.createElement("button");
      confirm.className = "confirm-button";
      confirm.textContent = "Delete";

      cancel.addEventListener("click", () => {
        actions.remove();
        addMessage("assistant", `Okay, I kept ${name}.`);
      });
      confirm.addEventListener("click", () => {
        cancel.disabled = true;
        confirm.disabled = true;
        confirm.textContent = "Deleting…";
        run({ request: `Delete ${name}`, plan, confirmed: true }, false);
      });
      actions.append(cancel, confirm);
      bubble.append(actions);
    } else {
      const result = await executePlan(plan);
      updateNotesFromAction(plan.action, result);
      addMessage("assistant", readableResult(plan.action, result, plan), { action: plan.action });
      conversationHistory.push({ role: "assistant", text: result });
      logStoredAction(plan.action, "success", result).catch(() => {});
    }
  } catch (error) {
    typing.remove();
    addMessage("assistant", friendlyText(error.message), { kind: "error", action: "Error" });
    logStoredAction(payload.plan?.action || "respond", "error", error.message).catch(() => {});
  } finally {
    submit.disabled = false;
    input.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const request = input.value.trim();
  if (!request) return;

  if (pendingCreate) {
    addUserTurn(request);
    if (/^cancel$/i.test(request)) {
      pendingCreate = null;
      resetComposer();
      addMessage("assistant", "Okay, I canceled the new note.");
      return;
    }
    if (pendingCreate.stage === "title") {
      pendingCreate = { stage: "content", title: request };
      resetComposer();
      input.placeholder = "Type the note contents…";
      addMessage("assistant", `What would you like ${readableNoteName(request)} to say?`);
      input.focus();
      return;
    }
    const title = pendingCreate.title;
    pendingCreate = null;
    resetComposer();
    run({ request: `Create ${readableNoteName(title)}`, plan: directPlan("create_note", title, request) }, false);
    return;
  }

  const simpleCreate = request.match(/^create (?:a |the )?(?:new )?note(?: called (.+))?$/i);
  if (simpleCreate && !/\s+(?:with|containing|that says)\s+/i.test(request)) {
    startCreateFlow(simpleCreate[1]?.trim() || "", request);
    return;
  }
  run({ request });
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 130)}px`;
});

refreshNotes();
