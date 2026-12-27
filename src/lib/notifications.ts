import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

const CHANNEL_ID = "scholarstep-study";
const DAILY_GREETING_ID = 8101;
const DAILY_STUDY_ID = 8102;
const JAMB_NOTIFICATION_IDS = [8201, 8202, 8203, 8204, 8205, 8301, 8302, 8303, 8304];

const mockDate = { year: 2027, month: 2, day: 20 };
const utmeStartDate = { year: 2027, month: 3, day: 15 };

function localDate(year: number, month: number, day: number, hour = 8, minute = 0) {
  return new Date(year, month - 1, day, hour, minute, 0, 0);
}

function daysBefore(date: { year: number; month: number; day: number }, days: number) {
  const result = new Date(date.year, date.month - 1, date.day);
  result.setDate(result.getDate() - days);
  return result;
}

function createJambReminders() {
  const now = Date.now();
  const items: Array<{ id: number; title: string; body: string; at: Date }> = [];
  const addCountdown = (
    prefix: number,
    date: { year: number; month: number; day: number },
    eventName: string,
    leadDays: number[],
  ) => {
    leadDays.forEach((lead, index) => {
      const day = lead === 0
        ? new Date(date.year, date.month - 1, date.day)
        : daysBefore(date, lead);
      const at = localDate(day.getFullYear(), day.getMonth() + 1, day.getDate(), lead === 0 ? 7 : 8);
      if (at.getTime() <= now) return;
      const label = lead === 0 ? "today" : `in ${lead} day${lead === 1 ? "" : "s"}`;
      items.push({
        id: prefix + index,
        title: lead === 0 ? `${eventName} is here` : `${eventName} is ${label}`,
        body: lead === 0
          ? `Stay calm, follow your exam slip and arrive prepared. You have worked towards this.`
          : `Your ${eventName.toLowerCase()} is ${label}. Review key topics, practise calmly and get enough rest.`,
        at,
      });
    });
  };

  addCountdown(8201, mockDate, "JAMB Mock UTME", [14, 7, 3, 1, 0]);
  addCountdown(8301, utmeStartDate, "2027 UTME period begins", [7, 3, 1, 0]);
  return items;
}

export async function isNativeNotificationPermissionGranted() {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const result = await LocalNotifications.checkPermissions();
    return result.display === "granted";
  } catch {
    return false;
  }
}

export async function requestAndScheduleScholarStepNotifications(studyTime = "18:00", includeStudyReminder = true) {
  if (!Capacitor.isNativePlatform()) {
    if ("Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission();
    }
    return { native: false, granted: "Notification" in window && Notification.permission === "granted" };
  }

  await LocalNotifications.createChannel({
    id: CHANNEL_ID,
    name: "Study reminders",
    description: "Daily encouragement and examination preparation reminders",
    importance: 4,
    visibility: 1,
    sound: "default",
    vibration: true,
  });

  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") permission = await LocalNotifications.requestPermissions();
  if (permission.display !== "granted") return { native: true, granted: false };

  const pending = await LocalNotifications.getPending();
  const managedIds = new Set([DAILY_GREETING_ID, DAILY_STUDY_ID, ...JAMB_NOTIFICATION_IDS]);
  const old = pending.notifications.filter((item) => managedIds.has(item.id));
  if (old.length) await LocalNotifications.cancel({ notifications: old.map(({ id }) => ({ id })) });

  const notifications = [
    {
      id: DAILY_GREETING_ID,
      title: "Good morning from ScholarStep",
      body: "A new day is a fresh opportunity. Take a moment for prayer or quiet reflection, then take one small step towards your goal.",
      channelId: CHANNEL_ID,
      schedule: { on: { hour: 8, minute: 0 }, allowWhileIdle: true },
      extra: { kind: "daily-greeting" },
    },
    ...(includeStudyReminder ? [{
      id: DAILY_STUDY_ID,
      title: "Your ScholarStep study time",
      body: "Pause for a focused study session. Read a topic, practise a few questions and remember that steady effort matters.",
      channelId: CHANNEL_ID,
      schedule: {
        on: {
          hour: Math.max(0, Math.min(23, Number(studyTime.split(":")[0] || 18))),
          minute: Math.max(0, Math.min(59, Number(studyTime.split(":")[1] || 0))),
        },
        allowWhileIdle: true,
      },
      extra: { kind: "daily-study" },
    }] : []),
    ...createJambReminders().map((item) => ({
      id: item.id,
      title: item.title,
      body: item.body,
      channelId: CHANNEL_ID,
      schedule: { at: item.at, allowWhileIdle: true },
      extra: { kind: "jamb-countdown" },
    })),
  ];

  await LocalNotifications.schedule({ notifications });
  return { native: true, granted: true, scheduled: notifications.length };
}

export async function cancelScholarStepNotifications() {
  if (!Capacitor.isNativePlatform()) return;
  const pending = await LocalNotifications.getPending();
  const managedIds = new Set([DAILY_GREETING_ID, DAILY_STUDY_ID, ...JAMB_NOTIFICATION_IDS]);
  const old = pending.notifications.filter((item) => managedIds.has(item.id));
  if (old.length) await LocalNotifications.cancel({ notifications: old.map(({ id }) => ({ id })) });
}
