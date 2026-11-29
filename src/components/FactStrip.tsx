import { facts } from "@/data/profile";

export function FactStrip({ className = "" }: { className?: string }) {
  return (
    <dl className={className}>
      {facts.map((f) => (
        <div key={f.label} className="border-t border-rule py-3">
          <dt className="label text-muted">{f.label}</dt>
          <dd className="mt-1 text-small break-words">
            {f.href ? (
              <a href={f.href} className="link">
                {f.value}
              </a>
            ) : (
              f.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
