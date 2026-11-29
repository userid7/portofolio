import { ImageResponse } from "next/og";
import { profile } from "@/data/profile";

export const dynamic = "force-static";
export const alt = `${profile.name}, ${profile.title}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Typographic card in the light palette; uses the renderer's built-in font (no font fetch at build).
export default function Image() {
  const { before, emphasis, after } = profile.headline;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: "#faf8f4",
        color: "#1a1a1a",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: 26,
          color: "#5f5f5f",
          borderTop: "2px solid #1a1a1a",
          paddingTop: 24,
        }}
      >
        <span style={{ color: "#c2410c" }}>00</span>
        <span>&nbsp;/ {profile.title}</span>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 84,
          lineHeight: 1.05,
          letterSpacing: -2,
        }}
      >
        {before + emphasis + after}
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 30,
        }}
      >
        <span>{profile.name}</span>
        <span style={{ color: "#5f5f5f" }}>{profile.location}</span>
      </div>
    </div>,
    size,
  );
}
