export interface Project {
  slug: string;
  title: string;
  category: string;
  summary: string;
  problem: string;
  built: string;
  stack: string[];
  outcome: string;
}

export const projects: Project[] = [
  {
    slug: "ai-workspace",
    title: "An AI workspace that can act on your data",
    category: "LLM / Tool calling",
    summary:
      "Chat that reads workspace files and updates tasks through tools, with per-feature permissions and AI document generation.",
    problem:
      "Teams wanted an assistant that works inside their workflow instead of a chat box that only answers questions.",
    built:
      "Full-stack work on an enterprise AI assistant platform: Python and FastAPI backend services, an admin management backend, web front-end features, a workspace chat that answers from files and controls data (such as Kanban tasks) through tool calling, per-feature tools and permissions, and AI-driven document generation.",
    stack: ["Python", "FastAPI", "Next.js", "MCP"],
    outcome:
      "Users can ask the workspace chat about their files and have it update their tasks, within the tools and permissions enabled for each feature.",
  },
  {
    slug: "mcp-secure-access",
    title: "MCP servers and secure access",
    category: "LLM / Security",
    summary:
      "MCP servers with structured outputs and a token pass-through design for per-user access.",
    problem:
      "Tools exposed to an LLM must respect each user's identity and permissions.",
    built:
      "MCP servers that expose workspace actions as LLM tools with structured output schemas, plus a token pass-through authentication architecture for secure per-user access.",
    stack: ["Python", "FastMCP", "Token-based auth"],
    outcome:
      "Each tool call the LLM makes carries the requesting user's own token, so it can only act with that user's access.",
  },
  {
    slug: "speech-translation",
    title: "Speech translation for desktop and Android",
    category: "Real-time",
    summary:
      "On-premise two-way translation with live audio capture and voice activity detection.",
    problem:
      "Front-desk style conversations need translation that runs on site, with natural turn taking.",
    built:
      "Contributed to real-time speech translation products for desktop and Android, including a Next.js front end for on-premise two-way translation (audio capture and voice activity detection).",
    stack: ["Next.js", "TypeScript", "Audio streaming"],
    outcome:
      "The on-premise front end captures audio and uses voice activity detection to handle turn taking between two speakers.",
  },
  {
    slug: "drone-command-center",
    title: "A drone command center and IoT demos",
    category: "IoT / Demo",
    summary:
      "A web console to control and monitor drones, plus IoT solutions combined with AI, built as product showcases.",
    problem: "Prospects need to see an idea working, not read about it.",
    built:
      "Demo applications for product showcases: a drone control and monitoring command center, LLM and RAG demos, speech translation and voice demos, and IoT solutions combined with AI.",
    stack: ["Web", "IoT", "AI"],
    outcome:
      "Product showcases run on working demos, from drone control and monitoring to IoT solutions combined with AI.",
  },
  {
    slug: "realtime-audio-backend",
    title: "Real-time audio analysis backend",
    category: "Backend / Cloud",
    summary:
      "A real-time audio analysis service with an Azure VM scale manager for autoscaling.",
    problem: "WebSocket workloads need capacity that follows demand.",
    built:
      "Backend services for a real-time audio analysis engine (ingestion, processing, WebSocket and HTTP delivery), an Azure VM scale manager that orchestrates WebSocket backend capacity, RabbitMQ-based messaging prototypes, and CI/CD with Docker.",
    stack: ["Python", "C++", "WebSocket", "RabbitMQ", "Docker", "Azure"],
    outcome:
      "WebSocket backend capacity is orchestrated by the Azure VM scale manager, and releases ship through Docker-based CI/CD.",
  },
];

export interface OtherProject {
  name: string;
  summary: string;
  stack: string[];
}

/** Smaller projects from the CV, shown as a compact list without detail pages. */
export const otherProjects: OtherProject[] = [
  {
    name: "Multi-agent AI framework",
    summary:
      "A LangGraph agent graph with swappable agent configurations on a self-hosted Qwen model.",
    stack: ["Python", "LangGraph", "vLLM", "LiteLLM"],
  },
  {
    name: "Package dimension scanner",
    summary:
      "Depth-camera object detection that cut dimensioning time by threefold.",
    stack: ["Python", "OpenCV"],
  },
  {
    name: "IoT manufacturing process monitoring",
    summary: "Real-time monitoring with sensors and edge devices.",
    stack: ["Python", "MQTT", "InfluxDB", "Grafana"],
  },
];
