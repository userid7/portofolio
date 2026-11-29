export interface Role {
  title: string;
  company: string;
  start: string;
  end: string;
  /** Short highlight shown under the company, if any. */
  note?: string;
  bullets: string[];
}

/** Newest first. Bullets are taken from the CV, without internal product names. */
export const experience: Role[] = [
  {
    title: "Software Engineer (AI Development)",
    company: "SNT Robotics Indonesia",
    start: "Jul 2026",
    end: "Present",
    bullets: [
      "Full-stack work on an enterprise AI assistant platform: Python/FastAPI backend services, an admin management backend and web front-end features.",
      "Built an AI workspace where an LLM reads workspace files and acts on data through tool calling, with per-feature permissions.",
      "Developed MCP servers with structured output schemas and a token pass-through authentication architecture for per-user access.",
      "Proposed extending the AI product to manufacturing and IoT through a Unified Namespace and MCP.",
    ],
  },
  {
    title: "Software Engineer",
    company: "Fata Organa Solusi",
    start: "Mar 2025",
    end: "Jun 2026",
    bullets: [
      "Developed backend services for a real-time audio analysis engine (ingestion, processing, WebSocket and HTTP delivery).",
      "Implemented an Azure VM scale manager that orchestrates WebSocket backend capacity for production autoscaling.",
      "Prototyped RabbitMQ-based messaging and an auto-scaling architecture.",
      "Built CI/CD pipelines and Docker deployment workflows.",
    ],
  },
  {
    title: "Software Engineer",
    company: "Samsung Research Indonesia",
    start: "Jul 2023",
    end: "Mar 2025",
    note: "Led a team of developers. Employee of the Quarter, Q2 2024.",
    bullets: [
      "Led a team of developers building software for consumer devices (C++, C#, Linux, Tizen).",
      "Coordinated requirements and timelines with international teams.",
      "Ran code reviews, debugging and testing.",
    ],
  },
  {
    title: "Embedded Software Engineer",
    company: "Ravelware Technology",
    start: "May 2021",
    end: "Jul 2023",
    bullets: [
      "Developed industrial IoT embedded software for real-time data processing and edge computing (C++, Python, Golang, RTOS).",
      "Implemented MQTT, HTTPS and WebSocket connectivity and integrated software with IoT hardware.",
      "Joined design reviews and customer engagements to shape solutions for IoT requirements.",
    ],
  },
];
