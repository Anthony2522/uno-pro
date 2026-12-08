import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, Pencil, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/uno/errors";
import {offlineWallet,syncOfflineRewards,cacheOnlineWallet} from "@/lib/uno/offlineRewards";
import { guestPortrait, useReadyGuest } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import { AVATAR_COUNT } from "../../../server/avatars.js";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { cleanNickname } from "./NicknameForm";
import { galleryAvatar, PlayerAvatar } from "./PlayerAvatar";
import { api, type OnlineStats, type Wallet } from "@/lib/uno/api";
import { GameStatsRows, RewardBalances } from "./PlayerStats";

const maxSourceBytes = 12 * 1024 * 1024;
const cropSize = 256;

export function ProfileDialog({ onClose, theme="uno" }: { onClose: () => void;theme?:"uno"|"dos" }) {
  const { guest, isDev, saveProfile, signOut, authenticateGoogle } = useReadyGuest();
  const { tr, language } = useLanguage();
  const en = language === "en";
  const [editing, setEditing] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [stats, setStats] = useState<OnlineStats | null>(guest.online_stats ?? null);
  const [wallet, setWallet] = useState<Wallet | null>(()=>offlineWallet(guest.guest_id,guest.wallet));
  const [statsLoading, setStatsLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setStatsLoading(!guest.localOnly);
    const refresh=()=>{if(active)setWallet(offlineWallet(guest.guest_id,guest.wallet));};
    window.addEventListener("uno-wallet-change",refresh);
    refresh();
    if (!guest.localOnly) void syncOfflineRewards(guest.guest_id,guest.token).then(()=>api.whoami(guest.token)).then(p => {
      if (active) { setStats(p.online_stats ?? {});cacheOnlineWallet(guest.guest_id,p.wallet??{coins:0,diamonds:0});refresh(); }
    }).catch(() => {}).finally(() => { if (active) setStatsLoading(false); });
    return () => { active = false; window.removeEventListener("uno-wallet-change",refresh); };
  }, [guest.token, guest.localOnly]);
  const [nickname, setNickname] = useState(guest.nickname);
  const [selected, setSelected] = useState<number>();
  const [image, setImage] = useState<HTMLImageElement>();
  const [zoom, setZoom] = useState(1);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [busy, setBusy] = useState(false);
  const [loadingImage, setLoadingImage] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const photoRequest = useRef(0);
  const clean = cleanNickname(nickname);
  const dirty = clean !== guest.nickname || selected !== undefined || !!image;
  const length = [...clean].length;
  const canSave = dirty && length >= 2 && length <= 18;
  const currentPortrait = guestPortrait(guest);

  useEffect(() => {
    if (!canvas.current || !image) return;
    const diameter = Math.min(image.naturalWidth, image.naturalHeight) / zoom;
    const left = (image.naturalWidth - diameter) * horizontal / 100;
    const top = (image.naturalHeight - diameter) * vertical / 100;
    const context = canvas.current.getContext("2d", { alpha: false });
    if (!context) return;
    context.fillStyle = "#080f2c";
    context.fillRect(0, 0, cropSize, cropSize);
    context.drawImage(image, left, top, diameter, diameter, 0, 0, cropSize, cropSize);
  }, [image, zoom, horizontal, vertical]);

  async function choosePhoto(file?: File) {
    if (!file) return;
    const request = ++photoRequest.current;
    setError("");
    setLoadingImage(false);
    if (file.size > maxSourceBytes) {
      setError("Escolha uma foto de até 12 MB.");
      return;
    }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError("Escolha uma imagem JPG, PNG ou WebP.");
      return;
    }
    const url = URL.createObjectURL(file);
    setLoadingImage(true);
    try {
      const source = new Image();
      source.src = url;
      await source.decode();
      if (source.naturalWidth * source.naturalHeight > 32_000_000) throw new Error("INVALID_PHOTO");
      if (photoRequest.current !== request) return;
      setSelected(undefined);
      setImage(source);
      setZoom(1);
      setHorizontal(50);
      setVertical(50);
    } catch (error) {
      if (photoRequest.current === request) setError(errorMessage(new Error("INVALID_PHOTO")));
    } finally {
      URL.revokeObjectURL(url);
      if (photoRequest.current === request) setLoadingImage(false);
    }
  }

  async function action(run: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await run(); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave || busy || loadingImage) return;
    void action(async () => {
      let photo = image ? canvas.current?.toDataURL("image/jpeg", 0.87) : undefined;
      if (photo && photo.length > 129_000) photo = canvas.current?.toDataURL("image/jpeg", 0.65);
      await saveProfile({ nickname: clean, avatarIndex: selected, photo });
      toast.success(tr("Perfil atualizado."));
      setSelected(undefined);
      setImage(undefined);
      setEditing(false);
    });
  }

  function toggleEditing() {
    if (editing) {
      ++photoRequest.current;
      setNickname(guest.nickname);
      setSelected(undefined);
      setImage(undefined);
      setLoadingImage(false);
      setError("");
    } else {
      setNickname(guest.nickname);
    }
    setEditing(value => !value);
  }

  return (
    <DialogContent onOpenAutoFocus={event => { event.preventDefault(); titleRef.current?.focus({ preventScroll: true }); }} className={`glass-strong max-h-[90dvh] w-[calc(100%_-_1.5rem)] overflow-y-auto rounded-3xl border-glass-border sm:max-w-md ${theme==="dos"?"dos-theme":""}`}>
      <DialogHeader>
        <DialogTitle ref={titleRef} tabIndex={-1} className="font-display outline-none">{tr("Meu perfil")}</DialogTitle>
        <DialogDescription className="sr-only">{en ? "Your profile and online game statistics" : "Seu perfil e suas estatísticas de partidas online"}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-col items-center gap-2 text-center">
        <div className="flex max-w-full items-center gap-3">
          <PlayerAvatar id={guest.guest_id} name={guest.nickname} size="lg" portrait={currentPortrait} />
          <div className="min-w-0 text-left">
            <p className="break-words text-xl font-bold">{guest.nickname}</p>
            {isDev && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-cyan"><ShieldCheck className="size-4 shrink-0" />{en?"Developer access":"Acesso desenvolvedor"}</p>}
          </div>
        </div>
        {guest.google_linked && <p className="text-xs text-muted-foreground">{tr("Conta Google vinculada")}</p>}
      </div>
      <RewardBalances wallet={wallet}/>
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">{en ? "Online statistics" : "Estatísticas online"}</h3>
        {stats ? <GameStatsRows stats={stats}/> : <p className="text-xs text-muted-foreground">{statsLoading ? (en ? "Loading…" : "Carregando…") : (en ? "Connect to view your online statistics." : "Conecte-se para consultar suas estatísticas online.")}</p>}
      </section>
      <Button type="button" variant="glass" disabled={busy} onClick={toggleEditing} aria-expanded={editing} aria-controls="profile-edit-fields">
        <Pencil className="size-4" /> {editing ? (en ? "Cancel changes" : "Cancelar alterações") : (en ? "Make changes" : "Fazer alterações")}
      </Button>
      {editing && <form id="profile-edit-fields" onSubmit={submit} className="grid gap-3 rounded-2xl border border-glass-border p-3">
        <div className="flex items-end gap-3">
          <PlayerAvatar id={guest.guest_id} name={guest.nickname} size="lg"
            portrait={selected === undefined ? currentPortrait : { avatar_index: selected }} />
          <label className="grid min-w-0 flex-1 gap-1 text-sm">
            {tr("Seu apelido")}
            <Input autoComplete="nickname" maxLength={36} value={nickname} disabled={busy}
              onChange={event => setNickname(event.target.value)} aria-invalid={length < 2 || length > 18} />
          </label>
        </div>
        <fieldset className="grid gap-2" disabled={busy}>
          <legend className="mb-2 text-sm font-semibold">Fotos do acervo</legend>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: AVATAR_COUNT }, (_, index) => (
              <button key={index} type="button" aria-label={`${tr("Foto do acervo")} ${index + 1}`}
                aria-pressed={!image && (selected === index || (selected === undefined && !currentPortrait.avatar_url && currentPortrait.avatar_index === index))}
                className="aspect-square overflow-hidden rounded-full border-2 border-transparent focus-visible:outline-2 focus-visible:outline-cyan aria-pressed:border-cyan"
                onClick={() => { setSelected(index); setImage(undefined); setError(""); ++photoRequest.current; setLoadingImage(false); }}>
                <img src={galleryAvatar(index)} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-1 text-sm">
          Enviar foto da galeria
          <Input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event => {
            void choosePhoto(event.target.files?.[0]);
            event.currentTarget.value = "";
          }} />
        </label>
        {image && <fieldset className="grid gap-2" disabled={busy}>
          <legend className="mb-2 text-sm font-semibold">Ajustar enquadramento</legend>
          <canvas ref={canvas} width={cropSize} height={cropSize} aria-label="Prévia da foto"
            className="mx-auto size-32 rounded-full ring-2 ring-cyan/50" />
          <label className="grid grid-cols-[1fr_3fr] items-center gap-2 text-sm">Zoom
            <input type="range" min={1} max={4} step={0.05} value={zoom} onChange={event => setZoom(+event.target.value)} />
          </label>
          <label className="grid grid-cols-[1fr_3fr] items-center gap-2 text-sm">Horizontal
            <input type="range" min={0} max={100} value={horizontal} onChange={event => setHorizontal(+event.target.value)} />
          </label>
          <label className="grid grid-cols-[1fr_3fr] items-center gap-2 text-sm">Vertical
            <input type="range" min={0} max={100} value={vertical} onChange={event => setVertical(+event.target.value)} />
          </label>
        </fieldset>}
        <Button type="submit" variant="hero" disabled={!canSave || busy || loadingImage}>
          {(busy || loadingImage) && <Loader2 className="animate-spin" />} Salvar alterações
        </Button>
      </form>}
      {!guest.google_linked && <div className="grid gap-2">
          <>
            <Button type="button" variant="glass" disabled={busy || dirty || loadingImage || guest.localOnly || guest.pendingProfile}
              onClick={() => setLink(value => !value)} aria-expanded={link}>
              Vincular conta Google
            </Button>
            {link && <GoogleSignInButton token={guest.token} disabled={busy || dirty || loadingImage || !!guest.pendingProfile}
              onCredential={async credential => {
                await authenticateGoogle(credential, undefined, true);
                toast.success(tr("Conta Google vinculada"));
                onClose();
              }} />}
          </>
      </div>}
      {guest.google_linked && !isDev && !guest.localOnly && <div className="grid gap-2">
        <Button type="button" variant="glass" disabled={busy || dirty || loadingImage} onClick={()=>setLink(value=>!value)} aria-expanded={link}>
          {en?"Revalidate Google account":"Revalidar conta Google"}
        </Button>
        {link && <GoogleSignInButton token={guest.token} disabled={busy || dirty || loadingImage} onCredential={async credential=>{
          await authenticateGoogle(credential, undefined, true);
          setLink(false);
          toast.success(en?"Google account verified":"Conta Google revalidada");
        }}/>} 
      </div>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="button" variant="outline" disabled={busy} onClick={() => void action(signOut)}>{tr("Sair da conta")}</Button>
    </DialogContent>
  );
}
