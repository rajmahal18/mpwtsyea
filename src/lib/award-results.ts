import {InputError} from './validation';
import type {VotingConfig,VotingPoll} from './voting';

type Rows=NonNullable<VotingPoll['results']>;
/** Keep vote ranks intact: the handler's selection is a separate award decision. */
export function handlerAwardResults(config:VotingConfig,rows:Rows,handlers:{teamId:string;choices:string[]}[]):Rows{
 if(config.weightedHandler||config.singleWinner||!config.squadAward||!config.squadGroups?.length)throw new InputError('Handler choices apply only to per-squad awards.');
 const winners=new Set<string>();
 for(const group of config.squadGroups){
  const assigned=handlers.filter(h=>h.teamId===group.id);
  if(assigned.length!==1||assigned[0].choices.length!==1||!group.candidateIds.includes(assigned[0].choices[0])||!rows.some(r=>r.id===assigned[0].choices[0]&&r.squadId===group.id))throw new InputError(`Record one valid assigned-handler choice for ${group.name} before publishing.`,409);
  winners.add(assigned[0].choices[0]);
 }
 return rows.map(row=>({...row,winnerBasis:'HANDLER_CHOICE',winner:winners.has(row.id)}));
}
export function isAwardWinner(row:Rows[number]){return row.winnerBasis?row.winner===true:row.rank===1;}

export function awardVoteGroups(rows:Rows){
 const groups=new Map<string,{id:string;name:string;leaders:Rows}>();
 for(const row of rows){
  const id=row.squadId??row.category??'ALL';
  const group=groups.get(id)??{id,name:row.squadName??row.category??'Award',leaders:[]};
  if(row.rank===1&&row.votes>0)group.leaders.push(row);
  groups.set(id,group);
 }
 return [...groups.values()];
}
/** Resolve only tied first places; preserve vote totals and ranks. */
export function singleVoteWinners(rows:Rows,selected:unknown):Rows{
 const groups=awardVoteGroups(rows);
 if(!groups.length||groups.some(g=>!g.leaders.length))throw new InputError('Every award group needs at least one positive vote before approval.',409);
 const ties=groups.filter(g=>g.leaders.length>1);
 const ids=selected===undefined?[]:selected;
 if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string')||new Set(ids).size!==ids.length||ids.length!==ties.length||ties.some(g=>g.leaders.filter(r=>ids.includes(r.id)).length!==1))throw new InputError('Select exactly one tied leader in every tied award group.',409);
 const winners=new Set(groups.map(g=>g.leaders.length===1?g.leaders[0].id:g.leaders.find(r=>ids.includes(r.id))!.id));
 return rows.map(row=>({...row,winnerBasis:'VOTE_SELECTION',winner:winners.has(row.id)}));
}
