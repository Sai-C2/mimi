import { expect, test } from "vitest";
import type { App } from "../../src/app/contract.ts";
import { backupDue } from "../../src/screens/today/BackupNudge.tsx";

const app = (lastBackupAt: string | null, backupSnoozedAt: string | null = null, sessions = 0) => ({ day: "2027-01-18", progress: { sessions: Array(sessions).fill({}), settings: { lastBackupAt, backupSnoozedAt } } }) as unknown as App;
/** Noon on a day, local time. */
const noon = (day: string) => new Date(`${day}T12:00:00`).toISOString();

test("a backup is due on the seventh day, not the eighth", () => {
  expect(backupDue(app(noon("2027-01-12")))).toBeNull();
  expect(backupDue(app(noon("2027-01-11")))).toBe("Your last backup was 7 days ago.");
  expect(backupDue(app(noon("2027-01-10")))).toBe("Your last backup was 8 days ago.");
});
test("without a backup the reminder waits for two sessions, and Later hides it for the day", () => {
  expect([backupDue(app(null, null, 1)), backupDue(app(null, null, 2))]).toEqual([null, "Your progress has no backup yet."]);
  expect([backupDue(app(null, noon("2027-01-18"), 2)), backupDue(app(null, noon("2027-01-17"), 2))]).toEqual([null, "Your progress has no backup yet."]);
});
