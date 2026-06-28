// ── Enums ─────────────────────────────────────────────────────────────────────

export type Book = "Kalshi" | "Fliff" | "FanDuel" | "Other";

export type MarketType =
  | "Moneyline"
  | "Total Goals"
  | "Spread"
  | "BTTS"
  | "Corners"
  | "Cards"
  | "HT/FT"
  | "Player Prop"
  | "Parlay"
  | "Other";

export type Confidence = "High" | "Medium-High" | "Medium" | "Low-Medium" | "Low";

export type BetResult = "Win" | "Loss" | "Push" | "Pending";

export type BetSource = "Claude" | "Self" | "Claude Modified" | "Model" | "Other";

export type MotivationTag = "Must Win" | "Draw OK" | "Dead Rubber" | "Neutral";

// ── Tables ────────────────────────────────────────────────────────────────────

export interface Bet {
  id: string;
  created_at: string;
  game: string;
  kickoff: string | null;
  tournament: string | null;
  venue: string | null;
  team_a: string | null;
  team_b: string | null;
  book: Book | null;
  market_type: MarketType | null;
  market_description: string;
  side: string;
  odds: string;
  odds_american: string | null;
  odds_decimal: number | null;
  implied_probability: number | null;
  model_probability: number | null;
  edge: number | null;
  confidence: Confidence | null;
  unit_size: number;
  stake: number;
  result: BetResult;
  payout: number;
  net_pl: number;
  source: BetSource | null;
  is_parlay: boolean;
  parlay_legs: string | null;
  motivation_tag: MotivationTag | null;
  notes: string | null;
  analysis: Record<string, unknown> | null;
}

export type BetInsert = Omit<Bet, "id" | "created_at"> & {
  id?: string;
  created_at?: string;
};

export type BetUpdate = Partial<BetInsert>;

export interface GameResearch {
  id: string;
  created_at: string;
  game: string;
  kickoff: string | null;
  tournament: string | null;
  venue: string | null;
  team_a: string | null;
  team_b: string | null;
  team_a_motivation: MotivationTag | null;
  team_b_motivation: MotivationTag | null;
  injury_notes: string | null;
  key_stats: string | null;
  model_output: Record<string, unknown> | null;
  claude_analysis: string | null;
  venue_conditions: string | null;
  overall_confidence: Confidence | null;
}

export type GameResearchInsert = Omit<GameResearch, "id" | "created_at"> & {
  id?: string;
  created_at?: string;
};

export type GameResearchUpdate = Partial<GameResearchInsert>;

export interface Setting {
  id: string;
  key: string;
  value: string;
  updated_at: string;
}

export type SettingInsert = Omit<Setting, "id" | "updated_at"> & {
  id?: string;
  updated_at?: string;
};

// ── Views ─────────────────────────────────────────────────────────────────────

export interface VenueStat {
  venue: string;
  total_bets: number;
  wins: number;
  losses: number;
  win_rate: number | null;
  total_pl: number;
}

// ── Database type map (for typed Supabase client) ─────────────────────────────

export interface Database {
  public: {
    Tables: {
      bets: {
        Row: Bet;
        Insert: BetInsert;
        Update: BetUpdate;
      };
      game_research: {
        Row: GameResearch;
        Insert: GameResearchInsert;
        Update: GameResearchUpdate;
      };
      settings: {
        Row: Setting;
        Insert: SettingInsert;
        Update: Partial<SettingInsert>;
      };
    };
    Views: {
      venue_stats: {
        Row: VenueStat;
      };
    };
  };
}
