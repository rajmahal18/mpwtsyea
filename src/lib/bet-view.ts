import type { BetConfig, BetRules, Challenge, Person, Team } from './bet';
import type { Presentation } from './game-options';
import type { Depot } from './build-bet';
import type { Stage } from './bet-game';
export type BetView = {
  id: string;
  revision: number;
  attempt: number;
  round: number;
  rounds: number;
  title: string;
  stage: Stage;
  now: number;
  remaining: number | null;
  deadline: number | null;
  rehearsal: boolean;
  presentation: Presentation;
  page: number;
  skip: boolean;
  settled: boolean;
  starting: number;
  ties: string;
  roster?: Person[];
  judges?: { id: string; name: string }[];
  config?: BetConfig;
  configRevision?: number;
  depot?: Depot;
  finalPlacements?: Record<string,number>;
  category?:string;
  headcount?:number;
  brackets?:string[];
  challenge?: Pick<
    Challenge,
    'title' | 'description' | 'category' | 'instructions' | 'criteria' | 'image' | 'test'
  >;
  rules?: BetRules;
  me?: string;
  captain?: boolean;
  judge?: boolean;
  teamId?: string;
  teams: (Partial<Team> &
    Pick<Team, 'id' | 'name' | 'color' | 'rank' | 'balance' | 'wins' | 'losses'> & {
      selected: boolean;
      committed: boolean;
      done: number;
      people: Person[];
      played: number;
    })[];
  ledger?: { kind: string; amount: number; balance: number; held: number; at: string }[];
  quiz?: {
    index: number;
    text: string;
    image: string;
    options: { index: number; text: string }[];
    points: number;
  }[];
  receipt?: { score?: number; passed?: boolean; review?: string[] };
};
export type BetSnapshot = {
  key: string;
  now: number;
  active: boolean;
  mode?:string;
  view?: BetView;
  roster?: Person[];
  judges?: { id: string; name: string }[];
};
