import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronUp, Globe, Loader2, Lock, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type RuleSettings } from "@/lib/uno/api";
import { errorMessage, toGameError } from "@/lib/uno/errors";
import { useReadyGuest } from "@/lib/uno/guest";
import { cn } from "@/lib/utils";
import { AdvancedRoomSettingsFields } from "./AdvancedRoomSettingsFields";
import {DEFAULT_CARD_SETTINGS,type CardSettings} from "@/lib/uno/cardSettings";
import {startLocalSolo} from "@/lib/uno/offlineRuntime";
import {useLanguage} from "@/lib/uno/i18n";
import {MercyRulesFields} from "@/components/mercy/MercyRulesFields";
import {DEFAULT_RULES as MERCY_DEFAULTS,type MercyRules} from "../../../server/noMercy.js";
import {DosRulesFields} from "@/components/dos/DosRulesFields";
import {DEFAULT_RULES as DOS_DEFAULTS,type DosRules} from "../../../server/dos.js";

import {DetectiveSettings} from "@/components/detetives/DetectiveSettings";
import {defaultSettings,normalizeSettings,type Settings as DetectiveRules} from "../../../server/detetives.js";

import {AzSettings} from "@/components/apocalipse/AzSettings";
import {defaultSettings as defaultAz,type Settings as AzRules} from "../../../server/apocalipse/game.js";
export type AzCreateSettings=BaseCreateSettings & {settings:AzRules};
type BaseCreateSettings={name:string;max:number;isPublic:boolean;easyBots:number;hardBots:number;offline:boolean};
export type DosCreateSettings=BaseCreateSettings & {rules:DosRules;winners:number};
export type DetectiveCreateSettings=BaseCreateSettings & {settings:DetectiveRules};
export type MercyCreateSettings=BaseCreateSettings & {rules:MercyRules;winners:number};
export function CreateRoomDialog({ open, onOpenChange, offline=false, dosCreate, mercyCreate, azCreate, detectiveCreate }: { open: boolean; onOpenChange: (o: boolean) => void; offline?:boolean;dosCreate?:(settings:DosCreateSettings)=>Promise<void>;mercyCreate?:(settings:MercyCreateSettings)=>Promise<void>;azCreate?:(settings:AzCreateSettings)=>Promise<void>;detectiveCreate?:(settings:DetectiveCreateSettings)=>Promise<void> }) {
  const { guest, resetSession } = useReadyGuest();
  const {language}=useLanguage();
  const navigate = useNavigate();
  const [azSettings,setAzSettings]=useState<AzRules>(defaultAz);
  const capacity=azCreate||detectiveCreate?8:dosCreate?10:20;
  const [detectiveSettings,setDetectiveSettings]=useState<DetectiveRules>(defaultSettings);
  const [name, setName] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [max, setMax] = useState(6);
  const [easyBots,setEasyBots] = useState(0);
  const [hardBots,setHardBots] = useState(2);
  const [winners, setWinners] = useState(2);
  const [startingCards, setStartingCards] = useState(8);
  const [advanced, setAdvanced] = useState(false);
  const [rules, setRules] = useState<RuleSettings>({ repeat:true,sequence:true,nine:true,cut:true,stack:true });
  const [mercyRules,setMercyRules]=useState<MercyRules>({...MERCY_DEFAULTS});
  const [dosRules,setDosRules]=useState<DosRules>({...DOS_DEFAULTS});
  const [cards,setCards]=useState<CardSettings>({...DEFAULT_CARD_SETTINGS});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName((offline?`Offline de ${guest.nickname}`:`Sala de ${guest.nickname}`).slice(0, 32));
      setError(null);
      setAdvanced(false);
      setStartingCards(mercyCreate?7:8);
      setMercyRules({...MERCY_DEFAULTS});
      setDosRules({...DOS_DEFAULTS});
      setMax(dosCreate?4:6);
      setDetectiveSettings(defaultSettings());setAzSettings(defaultAz());
      setEasyBots(offline?0:1);
      setHardBots(offline?2:1);
      if(dosCreate&&offline)setHardBots(3);
      setWinners(mercyCreate?1:2);
      setCards({...DEFAULT_CARD_SETTINGS});
      setRules({repeat:true,sequence:true,nine:true,cut:true,stack:true});
    }
  }, [open, guest.nickname, offline, capacity]);

  const clean = name.replace(/\s+/g, " ").trim();
  const totalBots=easyBots+hardBots;
  const totalPlayers=offline?totalBots+1:max;
  const valid=clean.length>=2&&clean.length<=32&&(!offline||totalBots>=(detectiveCreate?2:1));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) {
      setError("O nome da sala precisa ter de 2 a 32 caracteres.");
      return;
    }
    if(offline && (totalBots<1||totalBots>capacity-1)){
      setError(`Selecione de 1 a ${capacity-1} bots no total.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if(azCreate){await azCreate({name:clean,max:totalPlayers,isPublic,easyBots,hardBots,offline,settings:azSettings});onOpenChange(false);return;}
      if(detectiveCreate){let settings:DetectiveRules;try{settings=normalizeSettings(detectiveSettings)}catch{setError("Use nomes únicos e não vazios para os 8 suspeitos e 8 armas.");return;}await detectiveCreate({name:clean,max:totalPlayers,isPublic,easyBots,hardBots,offline,settings});onOpenChange(false);return;}
      if(mercyCreate){await mercyCreate({name:clean,max:totalPlayers,isPublic,easyBots,hardBots,offline,rules:mercyRules,winners});onOpenChange(false);return;}
      if(dosCreate){await dosCreate({name:clean,max:totalPlayers,isPublic,easyBots,hardBots,offline,rules:dosRules,winners:Math.min(winners,Math.max(1,totalPlayers-1))});onOpenChange(false);return;}
      const code=offline ? startLocalSolo(guest.nickname,{name:clean,maxPlayers:totalPlayers,easyBots,hardBots,startingCards,winners,rules,cards}) :
        (await api.createRoom(guest.token, clean, isPublic, max, rules, startingCards, winners, cards)).code;
      onOpenChange(false);
      navigate({ to: "/sala/$code", params: { code } });
    } catch (err) {
      if (toGameError(err).code === "INVALID_SESSION") resetSession();
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onOpenAutoFocus={(event)=>event.preventDefault()} className={`glass-strong max-h-[90dvh] overflow-y-auto overscroll-contain touch-pan-y rounded-3xl border-glass-border sm:max-w-md ${mercyCreate?"mercy-theme":dosCreate?"dos-theme":""}`}>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{offline?"Criar sala offline":"Criar sala"}</DialogTitle>
          <DialogDescription>{offline?(azCreate?"Escolha de 1 a 7 bots e o tabuleiro da partida.":detectiveCreate?"Escolha pelo menos dois bots. A partida funciona sem internet.":dosCreate?"Escolha separadamente bots fáceis e difíceis. Sem Wi-Fi durante a partida.":"Escolha separadamente bots fáceis e difíceis, além das regras, cartas e vencedores. Sem Wi-Fi durante a partida."):"Você será o anfitrião e poderá iniciar a partida."}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="room-name">Nome da sala</Label>
            <div className="relative">
              <Input
                id="room-name"
                value={name}
                maxLength={32}
                onChange={(e) => {
                  setName(e.target.value);
                  setError(null);
                }}
                className="h-12 rounded-xl border-glass-border bg-navy/60 pr-14 text-base"
                aria-invalid={!!error}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground">{clean.length}/32</span>
            </div>
          </div>

          {!offline&&<fieldset className="space-y-2">
            <legend className="text-sm font-medium">Visibilidade</legend>
            <div className="grid grid-cols-2 gap-2" role="radiogroup">
              {[
                { v: true, label: "Pública", hint: "Aparece na lista", Icon: Globe },
                { v: false, label: "Privada", hint: "Só com link/código", Icon: Lock },
              ].map(({ v, label, hint, Icon }) => (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={isPublic === v}
                  onClick={() => setIsPublic(v)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isPublic === v ? "border-cyan bg-cyan/10 shadow-glow-cyan" : "border-glass-border bg-navy/40 hover:border-cyan/40",
                  )}
                >
                  <span className="flex items-center gap-2 font-semibold"><Icon className="size-4" /> {label}</span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </fieldset>}

          {offline ? (
            <fieldset className="space-y-3">
              <legend className="text-sm font-medium">Quantidade de bots por dificuldade</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1.5">
                  <span className="text-sm font-semibold text-foreground">Bots fáceis</span>
                  <select
                    value={easyBots}
                    onChange={e=>{
                      const count=Number(e.target.value);
                      setEasyBots(count);
                      setWinners(v=>Math.min(v,Math.max(1,count+hardBots)));
                    }}
                    aria-label="Quantidade de bots fáceis"
                    className="h-12 w-full rounded-xl border border-glass-border bg-navy px-3 text-base text-foreground"
                  >
                    {Array.from({length:capacity-hardBots},(_,i)=>i).map(n=>
                      <option key={n} value={n}>{n} {n===1?"bot fácil":"bots fáceis"}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5">
                  <span className="text-sm font-semibold text-foreground">Bots difíceis</span>
                  <select
                    value={hardBots}
                    onChange={e=>{
                      const count=Number(e.target.value);
                      setHardBots(count);
                      setWinners(v=>Math.min(v,Math.max(1,easyBots+count)));
                    }}
                    aria-label="Quantidade de bots difíceis"
                    className="h-12 w-full rounded-xl border border-glass-border bg-navy px-3 text-base text-foreground"
                  >
                    {Array.from({length:capacity-easyBots},(_,i)=>i).map(n=>
                      <option key={n} value={n}>{n} {n===1?"bot difícil":"bots difíceis"}</option>)}
                  </select>
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                Você + {easyBots} {easyBots===1?"bot fácil":"bots fáceis"} + {hardBots} {hardBots===1?"bot difícil":"bots difíceis"} = {totalPlayers} {totalPlayers===1?"jogador":"jogadores"}. Limite: {capacity-1} bots.
              </p>
              {totalBots<(detectiveCreate?2:1)&&<p role="alert" className="text-xs text-destructive">{detectiveCreate?"Selecione pelo menos dois bots para começar.":"Selecione pelo menos um bot para começar."}</p>}
            </fieldset>
          ) : (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Máximo de jogadores</legend>
              <select
                value={max}
                onChange={e=>{
                  const next=Number(e.target.value);
                  setMax(next);
                  setWinners(v=>Math.min(v,next-1));
                }}
                aria-label="Máximo de jogadores"
                className="h-12 w-full rounded-xl border border-glass-border bg-navy px-3 text-base text-foreground"
              >
                {Array.from({length:capacity-(detectiveCreate?2:1)},(_,i)=>i+(detectiveCreate?3:2)).map(n=>
                  <option key={n} value={n}>{n} jogadores</option>)}
              </select>
              <p className="text-xs text-muted-foreground">
                {language==="en" ? `Maximum capacity: ${max} players (limit of ${capacity}).` : `Capacidade máxima: ${max} jogadores (limite de ${capacity}).`}
              </p>
            </fieldset>
          )}


          {mercyCreate&&<><p className="text-sm font-semibold text-muted-foreground">7 cartas iniciais · eliminação com 25 cartas</p><div className="rounded-2xl border border-glass-border bg-navy/40 p-3">
            <button type="button" className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 font-semibold text-cyan" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}><span className="flex items-center gap-2"><SlidersHorizontal className="size-5"/> Configurações avançadas</span>{advanced?<ChevronUp className="size-4"/>:<ChevronDown className="size-4"/>}</button>
            {advanced&&<div className="mt-3 border-t border-glass-border pt-3"><MercyRulesFields rules={mercyRules} onChange={setMercyRules}/></div>}
          </div></>}
          {dosCreate&&<div className="rounded-2xl border border-glass-border bg-navy/40 p-3">
            <button type="button" className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 font-semibold text-cyan" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}><span className="flex items-center gap-2"><SlidersHorizontal className="size-5"/> Configurações avançadas</span>{advanced?<ChevronUp className="size-4"/>:<ChevronDown className="size-4"/>}</button>
            {advanced&&<div className="mt-3 border-t border-glass-border pt-3"><DosRulesFields rules={dosRules} onChange={setDosRules}/></div>}
          </div>}
          {!azCreate&&!detectiveCreate&&<fieldset className="space-y-2">
            <legend className="text-sm font-medium">Quantidade de vencedores</legend>
            <select value={winners} onChange={e=>setWinners(Number(e.target.value))}
              className="h-11 w-full rounded-xl border border-glass-border bg-navy px-3 text-foreground"
              aria-label="Quantidade de vencedores">
              {Array.from({length:Math.max(1,totalPlayers-1)},(_,i)=>i+1).map(n=>
                <option key={n} value={n}>{n} {n===1?"vencedor":"vencedores"}</option>)}
            </select>
            <p className="text-xs text-muted-foreground">
              No início da partida, o limite é ajustado para N − 1, conforme o número de participantes.
            </p>
          </fieldset>}
          {azCreate&&<AzSettings settings={azSettings} onChange={setAzSettings}/>}
          {detectiveCreate&&<div className="rounded-2xl border border-glass-border bg-navy/40 p-3">
            <button type="button" className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 font-semibold text-cyan" onClick={()=>setAdvanced(v=>!v)} aria-expanded={advanced}><span className="flex items-center gap-2"><SlidersHorizontal className="size-5"/> Configurações avançadas</span>{advanced?<ChevronUp className="size-4"/>:<ChevronDown className="size-4"/>}</button>
            {advanced&&<div className="mt-3 border-t border-glass-border pt-3"><DetectiveSettings settings={detectiveSettings} onChange={setDetectiveSettings}/></div>}
          </div>}
          {!azCreate&&!detectiveCreate&&!dosCreate&&!mercyCreate&&<><div className="rounded-2xl border border-glass-border bg-navy/40 p-3">
            <button type="button" className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 font-semibold text-cyan" onClick={() => setAdvanced(v => !v)} aria-expanded={advanced}>
              <span className="flex items-center gap-2"><SlidersHorizontal className="size-5" /> Configurações avançadas</span>
              {advanced ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
            {advanced && (
              <div className="mt-3 border-t border-glass-border pt-3">
                <AdvancedRoomSettingsFields startingCards={startingCards} rules={rules} cards={cards}
                  onStartingCardsChange={setStartingCards} onRulesChange={setRules} onCardsChange={setCards}/> 
              </div>
            )}
          </div></>}

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy || !valid}>
            {busy && <Loader2 className="animate-spin" />} {offline?"Iniciar partida offline":"Criar e abrir sala"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
