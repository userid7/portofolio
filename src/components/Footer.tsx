import { profile } from "@/data/profile";

export function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="wrap label flex flex-wrap justify-between gap-2 py-8 text-muted">
        <p>
          &copy; {new Date().getFullYear()} {profile.name}
        </p>
        <p>Built with Next.js</p>
      </div>
    </footer>
  );
}
