import { format } from "date-fns";

export function formatPickupSchedule(pickupDate: string, pickupTime: string) {
  const normalizedTime = pickupTime.trim().slice(0, 5);
  const parsed = new Date(`${pickupDate}T${normalizedTime}:00`);
  if (Number.isNaN(parsed.getTime())) {
    return `${pickupDate} at ${pickupTime}`;
  }
  return `${format(parsed, "MMM d, yyyy")} at ${format(parsed, "h:mm a")}`;
}

