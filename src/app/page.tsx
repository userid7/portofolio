import { About } from "@/components/About";
import { Contact } from "@/components/Contact";
import { Experience } from "@/components/Experience";
import { Hero } from "@/components/Hero";
import { Lab } from "@/components/lab/Lab";
import { Work } from "@/components/Work";

export default function Home() {
  return (
    <>
      <Hero />
      <About />
      <Work />
      <Lab />
      <Experience />
      <Contact />
    </>
  );
}
