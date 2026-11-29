import { About } from "@/components/About";
import { Experience } from "@/components/Experience";
import { Hero } from "@/components/Hero";
import { Work } from "@/components/Work";

export default function Home() {
  return (
    <>
      <Hero />
      <About />
      <Work />
      {/* The Lab (3D factory) is added in a later milestone. */}
      <Experience />
    </>
  );
}
