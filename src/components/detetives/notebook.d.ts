import type {Card} from "../../../server/detetives.js";
export function initialNotebookMarks(hand:Card[],initialPublicCards?:Card[]):string[];
export function loadNotebookMarks(storage:Pick<Storage,"getItem"|"setItem">,key:string,hand:Card[],initialPublicCards?:Card[]):string[];
