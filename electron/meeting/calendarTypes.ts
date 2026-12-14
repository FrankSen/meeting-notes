/** Minimal calendar snapshot types required by meetingNotesContext.ts (no calendar integration). */
export interface MatchableAttendee {
  email?: string;
  displayName?: string;
  name?: string;
  organizer?: boolean;
  self?: boolean;
  responseStatus?: string;
  response?: string;
}

export interface CalendarEventSnapshot {
  id?: string;
  title?: string;
  startTime?: string;
  endTime?: string;
  timeZone?: string;
  description?: string;
  organizer?: MatchableAttendee;
  attendees?: MatchableAttendee[];
}

export function cleanEventDescription(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);
}
