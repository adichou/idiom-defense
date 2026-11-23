// 由 config/ui-tokens.json 自动生成（tools/genTokens.ts），禁止手改。
// version 2.2.0
export const TOKENS = {
  "version": "2.2.0",
  "color": {
    "brand": {
      "red": "#C8322B",
      "redDark": "#A82620",
      "blue": "#2C4A6E",
      "blueLight": "#3D6291",
      "gold": "#C9A227",
      "goldBright": "#E0BE55",
      "green": "#2F7047",
      "greenBright": "#3E8E5A"
    },
    "surface": {
      "cream": "#F5EFE0",
      "paper": "#FFFCF2",
      "field": "#EFE7CE",
      "fieldSky": "#E8F0F2",
      "fieldGrass": "#E2EBD8",
      "hand": "#E7DCC0",
      "tileArea": "#EDE4CB",
      "road": "#E6DCC0",
      "roadEdge": "#CBBE9A"
    },
    "text": {
      "ink": "#2B2B2B",
      "muted": "#635C48",
      "onRed": "#FFFFFF",
      "onBlue": "#FFFFFF",
      "onGold": "#3A2C00",
      "hp": "#FF8A80"
    },
    "tier": [
      "#9DB4C4",
      "#6FA98A",
      "#D0A93E",
      "#D0752E",
      "#C8322B"
    ],
    "accent": {
      "sky": "#8FB8D8",
      "meadow": "#A8C68A",
      "earth": "#B08E5E",
      "plum": "#7A5C8C",
      "coral": "#E08A6B",
      "lily": "#F0D98C"
    },
    "camp": {
      "canvas": "#C9B08A",
      "wood": "#7A5C3A",
      "shadow": "#9C875F"
    }
  },
  "font": {
    "family": "'PingFang SC','Microsoft YaHei','Hiragino Sans GB',sans-serif",
    "familyKai": "'STKaiti','KaiTi','楷体',serif",
    "size": {
      "xs": 20,
      "sm": 24,
      "md": 28,
      "lg": 32,
      "xl": 40,
      "2xl": 48,
      "3xl": 60,
      "tile": 92
    }
  },
  "spacing": [
    4,
    8,
    12,
    16,
    24,
    32,
    48
  ],
  "radius": {
    "sm": 6,
    "md": 10,
    "lg": 16
  },
  "shadow": {
    "card": "0 2px 0 #CBBE9A",
    "panel": "0 8px 24px rgba(0,0,0,.35)"
  },
  "motion": {
    "tileFlyMs": 150,
    "hitFlashMs": 100,
    "meaningCardMs": 800,
    "panelPopMs": 300,
    "mergeRingMs": 400,
    "mergePickMs": 300,
    "breathMs": 800,
    "baseHitMs": 200,
    "bossEntranceMs": 2000,
    "recycleFadeMs": 240,
    "easingStandard": "ease-out",
    "easingBounce": "cubic-bezier(.34,1.56,.64,1)"
  },
  "hotzone": {
    "min": 88
  },
  "layout": {
    "design": {
      "width": 750,
      "height": 1334
    },
    "safe": {
      "top": 68,
      "bottom": 52,
      "horizontal": 24
    },
    "zones": {
      "hud": {
        "y": 68,
        "h": 84
      },
      "field": {
        "y": 152,
        "h": 642
      },
      "hand": {
        "y": 794,
        "h": 104
      },
      "puzzle": {
        "y": 898,
        "h": 64
      },
      "tiles": {
        "y": 962,
        "h": 320
      }
    },
    "tile": {
      "cols": 6,
      "rows": 3,
      "w": 104,
      "h": 96,
      "gapX": 10,
      "gapY": 8,
      "padX": 12,
      "padY": 7
    },
    "handCard": {
      "w": 84,
      "h": 92,
      "gap": 4,
      "hitW": 88,
      "hitH": 88
    },
    "puzzleCell": {
      "w": 88,
      "h": 72,
      "hitW": 88,
      "hitH": 88
    },
    "base": {
      "w": 160,
      "h": 100,
      "anchorRelativeToField": {
        "xRatio": 0.88,
        "yRatio": 0.91
      }
    }
  },
  "zindex": {
    "decor": 5,
    "road": 10,
    "slot": 20,
    "camp": 28,
    "hero": 30,
    "fx": 40,
    "overlay": 50
  },
  "a11y": {
    "verifiedPairs": [
      {
        "fg": "text.ink",
        "bg": "surface.cream",
        "ratio": 12.34
      },
      {
        "fg": "text.muted",
        "bg": "surface.cream",
        "ratio": 5.8
      },
      {
        "fg": "text.muted",
        "bg": "surface.tileArea",
        "ratio": 5.25
      },
      {
        "fg": "text.muted",
        "bg": "surface.hand",
        "ratio": 4.88
      },
      {
        "fg": "text.onRed",
        "bg": "brand.red",
        "ratio": 5.32
      },
      {
        "fg": "text.onBlue",
        "bg": "brand.blue",
        "ratio": 9.08
      },
      {
        "fg": "brand.goldBright",
        "bg": "brand.blue",
        "ratio": 5.05
      },
      {
        "fg": "brand.green",
        "bg": "surface.cream",
        "ratio": 5.19
      }
    ]
  }
} as const;

/** 色板扁平表（规格 §2 的 C）：tier1..tier5 来自 color.tier 数组 */
export const C = {
  "red": "#C8322B",
  "redDark": "#A82620",
  "blue": "#2C4A6E",
  "blueLight": "#3D6291",
  "gold": "#C9A227",
  "goldBright": "#E0BE55",
  "green": "#2F7047",
  "greenBright": "#3E8E5A",
  "cream": "#F5EFE0",
  "paper": "#FFFCF2",
  "field": "#EFE7CE",
  "fieldSky": "#E8F0F2",
  "fieldGrass": "#E2EBD8",
  "hand": "#E7DCC0",
  "tileArea": "#EDE4CB",
  "road": "#E6DCC0",
  "roadEdge": "#CBBE9A",
  "ink": "#2B2B2B",
  "muted": "#635C48",
  "onRed": "#FFFFFF",
  "onBlue": "#FFFFFF",
  "onGold": "#3A2C00",
  "hp": "#FF8A80",
  "tier1": "#9DB4C4",
  "tier2": "#6FA98A",
  "tier3": "#D0A93E",
  "tier4": "#D0752E",
  "tier5": "#C8322B",
  "sky": "#8FB8D8",
  "meadow": "#A8C68A",
  "earth": "#B08E5E",
  "plum": "#7A5C8C",
  "coral": "#E08A6B",
  "lily": "#F0D98C",
  "campCanvas": "#C9B08A",
  "campWood": "#7A5C3A",
  "campShadow": "#9C875F"
} as const;

/** Boss 档次色（color.tier 数组，index = tier−1） */
export const TIER: readonly string[] = ["#9DB4C4","#6FA98A","#D0A93E","#D0752E","#C8322B"];

export const FONT_FAMILY = "'PingFang SC','Microsoft YaHei','Hiragino Sans GB',sans-serif" as string;
export const FONT_FAMILY_KAI = "'STKaiti','KaiTi','楷体',serif" as string;
export const FONT_SIZE = TOKENS.font.size;
export const MOTION = TOKENS.motion;
export const LAYOUT = TOKENS.layout;
export const Z = TOKENS.zindex;
export const HOTZONE = TOKENS.hotzone.min;
