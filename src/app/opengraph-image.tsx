import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Oopa: rentals across the Philippines";

const VIEW = `<svg xmlns="http://www.w3.org/2000/svg" width="510" height="630" viewBox="0 0 510 630"><path fill="#dfe0d6" d="M0 0h510v630H0z"/><circle cx="350" cy="190" r="62" fill="#b9573f"/><path fill="#7b8c98" d="M0 440C120 380 190 300 232 216q12-12 26 0C300 300 380 390 510 440z"/><path fill="#a9b39b" d="M0 420c160-30 330 20 510-14v224H0z"/><path fill="#8b9a78" d="M0 470c160-30 330 24 510-10v170H0z"/><path fill="#506247" d="M0 530c160-26 330 20 510-8v108H0z"/></svg>`;

export default function OgImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", background: "#f5f5f0", color: "#292a25" }}>
        <div style={{ width: 690, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 60px 0 80px" }}>
          <div style={{ fontSize: 88 }}>Oopa</div>
          <div style={{ fontSize: 44, marginTop: 24, lineHeight: 1.25 }}>Apartments, condos and rooms for rent across the Philippines</div>
          <div style={{ fontSize: 28, marginTop: 28, color: "#525349" }}>See rent, deposit and utilities upfront</div>
        </div>
        <img alt="" width={510} height={630} src={`data:image/svg+xml,${encodeURIComponent(VIEW)}`} />
      </div>
    ),
    size,
  );
}
