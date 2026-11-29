import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap py-24">
      <p className="label text-muted">404</p>
      <h1 className="mt-4 font-serif text-h2-sm md:text-h2">
        This page does not exist.
      </h1>
      <p className="mt-6">
        <Link href="/" className="link">
          Back to the home page
        </Link>
      </p>
    </div>
  );
}
