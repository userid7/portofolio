export interface Profile {
  name: string;
  /** The hero's big title. */
  title: string;
  location: string;
  email: string;
  linkedin: string;
  languages: string[];
  /** Short greeting beside the hero title. */
  intro: string;
  /** One line under the greeting; also the site description. */
  heroSub: string;
  aboutTitle: string;
  about: string;
  focus: string[];
  education: string;
  cvPath: string;
  /** shortcut: placeholder until the Cloudflare domain is known; used for canonical, sitemap and JSON-LD. */
  siteUrl: string;
}

export const profile: Profile = {
  name: "Hanan Abiyyi",
  title: "Software Engineer",
  location: "Jakarta, Indonesia",
  email: "abiyyihanan@gmail.com",
  linkedin: "https://www.linkedin.com/in/hanan-abiyyi",
  languages: ["English", "Indonesian", "Japanese (business)"],
  intro: "Hi, I'm Hanan, a software engineer in Jakarta.",
  heroSub:
    "Electrical engineering background. I work where software meets hardware.",
  aboutTitle: "I like knowing what happens under the code.",
  about:
    "I studied electrical engineering, so I like knowing how the hardware under my code behaves. I've written embedded C++ for IoT devices, programs for robots and drones, backend services in Go and Python, desktop software in C#, and lately LLM applications that use tools to work with real data. I'm happiest on teams that ship carefully and keep learning.",
  focus: [
    "Backend and real-time services",
    "Embedded, IoT and robotics software",
    "LLM applications with tool calling",
  ],
  education:
    "Bachelor of Electrical Engineering, Hasanuddin University, Indonesia",
  cvPath: "/Hanan_Abiyyi_CV.pdf",
  siteUrl: "https://example.com",
};

/** Facts shown under the hero. */
export const facts: { label: string; value: string; href?: string }[] = [
  { label: "Based in", value: profile.location },
  { label: "Languages", value: profile.languages.join(", ") },
  { label: "Email", value: profile.email, href: `mailto:${profile.email}` },
];
