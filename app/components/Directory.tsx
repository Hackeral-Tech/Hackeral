"use client";

import { useMemo, useState } from "react";
import { Hackathon, eventState } from "@/lib/events";
import EventRow from "./EventRow";

const OPEN_STATES = new Set(["open", "closing", "live"]);

const selectClass =
  "tw-h-11 tw-w-full tw-appearance-none tw-rounded-full tw-border tw-border-white/10 tw-bg-[#141614] tw-pl-4 tw-pr-9 tw-text-sm tw-text-white/80 tw-transition-colors hover:tw-border-white/25 focus:tw-border-white/40 focus:tw-outline-none";

function Select({
  label,
  allLabel,
  value,
  onChange,
  options,
  width,
}: {
  label: string;
  allLabel: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  width: string;
}) {
  return (
    <span className={`tw-relative tw-block ${width}`}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={selectClass}>
        <option value="All">{allLabel}</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className="tw-pointer-events-none tw-absolute tw-right-3.5 tw-top-1/2 tw-h-3 tw-w-3 -tw-translate-y-1/2 tw-text-white/40"
      >
        <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export default function Directory({
  events,
  cities,
  tracks: curated,
}: {
  events: Hackathon[];
  cities: string[];
  tracks?: string[];
}) {
  const [q, setQ] = useState("");
  const [city, setCity] = useState("All");
  const [track, setTrack] = useState("All");
  const [format, setFormat] = useState("All");
  const [year, setYear] = useState("All");
  const [status, setStatus] = useState("Applications open");

  const tracks = useMemo(
    () => curated ?? Array.from(new Set(events.flatMap((e) => e.tracks))).sort(),
    [events, curated],
  );

  /* The season is read from the listings, never assumed. A 2027 call and a 2026 call
     coexist; the filter decides which one the builder wants to see. */
  const years = useMemo(
    () => Array.from(new Set(events.map((e) => e.start.slice(0, 4)))).sort(),
    [events],
  );

  const term = q.trim().toLowerCase();
  const shown = events
    .filter((e) => {
      const kind = eventState(e).kind;
      if (status === "Applications open" && !OPEN_STATES.has(kind)) return false;
      if (status === "Closed" && kind !== "closed") return false;
      if (status === "Finished" && kind !== "finished") return false;
      if (year !== "All" && !e.start.startsWith(year)) return false;
      if (city !== "All" && e.city !== city) return false;
      if (track !== "All" && !e.tracks.includes(track)) return false;
      if (format !== "All" && e.format !== format) return false;
      if (!term) return true;
      const hay = [
        e.title,
        e.city,
        e.state,
        e.summary,
        e.code,
        e.format,
        e.organizer.name,
        ...e.tracks,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    })
    .sort((a, b) => a.deadline.localeCompare(b.deadline));

  const active = q !== "" || city !== "All" || track !== "All" || format !== "All" || year !== "All" || status !== "Applications open";

  const clear = () => {
    setQ("");
    setCity("All");
    setTrack("All");
    setFormat("All");
    setYear("All");
    setStatus("Applications open");
  };

  return (
    <div>
      <div className="tw-flex tw-flex-col tw-gap-3 tw-pb-6 lg:tw-flex-row lg:tw-items-center">
        <label htmlFor="dir-q" className="tw-relative tw-block tw-flex-1 tw-min-w-[240px]">
          <span className="tw-sr-only">Search hackathons</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="tw-pointer-events-none tw-absolute tw-left-4 tw-top-1/2 tw-h-4 tw-w-4 -tw-translate-y-1/2 tw-text-white/35"
          >
            <circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M13 13l4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            id="dir-q"
            type="search"
            value={q}
            autoComplete="off"
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search calls, cities, tracks"
            className="tw-h-11 tw-w-full tw-rounded-full tw-border tw-border-white/10 tw-bg-white/[0.03] tw-pl-11 tw-pr-4 tw-text-sm tw-text-white tw-transition-colors placeholder:tw-text-white/35 hover:tw-border-white/20 focus:tw-border-white/40 focus:tw-outline-none"
          />
        </label>

        <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
          <Select
            label="Filter by city"
            allLabel="All cities"
            value={city}
            onChange={setCity}
            options={cities}
            width="tw-w-[150px]"
          />
          <Select
            label="Filter by track"
            allLabel="All tracks"
            value={track}
            onChange={setTrack}
            options={tracks}
            width="tw-w-[160px]"
          />
          <Select
            label="Filter by format"
            allLabel="All formats"
            value={format}
            onChange={setFormat}
            options={["In person", "Remote", "Hybrid"]}
            width="tw-w-[150px]"
          />
          <Select
            label="Filter by year"
            allLabel="All years"
            value={year}
            onChange={setYear}
            options={years}
            width="tw-w-[130px]"
          />
          <Select
            label="Filter by status"
            allLabel="All statuses"
            value={status}
            onChange={setStatus}
            options={["Applications open", "Closed", "Finished"]}
            width="tw-w-[180px]"
          />

          <span aria-live="polite" className="tw-ml-1 tw-text-xs tw-text-white/45">
            {shown.length} {status === "Applications open" ? "open" : "shown"}
          </span>
          {active && (
            <button
              type="button"
              onClick={clear}
              className="tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-text-white/70 tw-underline tw-underline-offset-4 hover:tw-text-lime"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {shown.length > 0 ? (
        <div className="tw-border-t tw-border-white/10">
          {shown.map((e) => (
            <EventRow event={e} key={e.code} />
          ))}
        </div>
      ) : (
        <div className="tw-border-t tw-border-white/10 tw-py-16 tw-text-white/45">
          <p className="tw-m-0 tw-mb-4">
            {term ? `No calls match “${q.trim()}”.` : "No open calls with those filters."}
          </p>
          <button
            type="button"
            className="tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-text-white/80 tw-underline tw-underline-offset-4 hover:tw-text-lime"
            onClick={clear}
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}
