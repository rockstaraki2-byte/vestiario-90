"use client";

import Image from "next/image";
import { useState } from "react";

const FALLBACK_COLORS = ["#155a38", "#9b2d35", "#183e70", "#9b6414", "#5c347c", "#14655e", "#713a2d", "#3d4e6d"] as const;

type BadgeSourceStage = "primary" | "candidate" | "lookup" | "failed";
type BadgeSourceState = { key: string; stage: BadgeSourceStage; loaded: boolean };

export function teamBadgeInitials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean).filter(word => !/^(de|do|da|das|dos|the|fc|cf|ec|sc|ac|afc|club|clube)$/i.test(word));
  if (!words.length) return "V90";
  if (words.length === 1) return words[0].slice(0, 3).toLocaleUpperCase("pt-BR");
  return words.slice(0, 3).map(word => word[0]).join("").toLocaleUpperCase("pt-BR");
}

function fallbackColor(name: string, supplied?: string) {
  if (supplied && /^#[0-9a-f]{3,8}$/i.test(supplied)) return supplied;
  let hash = 0;
  for (const character of name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length];
}

function contrastColor(color: string) {
  const full = color.length === 4 ? `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}` : color;
  const rgb = full.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!rgb) return "#f4f7f5";
  const luminance = rgb.slice(1).map(value => Number.parseInt(value, 16)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance > 150 ? "#101613" : "#f4f7f5";
}

export default function TeamBadge({ name, src, transfermarktId, kind = "club", size = 28, color, className }: {
  name: string;
  src?: string;
  transfermarktId?: string | number;
  kind?: "club" | "nation";
  size?: number;
  color?: string;
  className?: string;
}) {
  const usableSource = src && src !== "/generic-club.svg" ? src : "";
  const numericTransfermarktId = Number(transfermarktId);
  const candidateSource = kind === "club" && Number.isSafeInteger(numericTransfermarktId) && numericTransfermarktId > 0
    ? `https://tmssl.akamaized.net/images/wappen/head/${numericTransfermarktId}.png`
    : "";
  const sourceKey = `${kind}:${name}:${usableSource}:${candidateSource}`;
  const [sourceState, setSourceState] = useState<BadgeSourceState>({ key: "", stage: "lookup", loaded: false });
  const initialStage: BadgeSourceStage = usableSource ? "primary" : candidateSource ? "candidate" : "lookup";
  const stage = sourceState.key === sourceKey ? sourceState.stage : initialStage;
  const loaded = sourceState.key === sourceKey && sourceState.loaded;
  const imageSource = stage === "primary"
    ? usableSource
    : stage === "candidate"
      ? candidateSource
    : stage === "lookup"
      ? `/api/team-badge?kind=${kind}&name=${encodeURIComponent(name)}`
      : "";
  const background = fallbackColor(name, color);
  const frameStyle = {
    width: size,
    height: size,
    minWidth: size,
    flex: `0 0 ${size}px`,
    borderRadius: kind === "nation" ? "50%" : "22%",
    display: "inline-grid",
    placeItems: "center",
    position: "relative" as const,
    overflow: "hidden",
    background,
    border: "1px solid rgba(255,255,255,.18)",
    boxSizing: "border-box" as const,
    verticalAlign: "middle",
  };

  return <span className={className} aria-label={name} title={name} style={frameStyle}>
    <span aria-hidden="true" data-testid="team-badge-fallback" style={{
      position: "absolute", inset: 0, display: "grid", placeItems: "center", color: contrastColor(background),
      fontSize: Math.max(7, Math.round(size * 0.3)), fontWeight: 950, letterSpacing: "-.04em", lineHeight: 1,
      padding: 2, textAlign: "center", userSelect: "none",
    }}>{teamBadgeInitials(name)}</span>
    {imageSource && <Image
      src={imageSource}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      sizes={`${size}px`}
      quality={75}
      unoptimized
      loading="lazy"
      decoding="async"
      onLoad={() => setSourceState({ key: sourceKey, stage, loaded: true })}
      onError={() => setSourceState({
        key: sourceKey,
        stage: stage === "primary" ? (candidateSource ? "candidate" : "lookup") : stage === "candidate" ? "lookup" : "failed",
        loaded: false,
      })}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", opacity: loaded ? 1 : 0, transition: "opacity 120ms ease" }}
    />}
  </span>;
}
