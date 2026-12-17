// Reminders are dated one-offs laid out ahead, and opening the app lays out
// more. So when someone goes quiet, they run out on their own, which is what
// "remind you less, then stop" asks for, and no code has to notice an absence.
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { dayKey, sessionPatch } from "@/plan";
import { getState, update } from "@/store";
import { addWin } from "@/wins";

const DAYS_AHEAD = { off: 3, less: 10, same: 30 };

export async function askForReminders() {
  if (Platform.OS === "web") return;
  await Notifications.requestPermissionsAsync().catch(() => null);
  await layOutReminders();
}

export async function layOutReminders() {
  if (Platform.OS === "web") return;
  const s = getState();
  if (!s.setupDone) return;
  if (s.remindersOn === false || !s.reminderLine) {
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => null);
    return;
  }
  const allowed = await Notifications.getPermissionsAsync();
  if (!allowed.granted) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  // No nudge on a day they've already practiced.
  const doneToday = s.sessions.includes(dayKey());
  const now = new Date();
  for (let day = 0; day <= DAYS_AHEAD[s.quietPlan]; day++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, 0, s.remindMinute);
    if (at <= now || (day === 0 && doneToday)) continue;
    await Notifications.scheduleNotificationAsync({
      content: { body: s.reminderLine },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

// A session counts, and today's reminder, if it hasn't fired yet, is taken back.
// It always leaves a little win, named for what they did.
export function countSession(win = "You practiced") {
  update(sessionPatch);
  addWin(win, "practice");
  void layOutReminders().catch(() => null);
}
