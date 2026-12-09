import type { ReactNode } from "react";

/** Shared frame of Impressum and Datenschutz (German, like the other Moon Labs apps). */
export function LegalPage({ title, lede, children }: { title: string; lede?: ReactNode; children: ReactNode }) {
  return (
    <main lang="de" className="mx-auto max-w-3xl px-4 pb-10">
      <article className="panel mt-8 p-6 text-slate-300 md:p-10 [&_a]:text-amber-200 [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-amber-100 [&_h3]:mt-5 [&_h3]:font-semibold [&_h3]:text-slate-100 [&_p]:mt-3 [&_p]:leading-relaxed">
        <p className="chip">Rechtliches</p>
        <h1 className="mt-3 font-display text-3xl font-bold text-[#f6d77b]">{title}</h1>
        {lede && <p className="text-slate-200">{lede}</p>}
        {children}
      </article>
    </main>
  );
}

export function Box({ children }: { children: ReactNode }) {
  return <address className="mt-3 rounded-lg bg-slate-900/70 px-4 py-3 not-italic leading-relaxed">{children}</address>;
}

export function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="mt-3 grid gap-1">
      {rows.map(([k, v]) => (
        <div key={k} className="grid grid-cols-[10rem_1fr] gap-3 rounded-lg bg-slate-900/50 px-4 py-2">
          <dt className="text-slate-400">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
