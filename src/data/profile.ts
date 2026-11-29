export interface Profile {
  name: string;
  title: string;
  location: string;
  email: string;
  linkedin: string;
  languages: string[];
  /** Hero H1, split so one phrase can be set in italic. */
  headline: { before: string; emphasis: string; after: string };
  heroSub: string;
  about: string;
  focus: string[];
  education: string;
  cvPath: string;
  /** shortcut: placeholder until the real domain is known; used for canonical, sitemap and JSON-LD. */
  siteUrl: string;
}

export const profile: Profile = {
  name: "Hanan Abiyyi",
  title: "Software Engineer / AI Engineer",
  location: "Jakarta, Indonesia",
  email: "abiyyihanan@gmail.com",
  linkedin: "https://www.linkedin.com/in/hanan-abiyyi",
  languages: ["English", "Indonesian", "Japanese (business)"],
  headline: {
    before: "I build AI that does ",
    emphasis: "useful work",
    after: ".",
  },
  heroSub:
    "Software and AI engineer in Jakarta. LLM tool calling, real-time systems and small models that run at the edge.",
  about:
    "I started in embedded and industrial IoT, moved into real-time backend systems, and now build LLM applications that act on real data through tool calling. I have led a developer team at Samsung Research Indonesia and worked with international and Japanese-speaking teams. I like systems that are small, observable and honest about what they can do.",
  focus: [
    "LLM applications and tool calling (MCP)",
    "Real-time audio and speech systems",
    "Edge and IoT",
  ],
  education:
    "Bachelor of Electrical Engineering, Hasanuddin University, Indonesia",
  cvPath: "/Hanan_Abiyyi_CV.pdf",
  siteUrl: "https://example.com",
};

/** Facts shown in the hero strip (and repeated in About on mobile). */
export const facts: { label: string; value: string; href?: string }[] = [
  { label: "Based in", value: profile.location },
  { label: "Experience", value: "5+ years, embedded to LLM" },
  { label: "Languages", value: profile.languages.join(", ") },
  { label: "Email", value: profile.email, href: `mailto:${profile.email}` },
];
