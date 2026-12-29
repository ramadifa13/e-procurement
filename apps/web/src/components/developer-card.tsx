'use client';

import { useState } from 'react';
import { ExternalLink, Github, UserRound, X } from 'lucide-react';

export function DeveloperCard() {
  const [open, setOpen] = useState(false);

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open && (
        <section
          id="developer-card"
          aria-label="About the developer"
          className="mb-3 w-[min(20rem,calc(100vw-2.5rem))] rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-full bg-teal-50 text-teal-700">
                <UserRound size={21} aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold">Rama</p>
                <p className="text-sm text-slate-500">Creator of E-Procurement</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close developer information"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-600">
            Interested in the application or a collaboration? Reach out through GitHub.
          </p>
          <a
            href="https://github.com/ramadifa13"
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-ink px-3.5 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
          >
            <Github size={17} aria-hidden="true" />
            GitHub · @ramadifa13
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </section>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="developer-card"
        onClick={() => setOpen((current) => !current)}
        className="ml-auto flex min-h-12 items-center gap-2 rounded-full bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-teal-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-300"
      >
        {open ? <X size={18} aria-hidden="true" /> : <UserRound size={18} aria-hidden="true" />}
        <span>{open ? 'Close' : 'About the developer'}</span>
      </button>
    </div>
  );
}
