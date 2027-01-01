import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

const CHANNEL_ID = "scholarstep-study";
const DAILY_GREETING_ID = 8101;
const DAILY_STUDY_ID = 8102;
// Exam dates are intentionally not hard-coded. Countdown reminders must use
// dates confirmed by the examination authority and maintained by an admin.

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
  const managedIds = new Set([DAILY_GREETING_ID, DAILY_STUDY_ID]);
  const old = pending.notifications.filter((item) => managedIds.has(item.id));
  if (old.length) await LocalNotifications.cancel({ notifications: old.map(({ id }) => ({ id })) });

  const notifications = [
    {
      id: DAILY_GREETING_ID,
      title: "Good morning! Ready for today's progress?",
      body: "Have you planned your CBT practice today? Even a short session can help you prepare for your examination.",
      channelId: CHANNEL_ID,
      schedule: { on: { hour: 8, minute: 0 }, allowWhileIdle: true },
      extra: { kind: "daily-greeting" },
    },
    ...(includeStudyReminder ? [{
      id: DAILY_STUDY_ID,
      title: "Have you done your CBT today?",
      body: "Try a few questions, review what you missed and see how much you have improved. Your preparation is building one day at a time.",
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
   ];

  await LocalNotifications.schedule({ notifications });
  return { native: true, granted: true, scheduled: notifications.length };
}

export async function sendScholarStepTestNotification() {
  if (!Capacitor.isNativePlatform()) {
    if (!("Notification" in window)) return { granted: false };
    let permission = Notification.permission;
    if (permission === "default") permission = await Notification.requestPermission();
    if (permission !== "granted") return { granted: false };
    new Notification("ScholarStep notifications are working", {
      body: "You are ready to receive study reminders and important updates.",
      icon: "/icon.svg",
    });
    return { granted: true, native: false };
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
  if (permission.display !== "granted") return { granted: false, native: true };

  const pending = await LocalNotifications.getPending();
  const oldTest = pending.notifications.filter((item) => item.id === 8103);
  if (oldTest.length) await LocalNotifications.cancel({ notifications: oldTest.map(({ id }) => ({ id })) });
  await LocalNotifications.schedule({
    notifications: [{
      id: 8103,
      title: "ScholarStep notifications are working",
      body: "You are ready to receive study reminders and important updates.",
      channelId: CHANNEL_ID,
      schedule: { at: new Date(Date.now() + 5000), allowWhileIdle: true },
      extra: { kind: "notification-test" },
    }],
  });
  return { granted: true, native: true };
}

export async function cancelScholarStepNotifications() {
  if (!Capacitor.isNativePlatform()) return;
  const pending = await LocalNotifications.getPending();
  const managedIds = new Set([DAILY_GREETING_ID, DAILY_STUDY_ID]);
  const old = pending.notifications.filter((item) => managedIds.has(item.id));
  if (old.length) await LocalNotifications.cancel({ notifications: old.map(({ id }) => ({ id })) });
}
