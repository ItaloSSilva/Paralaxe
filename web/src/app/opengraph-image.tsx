import { ImageResponse } from "next/og";

export const alt = "Paralaxe · Dois planos. Zero ilusão.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#121315",
          backgroundImage:
            "radial-gradient(circle at 50% 42%, rgba(0, 168, 107, 0.14) 0%, rgba(18, 19, 21, 0) 60%)",
          fontFamily: "sans-serif",
        }}
      >
        {/* Official interlocking diamonds + emerald center */}
        <svg
          width="280"
          height="230"
          viewBox="0 0 68 56"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <polygon
            points="25,8 45,28 25,48 5,28"
            stroke="#F5F5F0"
            strokeWidth="5.2"
            strokeLinejoin="miter"
          />
          <polygon
            points="43,8 63,28 43,48 23,28"
            stroke="#52565E"
            strokeWidth="5.2"
            strokeLinejoin="miter"
          />
          <line
            x1="40.5"
            y1="32.5"
            x2="28"
            y2="45"
            stroke="#F5F5F0"
            strokeWidth="5.2"
            strokeLinecap="butt"
          />
          <polygon points="34,21.5 27.5,28 34,34.5" fill="#00A86B" />
          <polygon points="34,21.5 40.5,28 34,34.5" fill="#007A4D" />
        </svg>

        <div
          style={{
            marginTop: 22,
            fontSize: 82,
            fontWeight: 700,
            letterSpacing: "-0.03em",
            color: "#F5F5F0",
            display: "flex",
          }}
        >
          Paralaxe
        </div>

        <div
          style={{
            marginTop: 14,
            fontSize: 28,
            fontWeight: 500,
            color: "#9CA0AB",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <span>Dois planos. Zero ilusão.</span>
          <span style={{ color: "#00A86B" }}>·</span>
          <span style={{ color: "#10B981" }}>FIIs vs. IPCA &amp; Selic</span>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
