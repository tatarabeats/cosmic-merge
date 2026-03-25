export interface TierDef {
  tier: number;
  name: string;
  radius: number;
  color: string;
  glowColor?: string;
  density: number;
  restitution: number;
  friction: number;
  score: number;
  special?: "attract" | "glow" | "rainbow";
  emoji: string;
}

export const TIERS: TierDef[] = [
  {
    tier: 1,
    name: "クォーク",
    radius: 12,
    color: "#FF6B6B",
    density: 0.0005,
    restitution: 0.9,
    friction: 0.01,
    score: 1,
    emoji: "⚛",
  },
  {
    tier: 2,
    name: "原子",
    radius: 17,
    color: "#FFA07A",
    density: 0.001,
    restitution: 0.8,
    friction: 0.02,
    score: 3,
    emoji: "🔴",
  },
  {
    tier: 3,
    name: "分子",
    radius: 23,
    color: "#FFD700",
    density: 0.002,
    restitution: 0.6,
    friction: 0.05,
    score: 6,
    emoji: "🟡",
  },
  {
    tier: 4,
    name: "ウイルス",
    radius: 29,
    color: "#98FB98",
    density: 0.003,
    restitution: 0.2,
    friction: 0.3,
    score: 10,
    emoji: "🦠",
  },
  {
    tier: 5,
    name: "細胞",
    radius: 36,
    color: "#87CEEB",
    density: 0.004,
    restitution: 0.4,
    friction: 0.1,
    score: 15,
    emoji: "🧫",
  },
  {
    tier: 6,
    name: "クラゲ",
    radius: 43,
    color: "#DDA0DD",
    density: 0.002,
    restitution: 0.5,
    friction: 0.05,
    score: 21,
    emoji: "🪼",
  },
  {
    tier: 7,
    name: "魚",
    radius: 51,
    color: "#4169E1",
    density: 0.005,
    restitution: 0.3,
    friction: 0.15,
    score: 28,
    emoji: "🐟",
  },
  {
    tier: 8,
    name: "人間",
    radius: 60,
    color: "#FF8C00",
    density: 0.007,
    restitution: 0.2,
    friction: 0.2,
    score: 36,
    emoji: "🧑",
  },
  {
    tier: 9,
    name: "象",
    radius: 70,
    color: "#A0A0A0",
    density: 0.01,
    restitution: 0.1,
    friction: 0.3,
    score: 45,
    emoji: "🐘",
  },
  {
    tier: 10,
    name: "ビル",
    radius: 80,
    color: "#C0C0C0",
    density: 0.015,
    restitution: 0.02,
    friction: 0.5,
    score: 55,
    emoji: "🏢",
  },
  {
    tier: 11,
    name: "山",
    radius: 92,
    color: "#8B6914",
    density: 0.02,
    restitution: 0.01,
    friction: 0.7,
    score: 66,
    emoji: "⛰",
  },
  {
    tier: 12,
    name: "惑星",
    radius: 105,
    color: "#1E90FF",
    density: 0.025,
    restitution: 0.05,
    friction: 0.4,
    score: 78,
    emoji: "🌍",
  },
  {
    tier: 13,
    name: "恒星",
    radius: 118,
    color: "#FFD700",
    glowColor: "#FFF8DC",
    density: 0.03,
    restitution: 0.03,
    friction: 0.3,
    score: 91,
    special: "glow",
    emoji: "⭐",
  },
  {
    tier: 14,
    name: "ブラックホール",
    radius: 132,
    color: "#1a1a2e",
    glowColor: "#8B00FF",
    density: 0.05,
    restitution: 0.0,
    friction: 0.8,
    score: 105,
    special: "attract",
    emoji: "🕳",
  },
  {
    tier: 15,
    name: "銀河",
    radius: 148,
    color: "#9400D3",
    glowColor: "#FF69B4",
    density: 0.04,
    restitution: 0.02,
    friction: 0.5,
    score: 120,
    special: "rainbow",
    emoji: "🌌",
  },
];

export const MAX_TIER = 15;

// Only tiers 1-5 can spawn as drop pieces
export const MAX_SPAWN_TIER = 5;

export function getTier(tier: number): TierDef {
  return TIERS[tier - 1];
}
