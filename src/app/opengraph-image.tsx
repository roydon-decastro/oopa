import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Athom: rentals across the Philippines";

// The house picture on the home page, as a small JPG (this image maker can't read WebP).
const house = () => readFile(join(process.cwd(), "public/images/share.jpg"), "base64");

export default async function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#eef1ee", color: "#000001" }}>
        <div style={{ width: 690, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 60px 0 80px" }}>
          <div style={{ fontSize: 88 }}>Athom</div>
          <div style={{ fontSize: 44, marginTop: 24, lineHeight: 1.25 }}>Apartments, condos and rooms for rent across the Philippines</div>
          <div style={{ fontSize: 28, marginTop: 28, color: "#4a514b" }}>See rent, deposit and utilities upfront</div>
        </div>
        <img alt="" width={510} height={630} src={`data:image/jpeg;base64,${await house()}`} />
      </div>
    ),
    size,
  );
}
