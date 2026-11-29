import { ImageResponse } from "next/og";
import { profile } from "@/data/profile";

export const dynamic = "force-static";
export const alt = `${profile.name}, ${profile.title}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Typographic card in the v2 light palette; uses the renderer's built-in font (no font fetch at build).
export default function Image() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: "#ffffff",
        color: "#111111",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          alignSelf: "flex-start",
          gap: 12,
          border: "2px solid #111111",
          borderRadius: 999,
          padding: "10px 22px",
          fontSize: 22,
          fontWeight: 500,
          lineHeight: 1,
        }}
      >
        <span
          style={{
            width: 10,
            height: 10,
            borderRadius: 999,
            background: "#f2c200",
          }}
        />
        <span>{profile.name}</span>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 150,
          fontWeight: 500,
          lineHeight: 0.92,
          letterSpacing: -6,
        }}
      >
        {profile.title}
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 30,
          lineHeight: 1.35,
          color: "#5e5e5b",
        }}
      >
        {profile.heroSub}
      </div>
    </div>,
    size,
  );
}
