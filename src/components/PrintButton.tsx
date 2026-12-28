"use client";

export default function PrintButton({ label = "Print or save as PDF" }: { label?: string }) {
  return <button className="btn print:hidden" onClick={() => window.print()}>{label}</button>;
}
