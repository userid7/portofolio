export interface SkillGroup {
  label: string;
  items: string[];
}

export const skills: SkillGroup[] = [
  {
    label: "Languages",
    items: ["Python", "C++", "C#", "Golang", "TypeScript", "Rust"],
  },
  {
    label: "AI and LLM",
    items: [
      "RAG",
      "LangGraph",
      "LiteLLM",
      "vLLM",
      "Model Context Protocol (MCP)",
      "Multi-agent systems",
      "Speech recognition and text-to-speech",
    ],
  },
  {
    label: "Backend and DevOps",
    items: [
      "FastAPI",
      "Next.js",
      "REST",
      "WebSocket",
      "RabbitMQ",
      "Docker",
      "CI/CD",
      "Azure",
      "Linux",
      "Git",
    ],
  },
  { label: "Data", items: ["PostgreSQL", "MySQL", "MongoDB", "InfluxDB"] },
  {
    label: "IoT and Embedded",
    items: ["MQTT", "RTOS", "Edge computing", "Zigbee", "ESP32"],
  },
  {
    label: "Practices",
    items: [
      "AI-assisted development (Claude, Google Antigravity)",
      "Code review",
    ],
  },
];
