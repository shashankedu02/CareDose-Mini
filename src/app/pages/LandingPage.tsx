import { Check, CircleX, TriangleAlert, type LucideIcon } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { en } from "../../shared/i18n/en";
import { DemoBanner } from "../DemoBanner";
import "./landing.css";

const words = en.landing;

const wrap = "mx-auto w-full max-w-5xl px-5";
const focus =
  "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current";
const panel = "rounded-2xl border border-line bg-surface p-6 shadow-sm";
const heading = "text-3xl font-bold tracking-tight text-balance md:text-4xl";

const CHIPS: Record<string, { icon: LucideIcon; tone: string }> = {
  given: { icon: Check, tone: "border-green-800 bg-green-50 text-green-900" },
  overdue: {
    icon: TriangleAlert,
    tone: "border-orange-800 bg-orange-100 text-orange-950",
  },
  missed: { icon: CircleX, tone: "border-danger bg-red-100 text-danger" },
};

/** The Today screen in miniature. A picture: its caption says it is made up. */
function Phone() {
  return (
    <figure className="mx-auto w-full max-w-72">
      <div className="lp-float">
        <div
          aria-hidden="true"
          className="rounded-[2.5rem] border-8 border-black/80 bg-ground text-ink shadow-2xl"
        >
          <div className="mx-auto mt-2 h-1.5 w-16 rounded-full bg-black/70" />
          <p className="mx-3 mt-3 rounded-md bg-banner py-1 text-center text-xs font-semibold text-banner-ink">
            {en.demoBanner}
          </p>
          <p className="px-4 pt-3 text-lg font-bold">{words.mock.today}</p>
          <div className="flex flex-col gap-2 p-3 pb-6">
            {words.mock.rounds.map((dose) => {
              const { icon: Icon, tone } = CHIPS[dose.status]!;
              return (
                <div
                  key={dose.medicine}
                  className="rounded-xl border border-line bg-surface p-3"
                >
                  <p className="text-xs font-semibold text-muted">
                    {dose.time}
                  </p>
                  <p className="text-sm font-bold">{dose.medicine}</p>
                  <p className="text-xs text-muted">{dose.who}</p>
                  <p
                    className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${tone}`}
                  >
                    <Icon size={14} />
                    {en.doses.status[dose.status]}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <figcaption className="mt-4 text-center text-sm text-white">
        {words.mock.caption}
      </figcaption>
    </figure>
  );
}

/**
 * A whole number that counts up once its box is on screen. CSS draws it, and
 * it shows the true value whenever nothing is moving. Read aloud as written.
 */
function Count({ to }: { to: string }) {
  return (
    <>
      <span className="sr-only">{to}</span>
      <span
        aria-hidden="true"
        className="lp-count"
        style={{ "--lp-to": to } as CSSProperties}
      />
    </>
  );
}

/**
 * Lets each `.lp-reveal` box fade and rise as it comes into view. Nothing is
 * hidden unless the browser can bring it back and motion is welcome.
 */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (
      !("IntersectionObserver" in window) ||
      !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches
    ) {
      return;
    }
    const items = [...(root.current?.querySelectorAll(".lp-reveal") ?? [])];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.remove("lp-wait");
          entry.target.classList.add("lp-in");
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.15 },
    );
    for (const item of items) {
      if (item.getBoundingClientRect().top > window.innerHeight) {
        item.classList.add("lp-wait");
      }
      observer.observe(item);
    }
    return () => {
      observer.disconnect();
      for (const item of items) item.classList.remove("lp-wait", "lp-in");
    };
  }, []);
  return root;
}

function Source({ children }: { children: string }) {
  return (
    <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
      {`${words.problem.source} ${children}`}
    </p>
  );
}

/** A large figure. Read aloud and copied as written. */
function Figure({
  value,
  children,
}: {
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <p className="text-5xl font-bold tracking-tight text-accent tabular-nums">
      {value}
      {children}
    </p>
  );
}

function Section({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="py-14 md:py-20">
      <div className={wrap}>
        <h2 id={`${id}-title`} className={heading}>
          {title}
        </h2>
        {lead && <p className="mt-4 max-w-2xl text-lg text-muted">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

/** The public page at "/", for someone who is not signed in. */
export function LandingPage() {
  const { problem, built, design, next, footer } = words;
  const root = useReveal();

  useEffect(() => {
    document.title = `${en.appName} - ${words.eyebrow}`;
  }, []);

  return (
    <div ref={root} className="bg-ground">
      <header className="lp-hero relative overflow-hidden text-white">
        {/* Above the glow, which drifts behind everything. */}
        <div className="relative z-10">
          <DemoBanner />
        </div>
        <div aria-hidden="true" className="lp-glow" />
        <div
          className={`${wrap} relative flex min-h-16 items-center justify-between gap-3 py-3`}
        >
          <p className="text-xl font-bold">{en.appName}</p>
          <Link
            to="/sign-in"
            className={`inline-flex min-h-12 items-center rounded-full border border-white/70 px-5 font-semibold ${focus}`}
          >
            {words.signIn}
          </Link>
        </div>
        <div
          className={`${wrap} relative grid gap-12 pt-8 pb-16 md:grid-cols-[1.3fr_1fr] md:items-center md:pt-16 md:pb-24`}
        >
          <div className="lp-rise">
            <p className="font-semibold text-mint">{words.eyebrow}</p>
            <h1 className="mt-3 text-4xl leading-tight font-bold tracking-tight text-balance md:text-5xl">
              {words.title}
            </h1>
            <p className="mt-5 max-w-xl text-lg text-white/90">{words.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/sign-in"
                className={`inline-flex min-h-12 items-center rounded-full bg-white px-7 font-bold text-deep ${focus}`}
              >
                {words.signIn}
              </Link>
              <a
                href="#built"
                className={`inline-flex min-h-12 items-center rounded-full px-4 font-semibold underline ${focus}`}
              >
                {words.how}
              </a>
            </div>
          </div>
          <Phone />
        </div>
      </header>

      <main>
        <Section id="problem" title={problem.title} lead={problem.lead}>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className={`${panel} lp-reveal`}>
              <Figure value={<Count to={problem.ageing.a} />}>
                <span className="ml-2 text-2xl">{problem.ageing.aUnit}</span>
              </Figure>
              <p className="mt-1">{problem.ageing.aText}</p>
              <div className="mt-5">
                <Figure value={<Count to={problem.ageing.b} />}>
                  <span className="ml-2 text-2xl">{problem.ageing.bUnit}</span>
                </Figure>
              </div>
              <p className="mt-1">{problem.ageing.bText}</p>
              <Source>{problem.ageing.source}</Source>
            </div>
            <div className={`${panel} lp-reveal`}>
              <p className="text-5xl font-bold tracking-tight text-accent tabular-nums">
                {problem.cost.prefix}
                <Count to={problem.cost.figure} />
                <span className="ml-2 text-2xl">{problem.cost.unit}</span>
              </p>
              <p className="mt-1">{problem.cost.text}</p>
              <p className="mt-5 font-semibold">{problem.cost.harm}</p>
              <Source>{problem.cost.source}</Source>
            </div>
            <div className={`${panel} lp-reveal`}>
              <h3 className="font-bold">{problem.many.title}</h3>
              <ul className="mt-3 flex flex-col gap-3">
                {problem.many.items.map((item) => (
                  <li key={item.label} className="flex items-baseline gap-3">
                    <span className="w-24 shrink-0 text-4xl font-bold text-accent tabular-nums">
                      <Count to={item.figure} />%
                    </span>
                    <span className="min-w-0 wrap-anywhere">{item.label}</span>
                  </li>
                ))}
              </ul>
              <Source>{problem.many.source}</Source>
            </div>
            <div className={`${panel} lp-reveal`}>
              <p className="inline-block rounded-full bg-banner px-3 py-1 text-sm font-bold text-banner-ink">
                {problem.hospitals.tag}
              </p>
              <div className="mt-3">
                <Figure value={problem.hospitals.figure} />
              </div>
              <p className="mt-1">{problem.hospitals.text}</p>
              <Source>{problem.hospitals.source}</Source>
            </div>
          </div>
          <p className="lp-reveal mt-6 border-l-4 border-accent pl-4 text-lg font-semibold">
            {problem.gap}
          </p>
        </Section>

        <div className="bg-surface">
          <Section id="built" title={built.title}>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {built.steps.map((step, index) => (
                <li key={step.title} className={`${panel} lp-reveal`}>
                  <span
                    aria-hidden="true"
                    className="flex size-10 items-center justify-center rounded-full bg-accent font-bold text-white"
                  >
                    {index + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                  <p className="mt-2 text-muted">{step.text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {built.more.map((item) => (
                <div key={item.title} className={`${panel} lp-reveal`}>
                  <h3 className="text-lg font-bold">{item.title}</h3>
                  <p className="mt-2 text-muted">{item.text}</p>
                </div>
              ))}
            </div>
            <h3 className="mt-10 text-xl font-bold">{built.rolesTitle}</h3>
            <dl className="mt-4 grid gap-4 md:grid-cols-3">
              {built.roles.map((role) => (
                <div key={role.title} className="border-t-2 border-accent pt-3">
                  <dt className="font-bold">{role.title}</dt>
                  <dd className="mt-1 text-muted">{role.text}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>

        <div className="bg-deep text-white">
          <section aria-labelledby="design-title" className="py-14 md:py-20">
            <div className={wrap}>
              <h2 id="design-title" className={heading}>
                {design.title}
              </h2>
              <ul className="mt-8 grid gap-3 md:grid-cols-2">
                {design.points.map((point) => (
                  <li
                    key={point}
                    className="lp-reveal flex gap-3 rounded-xl border border-white/20 p-4"
                  >
                    <Check
                      aria-hidden="true"
                      className="mt-0.5 shrink-0 text-mint"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <p className="lp-reveal mt-8 text-2xl font-bold text-balance">
                {design.trail}
              </p>
              <p className="mt-3 text-white/90">{design.limit}</p>
            </div>
          </section>
        </div>

        <Section id="next" title={next.title}>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {next.items.map((item) => (
              <li
                key={item.title}
                className="lp-reveal rounded-2xl border-2 border-dashed border-line p-6"
              >
                <h3 className="text-lg font-bold">{item.title}</h3>
                <p className="mt-2 text-muted">{item.text}</p>
              </li>
            ))}
          </ul>
        </Section>
      </main>

      <footer className="border-t border-line bg-surface py-10">
        <div className={`${wrap} flex flex-col gap-2`}>
          <p className="text-lg font-bold text-accent">{footer.team}</p>
          <p>{footer.college}</p>
          <p>{footer.reviewer}</p>
          <p className="mt-3 font-bold">{footer.rules}</p>
          <p className="text-sm text-muted">{footer.scope}</p>
        </div>
      </footer>
    </div>
  );
}
