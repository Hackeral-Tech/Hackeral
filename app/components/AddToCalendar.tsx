"use client";

import { Hackathon, longDate } from "@/lib/events";

const stamp = (iso: string) => iso.replaceAll("-", "");

function nextDay(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const clean = (s: string) => s.replaceAll("\\", "\\\\").replaceAll(",", "\\,").replaceAll(";", "\\;").replaceAll("\n", "\\n");

export default function AddToCalendar({ event, primary = true }: { event: Hackathon; primary?: boolean }) {
  const download = () => {
    const url = `${window.location.origin}/event/${event.code}`;
    const body = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Hackeral//Directory//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      `UID:${event.slug}@hackeral`,
      `DTSTAMP:${stamp(event.deadline)}T090000Z`,
      `DTSTART;VALUE=DATE:${stamp(event.start)}`,
      `DTEND;VALUE=DATE:${stamp(nextDay(event.end))}`,
      `SUMMARY:${clean(event.title)}`,
      `LOCATION:${clean(`${event.venue}, ${event.city}`)}`,
      `DESCRIPTION:${clean(`${event.summary} Applications close ${longDate(event.deadline)}.`)}`,
      `URL:${url}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([body], { type: "text/calendar;charset=utf-8" });
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${event.slug}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  };

  return (
    <button className={`btn ${primary ? "btn--primary" : "btn--secondary"} btn--wide tw-w-full`} type="button" onClick={download}>
      Add to calendar
    </button>
  );
}
