import { format } from "date-fns";

export function formatPickupTimeTo12Hour(raw: string): string {
  const input = raw.trim();
  if (!input) return "";

  const amPmMatch = input.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([AaPp][Mm])$/);
  if (amPmMatch) {
    const hour = Number(amPmMatch[1]) % 12 || 12;
    const minute = amPmMatch[2];
    const period = amPmMatch[3].toUpperCase();
    return `${hour}:${minute} ${period}`;
  }

  const twentyFourMatch = input.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (twentyFourMatch) {
    const rawHour = Number(twentyFourMatch[1]);
    const minute = twentyFourMatch[2];
    if (Number.isNaN(rawHour) || rawHour < 0 || rawHour > 23) return input;
    const period = rawHour >= 12 ? "PM" : "AM";
    const hour12 = rawHour % 12 || 12;
    return `${hour12}:${minute} ${period}`;
  }

  return input;
}

export function formatPickupSchedule(pickupDate: string, pickupTime: string) {
  const normalizedTime = pickupTime.trim().slice(0, 5);
  const parsed = new Date(`${pickupDate}T${normalizedTime}:00`);
  if (Number.isNaN(parsed.getTime())) {
    return `${pickupDate} at ${formatPickupTimeTo12Hour(pickupTime)}`;
  }
  return `${format(parsed, "MMM d, yyyy")} at ${format(parsed, "h:mm a")}`;
}
