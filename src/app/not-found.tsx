import Link from "next/link";

export default function NotFound() {
  return (
    <div className="wrap py-24">
      <p className="pill">404</p>
      <h1 className="mt-5 text-h2 font-medium tracking-[-0.02em]">
        This page does not exist.
      </h1>
      <p className="mt-6">
        <Link href="/" className="link inline-flex min-h-11 items-center">
          Back to the home page
        </Link>
      </p>
    </div>
  );
}
