import Link from "next/link";
import SceneArt from "./SceneArt";
import { formatPHP } from "@/lib/format";
import { PROPERTY_TYPES } from "@/lib/ph";
import { opensLabel } from "@/lib/visibility";
import { GENDER_LABEL, type Gender } from "@/lib/dorm";

const typeLabel = Object.fromEntries(PROPERTY_TYPES) as Record<string, string>;

export type CardProperty = {
  id: string;
  title: string;
  type: string;
  monthlyRentPhp: number;
  nightlyRatePhp?: number | null;
  status: string;
  vacantFrom: string | null;
  availableFrom: string | null;
  bedrooms: number;
  bathrooms: number;
  floorAreaSqm: number | null;
  barangay: string | null;
  city: string;
  province: string;
  photos: { url: string }[];
  unitLabel?: string | null;
  bedsTotal?: number | null;
  bedsTaken?: number;
  genderPolicy?: Gender | null;
  building?: { name: string; photos: { url: string }[]; genderPolicy?: Gender | null } | null;
};

export default function PropertyCard({ p }: { p: CardProperty }) {
  const cover = p.photos[0] ?? p.building?.photos[0];
  const perBed = p.bedsTotal != null;
  const opens = opensLabel(p);
  const free = perBed ? Math.max(0, p.bedsTotal! - (p.bedsTaken ?? 0)) : 0;
  const gender = p.type === "commercial" || p.type === "bnb" ? null : p.genderPolicy ?? p.building?.genderPolicy;
  return (
    <Link href={`/listings/${p.id}`} className="group block">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-100">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover.url} alt="" className="h-full w-full object-cover" />
        ) : (
          <>
            <SceneArt seed={p.id} type={p.type} />
            <span className="absolute right-3 bottom-3 rounded bg-white/90 px-2 py-0.5 text-xs text-slate-700">No photo yet</span>
          </>
        )}
      </div>
      <div className="pt-4">
        <h3 className="line-clamp-1 font-display text-xl group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">{p.title}</h3>
        <p className="mt-1 line-clamp-1 text-sm text-slate-600">{[p.barangay, p.city, p.province].filter(Boolean).join(", ")}</p>
        <p className="mt-0.5 text-sm text-slate-600">
          {perBed ? (
            <>
              {typeLabel[p.type]} · <span className="text-emerald-700">{free || !opens ? `${free} of ${p.bedsTotal} beds free` : "1 bed opening up"}</span>
              {gender && gender !== "any" ? ` · ${GENDER_LABEL[gender]}` : ""}
            </>
          ) : (
            <>
              {typeLabel[p.type]}{p.type === "commercial" ? "" : ` · ${p.bedrooms === 0 ? "Studio" : `${p.bedrooms} BR`}`} · {p.bathrooms} bath
              {p.floorAreaSqm ? ` · ${p.floorAreaSqm} sqm` : ""}
              {gender && gender !== "any" ? ` · ${GENDER_LABEL[gender]}` : ""}
            </>
          )}
        </p>
        <p className="mt-3 text-lg font-semibold">
          {formatPHP(p.type === "bnb" ? p.nightlyRatePhp ?? 0 : p.monthlyRentPhp)}<span className="text-sm font-normal text-slate-500">{p.type === "bnb" ? "/night" : `${perBed ? "/bed" : ""}/month`}</span>
        </p>
        {opens && <p className="mt-2 w-fit rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-900">{opens}</p>}
      </div>
    </Link>
  );
}
