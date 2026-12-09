import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  Scale,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { Footer } from '../components/layout/Footer';
import { StatusBadge } from '../components/common/StatusBadge';
import { fetchHealth } from '../services/auth.api';
import { useAuth } from '../context/AuthContext';
import type { HealthStatus } from '../types/auth.types';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'Multimodal Intake & Privacy Scrub',
    desc: 'Upload photos and approximate map location. EXIF GPS is stripped automatically and hidden ownership secrets stay encrypted.',
    icon: <MapPin className="h-5 w-5 text-violet-600 dark:text-violet-400" />,
  },
  {
    step: '02',
    title: 'Hybrid Intelligent Matching',
    desc: 'Combines Gemini vision/description semantics with category, attribute overlap, geographic distance, and timeline hard filters.',
    icon: <Sparkles className="h-5 w-5 text-violet-600 dark:text-violet-400" />,
  },
  {
    step: '03',
    title: 'FindMate Recovery Agent',
    desc: 'Automatically retrieves candidates, generates hidden-detail verification questions, logs every step, and notifies both parties.',
    icon: <Bot className="h-5 w-5 text-violet-600 dark:text-violet-400" />,
  },
  {
    step: '04',
    title: 'Human-Approved Handover',
    desc: 'Ownership requires passing hidden-detail checks plus explicit finder approval before masked chat unlocks or pickup OTP issues.',
    icon: <ShieldCheck className="h-5 w-5 text-violet-600 dark:text-violet-400" />,
  },
];

const SCORE_WEIGHTS = [
  { label: 'Image Similarity', weight: '35%', width: 'w-[35%]' },
  { label: 'Description Semantics', weight: '25%', width: 'w-[25%]' },
  { label: 'Attribute Overlap', weight: '15%', width: 'w-[15%]' },
  { label: 'Geographic Distance', weight: '15%', width: 'w-[15%]' },
  { label: 'Time Proximity', weight: '10%', width: 'w-[10%]' },
];

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);

  useEffect(() => {
    fetchHealth()
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 dark:bg-[#070D1F]">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-violet-950 py-20 text-white sm:py-28">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-violet-500/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 h-80 w-80 rounded-full bg-indigo-500/15 blur-3xl"
          />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl animate-fade-in">
              <div className="mb-6 inline-flex flex-wrap items-center gap-2 rounded-full border border-violet-400/30 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-violet-100 backdrop-blur-sm">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                <span>AI-Powered Lost &amp; Found with Human-in-the-Loop Verification</span>
                {health && (
                  <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] text-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    API Online
                  </span>
                )}
              </div>

              <h1 className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Reunite lost items with{' '}
                <span className="bg-gradient-to-r from-violet-300 via-fuchsia-200 to-white bg-clip-text text-transparent">
                  verifiable intelligence.
                </span>
              </h1>

              <p className="mt-6 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
                FindMate AI analyzes item photos and descriptions, scores lost-and-found matches transparently, challenges claimants using hidden ownership details, and coordinates safe handovers without exposing private contact data.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-950/50 transition hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-400"
                >
                  {isAuthenticated ? 'Go to Your Workspace' : 'Create Free Account'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/browse"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/15"
                >
                  Browse Items
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl px-4 py-3.5 text-sm font-semibold text-slate-200 transition hover:text-white"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Workflow Section */}
        <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <StatusBadge label="FindMate Recovery Agent" variant="violet" />
              <h2 className="mt-3 font-display text-2xl font-bold text-navy-900 sm:text-3xl dark:text-white">
                Autonomous workflow, human-approved outcomes
              </h2>
            </div>
            <p className="max-w-md text-sm text-slate-600 dark:text-slate-400">
              Every step—from image feature extraction to verification evaluation—is logged to an auditable timeline.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="group rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md dark:border-slate-800 dark:bg-navy-900/70 dark:hover:border-violet-700"
              >
                <div className="mb-4 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 dark:bg-violet-950/60">
                    {item.icon}
                  </div>
                  <span className="font-mono text-xs font-bold text-slate-400 dark:text-slate-500">
                    {item.step}
                  </span>
                </div>
                <h3 className="text-base font-bold text-navy-900 dark:text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Hybrid Scoring & Security Section */}
        <section
          id="matching"
          className="border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-navy-950/60"
        >
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8 dark:border-slate-800 dark:bg-navy-900/60">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-navy-900 dark:text-white">
                  Transparent Hybrid Match Scoring
                </h3>
                <StatusBadge label="0–100 Confidence" variant="navy" />
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Candidates first pass strict temporal, category, and geographic radius hard filters before weighted scoring:
              </p>

              <div className="mt-6 space-y-4">
                {SCORE_WEIGHTS.map((signal) => (
                  <div key={signal.label}>
                    <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>{signal.label}</span>
                      <span className="text-violet-600 dark:text-violet-400">{signal.weight}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-navy-800">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r from-navy-800 to-violet-600 ${signal.width}`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                <Scale className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  <strong>Investigative Principle:</strong> AI matching is an investigative aid, not proof of ownership.
                </span>
              </div>
            </div>

            <div id="security" className="flex flex-col justify-center space-y-5">
              <StatusBadge label="Security & Privacy Built In" variant="emerald" dot />
              <h3 className="font-display text-2xl font-bold text-navy-900 sm:text-3xl dark:text-white">
                Hidden identifiers stay hidden until ownership is verified.
              </h3>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Public browse cards only show non-sensitive AI summaries and approximate map areas. Serial numbers, contents, lock-screen hints, and scratches are stored separately with Row-Level Security and used solely to challenge claimants.
              </p>

              <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>JWT authentication with strict <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-navy-800">user</code> / <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-navy-800">admin</code> RBAC and Supabase RLS.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" />
                  <span>Maximum 2 verification attempts before automatic claim lock and admin escalation.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Eye className="mt-0.5 h-4 w-4 shrink-0 text-navy-700 dark:text-violet-300" />
                  <span>Contact details masked in chat until explicit finder approval and handover authorization.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
