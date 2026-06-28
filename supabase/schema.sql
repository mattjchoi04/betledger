-- Bets table
create table bets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  game text not null,
  kickoff timestamp with time zone,
  tournament text,
  venue text,
  team_a text,
  team_b text,
  book text check (book in ('Kalshi', 'Fliff', 'FanDuel', 'Other')),
  market_type text check (market_type in ('Moneyline', 'Total Goals', 'Spread', 'BTTS', 'Corners', 'Cards', 'HT/FT', 'Player Prop', 'Parlay', 'Other')),
  market_description text not null,
  side text not null,
  odds text not null,
  odds_american text,
  odds_decimal float,
  implied_probability float,
  model_probability float,
  edge float,
  confidence text check (confidence in ('High', 'Medium-High', 'Medium', 'Low-Medium', 'Low')),
  unit_size float default 1.0,
  stake float not null,
  result text check (result in ('Win', 'Loss', 'Push', 'Pending')) default 'Pending',
  payout float default 0,
  net_pl float default 0,
  source text check (source in ('Claude', 'Self', 'Claude Modified', 'Model', 'Other')),
  is_parlay boolean default false,
  parlay_legs text,
  motivation_tag text check (motivation_tag in ('Must Win', 'Draw OK', 'Dead Rubber', 'Neutral')),
  notes text,
  analysis jsonb
);

-- Game research table
create table game_research (
  id uuid primary key default gen_random_uuid(),
  created_at timestamp with time zone default now(),
  game text not null,
  kickoff timestamp with time zone,
  tournament text,
  venue text,
  team_a text,
  team_b text,
  team_a_motivation text check (team_a_motivation in ('Must Win', 'Draw OK', 'Dead Rubber', 'Neutral')),
  team_b_motivation text check (team_b_motivation in ('Must Win', 'Draw OK', 'Dead Rubber', 'Neutral')),
  injury_notes text,
  key_stats text,
  model_output jsonb,
  claude_analysis text,
  venue_conditions text,
  overall_confidence text check (overall_confidence in ('High', 'Medium-High', 'Medium', 'Low-Medium', 'Low'))
);

-- Settings table
create table settings (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  value text not null,
  updated_at timestamp with time zone default now()
);

-- Insert default settings
insert into settings (key, value) values
  ('base_unit', '15'),
  ('starting_bankroll', '500'),
  ('current_bankroll', '500');

-- Venue stats view
create or replace view venue_stats as
select
  venue,
  count(*) as total_bets,
  sum(case when result = 'Win' then 1 else 0 end) as wins,
  sum(case when result = 'Loss' then 1 else 0 end) as losses,
  round(avg(case when result != 'Pending' then
    case when result = 'Win' then 1.0 else 0.0 end
  end)::numeric * 100, 1) as win_rate,
  round(sum(net_pl)::numeric, 2) as total_pl
from bets
where venue is not null
group by venue;
