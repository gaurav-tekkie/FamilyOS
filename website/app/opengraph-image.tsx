import { ImageResponse } from "next/og";

export const alt = "FamilyOS — Protect What Matters. Prepare For What Doesn't.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background: "#0C1C33",
          color: "white",
          padding: "72px",
        }}
      >
        <div style={{ display: "flex", fontSize: 28, letterSpacing: 4 }}>FAMILYOS</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 64, lineHeight: 1.05, maxWidth: 900 }}>Everything your family needs, in one secure place.</div>
          <div style={{ marginTop: 24, fontSize: 28, color: "#8EE0C6" }}>Protect what matters. Prepare for what doesn&apos;t.</div>
        </div>
      </div>
    ),
    size,
  );
}
