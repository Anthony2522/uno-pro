const groups={suspect:"suspects",weapon:"weapons",location:"locations"};

// An absent initialPublicCards field denotes a game created before this
// feature. Never infer the starting remainder from today's public cards.
export function initialNotebookMarks(hand,initialPublicCards){
  if(!Array.isArray(initialPublicCards))return [];
  return [...new Set([...hand,...initialPublicCards].map(card=>groups[card.category]+card.index))];
}

// The presence of the existing per-case/per-player entry, including an empty
// array after manually unchecking every item, means initialization is done.
export function loadNotebookMarks(storage,key,hand,initialPublicCards){
  let saved;
  try{saved=storage.getItem(key)}catch{return initialNotebookMarks(hand,initialPublicCards)}
  if(saved!==null){
    try{const marks=JSON.parse(saved);return Array.isArray(marks)?marks.filter(mark=>typeof mark==="string"):[]}
    catch{return []}
  }
  const marks=initialNotebookMarks(hand,initialPublicCards);
  try{storage.setItem(key,JSON.stringify(marks))}catch{}
  return marks;
}
