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
