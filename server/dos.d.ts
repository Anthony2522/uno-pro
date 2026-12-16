export type Color="r"|"y"|"g"|"b";
export type DosRules={initialCards:number;repeat:boolean;sequence:boolean;sum:boolean;stack:boolean;nine:boolean;isolation:boolean};
export type DosPlayer={id:string;name:string;bot?:boolean|undefined;hard?:boolean|undefined;avatar_index?:number|undefined;avatar_url?:string|null|undefined};
export type Phase="turn"|"nine"|"reaction"|"accomplice"|"finished";
export type PileView={id:number;top:string;count:number;recent:string[];color:Color;value:number|null;sym:string;idle:number;trava:string|null;lock:{color:Color;ids:string[]}|null;interdict:string[];extra:boolean};
export type PlayResult={values:(number|null)[];kind:"single"|"sum"|"repeat"|"sequence";counter:boolean};
export type CardMove={id:number;by:string;name:string;pile:number;cards:string[];values:(number|null)[];kind:string;previous?:string;color:Color;at:number};
export type DosEffect={id:number;type:string;by:string;name:string;at:number;target?:string;target_name?:string;targets?:string[];n?:number;mine?:number;theirs?:number;reason?:string;source?:string;pile?:number;piles?:number[]|number;values?:(number|null)[];rank?:number;direction?:number;renewed?:boolean;burned?:number|null};
export type Action=
  |{type:"play";pile:number;cards:string[];color?:Color;interdict?:number;target?:string}
  |{type:"negate";pile:number;color:Color}
  |{type:"catch";target:string}
  |{type:"accomplice";target:string}
  |{type:"draw"|"accept"|"end"|"dos"|"nine"|"decline"};
export type State={ids:string[];players:DosPlayer[];rules:DosRules;hands:Record<string,string[]>;draw:string[];reserve:string[];phase:Phase;turn:string;seq:number;deadline:number;dealEndsAt?:number;winners:string[];winnersTarget:number;placement:string[];winner:string|null;timeouts:Record<string,number>;[key:string]:unknown};
export type View={ids:string[];players:DosPlayer[];rules:DosRules;phase:Phase;turn:string;direction:number;seq:number;deadline:number;dealEndsAt?:number;turnStartedAt:number|null;
  piles:PileView[];deckCount:number;hand:string[];counts:Record<string,number>;dos:Record<string,{since:number;called:boolean;target:number}>;
  debt:number;debtFive:boolean;debtSource:string|null;debtDeadline:number|null;turnLog:Array<{pile:number;cards:string[];values:(number|null)[];counter:boolean}>;drawn:boolean;
  par:string[];tres:{pile:number;turns:Record<string,number>;ending:boolean;source:string}|null;cooldown:{turns:Record<string,number>}|null;lastWild:string|null;
  nine:{source:string;count:number;eligible:string[];pressed:string[];deadline:number}|null;
  reaction:{target:string;source:string;eat:number;deadline:number}|null;
  accomplice:{id:string;n:number;deadline:number}|null;
  detective:{target:string;until:number;cards:string[]}|null;
  winners:string[];winnersTarget:number;placement:string[];winner:string|null;finishedAt?:number|null;out:string[];
  effects:DosEffect[];cardMoves:CardMove[];drawMoves:Array<{id:number;to:string;n:number;at:number}>;lastTurn:{by:string;cards:Array<{pile:number;cards:string[]}>;at:number}|null;timeouts:Record<string,number>};
export const COLORS:Color[];
export const MAX_PLAYERS:number,MIN_CARDS:number,MAX_CARDS:number,TURN_MS:number,TRES_TURN_MS:number,REVEAL_MS:number,DEAL_MS:number,DOS_GRACE_MS:number,ACCOMPLICE_LIMIT:number,ISOLATION_LIMIT:number,TRES_ROUNDS:number;
export const DEFAULT_RULES:Readonly<DosRules>;
export function deck():string[];
export function colorOf(c:string):Color|null;
export function symbol(c:string):string;
export function isWild(c:string):boolean;
export function isNumber(c:string):boolean;
export function isNumeric(c:string):boolean;
export function drawValue(s:string):number;
export function rulesFor(input?:Partial<DosRules>):DosRules;
export function winnersFor(value:unknown,count:number):number;
export function start(players:DosPlayer[],rules?:Partial<DosRules>,now?:number,rng?:()=>number,winnersTarget?:number):State;
export function beginDeal(g:State,now?:number):State;
export function act(state:State,id:string,action:Action,now?:number,rng?:()=>number):State;
export function tick(state:State,now?:number,rng?:()=>number):State;
export function forfeit(state:State,id:string,now?:number,rng?:()=>number):State;
export function publicView(state:State,id:string):View;
export function viewState(view:View,id:string):unknown;
export function evaluatePlay(state:unknown,id:string,pile:number,cards:string[]):PlayResult|string;
export function checkPlay(state:unknown,id:string,pile:number,cards:string[]):PlayResult;
export function legalPlays(state:State,id:string,pile:PileView|{id:number;value:number|null},hand:string[]):Array<{pile:number;cards:string[];res:PlayResult}>;
export function botAction(state:State,id:string,rng?:()=>number,hard?:boolean):Action|null;
