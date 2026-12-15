// Copied from server/scenes.mjs by scripts/sync-engine.mjs. Edit it there.
// Rehearsal scenes: who is on the other end, and what they need to hear. The
// app shows these and sends one back; the partner plays it. Shared, so the
// picker and the prompt can't drift apart. See design/UX-SPEC.md, section 4.

export const SCENES = [
  { id: "pharmacy", title: "Call the pharmacy", sub: "Refill a prescription", who: "Ana, a pharmacy tech answering the phone", goal: "The caller wants to refill a prescription. You need their full name, their date of birth and what they want refilled, one at a time, then you say when it will be ready.", opener: "Miller Pharmacy, this is Ana. How can I help?" },
  { id: "appointment", title: "Book an appointment", sub: "A phone call to the front desk", who: "Dana, at the front desk of a dentist's office, answering the phone", goal: "The caller wants an appointment. You need their name, what it's for and a day that works. Offer two times and confirm one.", opener: "Good morning, Park Street Dental, this is Dana." },
  { id: "order", title: "Order at the counter", sub: "Coffee, with your name on the cup", who: "a barista at a busy coffee counter", goal: "The customer is ordering. Ask for the size, anything to eat, and a name for the cup, one at a time, then give the total.", opener: "Hi there. What can I get started for you?" },
  { id: "meeting", title: "Introduce yourself", sub: "The first few minutes of a meeting", who: "Priya, running a meeting with some new faces", goal: "Everyone is introducing themselves. You want their name, what they do and what they're working on, then you ask one real follow-up about it.", opener: "Okay, we have a couple of new people today. Do you want to introduce yourself?" },
  { id: "stranger", title: "Ask a stranger", sub: "Directions, or where something is", who: "a store worker stocking a shelf", goal: "Someone is about to ask you for help finding something. Help them, and ask one question back so you point them the right way.", opener: "Hey, were you looking for something?" },
];

export const LISTENERS = ["patient", "ordinary", "brisk"];

const tidy = (x, max) => (typeof x === "string" ? x.replace(/[\u0000-\u001f<>]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

// A known scene by id, or one of their own in a few words. Anything else is null.
export function cleanScene(raw) {
  if (!raw || typeof raw !== "object") return null;
  const listener = LISTENERS.includes(raw.listener) ? raw.listener : "patient";
  const known = SCENES.find((s) => s.id === raw.id);
  if (known) return { id: known.id, who: known.who, goal: known.goal, listener };
  const what = tidy(raw.what, 160);
  return what ? { id: "own", what, where: tidy(raw.where, 80), listener } : null;
}
