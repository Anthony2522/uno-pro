// Shared between the rules engine, bot scoring, help and map legend.
export const roles = [
 ["Médico","Comece com um curativo e uma cura. Intervenção dobra uma cura sua ou cancela a de um rival."],
 ["Policial","Pistola e imunidade a roubos. Algema remove sua pausa ou pausa um vizinho e repete a casa dele."],
 ["Boxeadora","Começa forte e soma 4 ao ataque. Porrada soma mais 6 a um golpe."],
 ["Atleta","Largue quatro casas à frente, escolha a caminhada e nade sob a ponte. Speed permite dois dados, juntos ou separados. O segundo vale 4 a 6."],
 ["Cozinheiro","Inicia com 10 suprimentos extras. Oferta troca 2 por uma cura ou 4 por um item."],
 ["Cartógrafa","Use o atalho, escolha a saída e ignore o retorno ao início. Rota alternativa permite recuar de 1 a 6 casas."],
 ["Ladrão","Roube uma carta de cada vizinho na mesma casa ou uma à frente. Furto permite escolher a categoria e repetir uma vítima."],
 ["Caçadora","Imune a armadilhas. Deixe uma na casa atual ou anterior. A especial pausa alguém atrás ou dobra um perigo já ultrapassado."]
];
export const effects={
 Doente:"Perca 15 de vida no próximo turno.",Lento:"Ande só uma casa na próxima vez.",Forte:"Bloqueia o próximo dano ou mordida.",
 Andarilho:"Avance mais duas casas na próxima vez.",Machucado:"Perca 10 de vida e o próximo movimento.","Bem-estar":"Recupere 15 de vida e avance uma casa extra no próximo turno."
};
export const events={
 Chuva:"Se tirar 4, você fica doente.",Tempestade:"Um 6 atrai um raio. Role outra vez. Com 6, coma em dias alternados. Senão, perca 40 de vida.",
 Nevasca:"Ande uma casa a menos.","Chuva ácida":"Sem equipamento de proteção, perca 5 de vida.",
 Terremoto:"Com 2, compre uma carta de dano.",Tornado:"Um resultado ímpar inverte o movimento."
};
export const missions=[
 ["Entre a vida e a morte","Fique com 1 a 7 de vida."],["Solidário","Doe algo a outro jogador."],["Troca equivalente","Troque itens do mesmo nível."],
 ["Colecionador de itens","Leve um item de cada categoria."],["Colecionador ganancioso","Leve três itens da mesma categoria."],
 ["Preparado para tudo","Bloqueie um evento."],["Lobo solitário","Derrote sozinho os carniceiros da parada."],["Legítima defesa","Vença quem desafiou você."],
 ["Firme e forte","Escape enquanto estiver infectado."],["Forte e firme","Escape com a vida cheia."],["Resiliente","Escape depois de voltar ao início."]
];
export const categories=["Ataque","Proteção","Suporte"];
// Each row is a tier. Optional numeric modifiers are attack and combat armour.
const tiers=[
 [
 [["Luva de boxe","+2 de ataque.",2],["Bastão de beisebol","+4 de ataque e −2 de defesa.",4,-2],["Estilingue","+2 de ataque. Um disparo a 3 ou mais casas de distância.",2],["Faca","+1 de ataque.",1],["Spray de pimenta","+1 contra zumbis ou +2 contra humanos."],["Canivete","+1 de ataque.",1],["Cano de metal","+2 de ataque.",2]],
 [["Pé de cabra","+4 de ataque.",4],["Molotov","Cause 8 de dano nos demais jogadores. Uso único."],["Lança-chamas","Some um dado extra ao atacar."],["Machado","+5 de ataque.",5],["Espingarda","+5 contra zumbis."],["Bastão especial","+5 de ataque.",5],["3 oitão","+5 contra humanos."]],
 [["Minigun","+8 de ataque.",8],["Katana","+6 de ataque. Um corte extra por rival na mesma casa.",6],["Pistola","+10 contra zumbis."],["Granada","+10 em um ataque. Uso único."],["Marreta","+7 de ataque e −1 de defesa.",7,-1],["Serra elétrica","+6 de ataque.",6],["Sniper","+10 contra humanos."]]
 ],
 [
 [["Guarda-chuva","Bloqueia chuva."],["Casaco","+1 de defesa e bloqueia nevasca.",0,1],["Jaqueta de couro","+2 de defesa.",0,2],["Tampa de lixeira","+2 de defesa.",0,2],["Cartola","+1 de defesa. Consuma para sortear cura, item ou nada.",0,1],["Cotoveleira","+2 de defesa.",0,2],["Joelheira","+2 de defesa.",0,2]],
 [["Roupa de motociclista","+4 de defesa.",0,4],["Futebol americano","+4 de defesa e bloqueia terremoto.",0,4],["Escudo policial","+4 de defesa.",0,4],["Capacete","+3 de defesa.",0,3],["Proteção improvisada","+3 de defesa.",0,3],["Whey Protein","+3 de defesa.",0,3],["Bolha","Bloqueia o primeiro golpe de cada luta."]],
 [["Super soro","200 de vida máxima, +5 de defesa. Perca 50 de vida ao equipar.",0,5],["Armadura","120 de vida máxima, +10 de cura ao equipar e +4 de defesa.",0,4],["Equipamento de segurança","Reduz cada dano em 3 a 6, exceto fome."],["Exoesqueleto militar","+2 de ataque e +5 de defesa.",2,5],["Carro blindado","150 de vida máxima."],["Colete balístico","120 de vida máxima e +10 de cura ao equipar."],["Roupa de mergulho","+6 de defesa e travessia segura da ponte.",0,6]]
 ],
 [
 [["Xarope","Evite Doente, Lento e Machucado."],["Anjo da guarda","Bloqueia tempestade e tornado."],["Bomba de fumaça","Ataque duas vezes. Uso único."],["Kit de caça","Com até 10 suprimentos, ganhe de 1 a 6. Uso único."],["Trevo","Revele as três categorias ao buscar itens."],["Lanterna","Ignore armadilhas."],["Drone","Explore casas e prédios sem sofrer dano."]],
 [["Curativo","Anule um dano ou mordida à escolha. Uso único."],["Bicicleta","O dado de movimento vale pelo menos 3."],["Mochila","Permite dois itens por nível."],["Gatorade","Recupere 1 de vida por turno."],["Sinalizador","Envie uma horda de vida 10 e ataque +3 a um rival. Uso único."],["Doguinho","Absorve 5 de dano por luta."],["Camuflagem","Evite um inimigo. Uso único."]],
 [["Walkie-talkie","Chame um jogador. Ambos ganham 3 suprimentos. Uso único."],["Overboard","Avance de 1 a 4 casas. Uso único."],["Motoca","Pode avançar uma casa a mais."],["Desfibrilador","Ao morrer, volte com 50 de vida. Uso único."],["Água","Metade do dano de fome."],["Pitbull","Absorve 10 de dano por luta."],["Bola oito","Bloqueia eventos negativos e casas de dano."]]
 ]
];
export const items=Object.fromEntries(tiers.flatMap((levels,category)=>levels.flatMap((row,i)=>row.map(([name,info,attack=0,guard=0])=>[name,{name,info,category,level:i+1,attack,guard}]))));
export const tiles={
 start:["Abrigo","Comece com 100 de vida e 30 suprimentos. Saia pelo portão."],
 dot:["Rua","Nada acontece aqui."],again:["Jogue de novo","Ganhe outro movimento neste turno."],heal:["Cura","Guarde a carta ou receba a cura imediata."],food:["Suprimento","Ganhe um suprimento."],
 back:["Recuo","Role e volte o número de casas sorteado."],pause:["Pausa","Sem movimento na próxima vez. Ainda pode usar itens."],pv:["Vitória","+1 ponto de vitória (PV)."],
 walk:["Caminhante","Avance 3 casas. O Atleta escolhe de 1 a 6."],reset:["Volte ao início","Uma vez por partida. A Cartógrafa é imune."],
 mix:["Surpresa","Compre cura, suprimento, dano e ação."],hit:["Dano","Compre uma carta de dano."],act:["Ação","Ação azul antes da cidade, vermelha depois."],
 house:["Casa","Role para buscar item, suprimento ou cura. Um 6 causa dano."],box:["Governo","Vire um item de duas categorias e escolha um."],
 gate:["Portão","Pare. A partir de agora você consome suprimentos a cada dia."],stop:["Pare","O movimento termina aqui, mesmo que sobrem passos."],
 arrow:["Atalho","Siga a seta para pular parte do trajeto."],pair:["Zona azul","Proponha uma dupla a quem estiver numa zona azul. A dupla compartilha o peão, vida, inventário e pontos."],
 band:["Saqueadores","Com 2, escape. Com 6, aprenda a roubar. Nos demais valores perca uma carta."],
 block:["Prédio","Explore até três andares. Cada um funciona como uma casa."],restaurant:["Restaurante","Passe o próximo dia aqui sem gastar suprimento."],
 market:["Mercado","Ganhe três suprimentos. Com 6, perca um."],shop:["Shopping","Receba um item, suprimento ou cura."],hospital:["Hospital","Com 1, fique doente. Senão, compre duas curas."],
 city:["Cidade","Pare. Ganhe 10 suprimentos na primeira entrada e passe ao baralho vermelho."],
 boss:["Carniceiros","25 de vida e +10 de ataque. Lute ou espere reforços. Após a vitória, o caminho fica livre."],
 slow:["Lento",effects.Lento],sick:["Doente",effects.Doente],sewer:["Bueiro","Atravesse o esgoto e escolha a rota de fuga."],severe:["Perigo","Perca 50 de vida."],
 path:["Caminho","1 ou 2 leva ao barco, 3 ou 4 ao trem e 5 ou 6 ao avião. Cartógrafa escolhe."],
 bite:["Mordida","1 a 5 tira 20 de vida e transforma em zumbi em 5 dias. Com 6 perca 10 e vire carniceiro em 3 dias."],
 bridge:["Ponte","Com 2 ou 5 perca o inventário e os suprimentos. Atleta e roupa de mergulho protegem."],
 choice:["Saída do esgoto","Escolha uma rota de fuga."],end:["Resgate","Com 1 ou 6 volte 12 casas. A segunda tentativa é garantida."],
 fork:["Bifurcação","Escolha por qual lado seguir."],secret:["Passagem secreta","A Cartógrafa pode cortar caminho."]
};
export const paths={main:"Abrigo e cidade",north:"Via norte",south:"Via sul",secret:"Caminho secreto",sewer:"Esgoto",boat:"Barco",train:"Trem",plane:"Avião",finish:"Evacuação"};
export const exits=["boat","train","plane"];
// Digitized from the two boards. Each branch has a stable address (track, index).
const words=s=>s.trim().split(/\s+/);
// Paths follow the printed boards from the shelter to the rescue vehicles.
// At a roundabout continue past the entrance until a player lands on an exit.
const normal={
 main:words(`start dot again heal dot dot back pause heal walk pv food reset mix
 dot hit hit act act act act heal house pause house again hit dot dot hit act act dot box heal again pv act dot act dot back back walk dot box hit dot house gate
 dot box dot hit again act act house stop act act house pair pair back box pause dot house heal pv dot act box band city
 heal block hit restaurant pv again act act slow hospital block block hit market act walk heal back arrow again heal boss
 again dot box box pv pair act pause dot stop
 bite act path back heal path shop act path market box act hospital block block block again act sewer restaurant act heal back shop act box sewer restaurant market act pair hospital again block pv`),
 secret:words("dot heal act arrow pv act house dot box box box dot heal pv dot hit act"),
 sewer:words("severe heal sick hit box bite pv heal choice"),
 boat:words("dot dot hit dot heal bite hit act arrow food pause bite food act hit pv hit bridge dot act dot act back act pause heal again boss dot box hit back dot heal pause act hit dot pv dot again hit back act dot end"),
 train:words("dot food stop dot heal pv dot stop dot heal food stop dot food heal dot stop pv dot heal food dot stop act pv dot stop dot box food dot stop food dot dot stop food heal dot arrow stop dot heal act dot stop box heal dot stop dot dot heal end"),
 plane:words("dot hit dot act dot back act hit heal box dot dot dot house food food pause box heal house dot dot dot back act act act hit dot dot pv box hit act again dot box house heal stop pair pair pair dot act heal box dot pause again pv end")
};
const quick={
 main:words(`start again heal dot dot pause back pv dot heal gate mix act heal house hit act pair box heal city
 restaurant market act shop pair house hospital act again hit restaurant act hospital shop pv sewer hit house arrow act market box sewer back
 hit box food pv box act stop
 hit block market again pv act shop act box hospital heal market act block hospital airExit act shop boatExit heal restaurant railExit bite back`),
 north:words("act hit again box pv back hit house"),south:words("hit act act house box again pv hit"),secret:words("pv box food box heal box food"),
 sewer:words("hit box food pv box act choice"),
 plane:words("again band act mix block act heal act pause box back pv act hit pair act hospital act act mix pv again act act act bite back act path act hit act band pause back act act end"),
 boat:words("block hit mix hit pv again hit hospital act back band box heal boss bridge act mix box pv act bite again hit act path act bite hit back pause act hit end"),
 train:words("food pause stop mix act heal act pair house pv back box act market act stop again heal act stop heal mix act restaurant box stop pv stop act act path act pause shop act stop act act back end")
};
export const boards={normal,quick};
export const exitTiles={airExit:"plane",boatExit:"boat",railExit:"train"};
for(const [tile,route] of Object.entries(exitTiles)) tiles[tile]=["Saída · "+paths[route],"Siga pela rota de "+paths[route]+". A Cartógrafa pode escolher outra saída."];
export const loops={
 normal:[[normal.main.indexOf("boss"),normal.main.indexOf("city")+1],[normal.main.length,normal.main.indexOf("bite")]],
 quick:[[quick.main.indexOf("arrow")+6,quick.main.indexOf("city")+1],[quick.main.length,quick.main.lastIndexOf("stop")+1]]
};
export const shortcutDestinations={
 normal:{secret:["main",normal.main.indexOf("pair")],main:["main",normal.main.indexOf("boss")],boat:["boat",12],train:["train",33]},
 quick:{main:["main",quick.main.indexOf("arrow")+6]}
};
export const shortcuts={normal:normal.main.indexOf("gate"),quick:quick.main.indexOf("gate")};
export const cityIndex=mode=>boards[mode].main.indexOf("city");
export const home=(mode,track,i)=>boards[mode][track][i];
export const locate=p=>p.track+":"+p.i;
export const defaultSettings=()=>({board:"normal",missions:true,duels:true,pairs:true});
export function normalizeSettings(s={}){
 const {board="normal",missions=true,duels=true,pairs=true}=s;
 if(!["normal","quick"].includes(board)||[missions,duels,pairs].some(v=>typeof v!=="boolean"))throw Error("INVALID_SETTINGS");
 return {board,missions,duels,pairs};
}
const expand=rows=>rows.flatMap(([key,count])=>Array(count).fill(key));
const action=red=>expand([
 ["box",10],["heal",10],["hit",10],["both",5],["pause",red?5:3],["pv",red?5:3],["again",red?5:3],["food",10],
 ["loss",4],["lostHeal",4],["lostFood",4],["lostItem",red?2:1],["master",1],
 ...[0,1,2].flatMap((n)=>[["z"+(n+(red?6:3)),red?5:n===2?4:3],["h"+(n+(red?6:3)),red?5:n===2?4:3]]),
 ...(red?[["horde",3],["mutant",3],["butcher",3],["mob",2]]:[]),
 ...[...Object.keys(events),...Object.keys(effects)].map(k=>[k,red?3:1]),
 ["luckHeal",3],["luckFood",3],["luckPV",3],["pickHit",3],["pickFood",3],["pickPV",3]
]);
export const decks={
 blue:action(false),red:action(true),
 heal:expand([["0",2],["5",20],["10",20],["20",15],["30",10],["40",10],["50",5],["100",1],["max",1],["!5",10],["!10",10],["!20",10],["!30",10],["!40",5],["!50",3],["!100",1],["!max",1],["0/5",5],["5/10",5],["10/20",5],["20/50",5]]),
 hit:expand([["0",5],["3",40],["5",40],["8",20],["20",10],["30",10],["50",4],["0/3",20],["3/5",20],["5/8",15],["8/15",10]])
};
export const healNames={0:"Cura nula",5:"Barra de proteína",10:"Kit básico",20:"Dipirona",30:"Merthiolate",40:"Dorflex",50:"Kit médico",100:"Redbull",max:"Monster"};
