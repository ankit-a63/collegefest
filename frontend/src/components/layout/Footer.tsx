import React from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MapPin, Phone, Mail, Sparkles } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#040712] text-slate-300">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="space-y-3 md:col-span-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600">
              <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
            </span>
            <span className="font-display text-lg font-bold text-white">FESTORA 2027</span>
          </div>
          <p className="text-sm text-slate-300">
            Cultural Fest cum Technical Fest 2027 • <strong>13 &amp; 14 February 2027</strong>
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            Official Campus Fest of <strong>Government Polytechnic Bansdeeh, Ballia</strong> (Government
            Polytechnic Banshdeeh, Ballia — Approved by AICTE, Affiliated to BTEUP, operated under PPP
            model by Prerna Group).
          </p>
          <div className="space-y-1.5 pt-2 text-xs text-slate-400">
            <p className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
              Husainabad, Banshdeeh, Ballia, Uttar Pradesh – 277219
            </p>
            <p className="flex items-center gap-2">
              <Phone className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              +91-967135-6324
            </p>
            <p className="flex items-center gap-2">
              <Mail className="h-3.5 w-3.5 text-fuchsia-400" aria-hidden="true" />
              admissions@gpballia.com • principal@gpballia.com
            </p>
          </div>
        </div>

        <div className="space-y-2.5 text-sm">
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-white">
            Festival Portals
          </h2>
          <ul className="space-y-2 text-xs text-slate-400">
            <li><Link to="/activate" className="hover:text-white">Unique Code Activation</Link></li>
            <li><Link to="/events" className="hover:text-white">Cultural &amp; Technical Events</Link></li>
            <li><Link to="/star-night" className="hover:text-white">Star Night (14 Feb 2027)</Link></li>
            <li><Link to="/food-court" className="hover:text-white">Digital Food Court</Link></li>
            <li><Link to="/login" className="hover:text-white">Student / Staff / Vendor Login</Link></li>
          </ul>
        </div>

        <div className="space-y-2.5 text-sm">
          <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-white">
            Institutional Links
          </h2>
          <ul className="space-y-2 text-xs text-slate-400">
            <li>
              <a
                href="https://gpballia.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sky-300 hover:underline"
              >
                Official College Website (gpballia.com)
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </li>
            <li>Principal: Mr. Abhishek Anand</li>
            <li>Tagline: Two Days. One Campus. Countless Memories.</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-slate-400 space-y-1">
        <p>© 2027 FESTORA • Government Polytechnic Bansdeeh, Ballia. Prepaid Campus Fest Management Platform.</p>
        <p className="font-medium text-amber-300">
          Designed &amp; Developed by <strong className="text-white">Ankit Singh</strong> • 3rd Year, Branch: Computer Science &amp; Engineering
        </p>
      </div>
    </footer>
  );
}
