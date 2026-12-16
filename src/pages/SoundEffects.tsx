/**
 * THE SOUND EFFECTS (2026-12-16, user: "ses atölyesi gibi, föy gibi bir tab
 * daha… deneme yapıp sonra beğendiğimi seçip save edeyim ya da dışarıdan
 * yükleyeyim… UX'e dikkat et, elim açık olsun").
 *
 * The app's list of sounds (`sfx.ts`, ~76 sounds, 204 variants) on the left;
 * one sound at a time on the right:
 *
 *   Çeşitler   its places (right-1 … right-5), each holding the try chosen for it
 *   Dene       ElevenLabs' text-to-sound from the list's English description,
 *              1–3 tries at a click; every try is a paid job the server keeps
 *   Yükle      a file of one's own (Pixabay, Kenney, a recording)
 *   Denemeler  every try, to listen to and put in a place
 *
 * Nothing paid starts without a click; what a click spent is shown after it
 * (the account's credits, read before and after). Nothing is sent to the
 * phone from here yet: "Seçilenleri indir" gives the chosen files in the
 * list's folders and names, for the app.
 */
import React from "react";
import { CheckCircle2, ChevronDown, ChevronUp, CircleHelp, Download, Info, Music, RefreshCw, Sparkles, Trash2, Upload, Wand2 } from "lucide-react";
import { PlayButton } from "../components/Media";
import { Chips, Meter, Notice, Panel, Pill, Range, SearchField } from "../components/common";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useStore } from "../store";
import { useKeys } from "../components/Keys";
import { assetBlob } from "../blobs";
import { codeOf, credits, newJobId, sfxGen, uploadAsset } from "../api";
import { useSticky } from "../lib/sticky";
import { unzipStore, zipStore } from "../zip";
import { isLadder, prepareSound } from "../lib/soundprep";
import { SFX_GROUPS, SFX_LIST, type SfxSpec } from "../sfx";
import type { Asset, SfxEntry } from "../types";
import { cn } from "@/lib/utils";

const PRIORITY: Record<SfxSpec["priority"], { label: string; tone: "accent" | "plain" | "warn" }> = {
  1: { label: "önce", tone: "accent" }, 2: { label: "sonra", tone: "plain" }, 3: { label: "isteğe bağlı", tone: "plain" },
};
const groupTitle = (id: string) => SFX_GROUPS.find((g) => g.id === id)?.title ?? id;
const EMPTY: SfxEntry = { takes: [], chosen: [] };
const filled = (e: SfxEntry, n: number) => Array.from({ length: n }, (_, i) => e.chosen[i] ?? null).filter(Boolean).length;
const slotName = (s: SfxSpec, i: number) => (s.count > 1 ? `${s.id}-${i + 1}` : s.id);

export function SoundEffects() {
  const { db } = useStore();
  const hasKey = !!useKeys()?.elevenlabs.set;
  const [sel, setSel] = useSticky("sfx.sel", SFX_LIST[0]!.id, (v) => SFX_LIST.some((s) => s.id === v));
  const [group, setGroup] = useSticky<string>("sfx.group", "all");
  const [pri, setPri] = useSticky<"all" | "1" | "2" | "3">("sfx.pri", "all");
  const [state, setState] = useSticky<"all" | "missing" | "done">("sfx.state", "all");
  const [q, setQ] = React.useState("");
  const [help, setHelp] = useSticky("sfx.help", true);

  const entry = (id: string) => db.sfx[id] ?? EMPTY;
  const all = SFX_LIST.reduce((n, s) => n + s.count, 0);
  const have = SFX_LIST.reduce((n, s) => n + filled(entry(s.id), s.count), 0);
  const firsts = SFX_LIST.filter((s) => s.priority === 1);
  const haveFirst = firsts.reduce((n, s) => n + filled(entry(s.id), s.count), 0);
  const allFirst = firsts.reduce((n, s) => n + s.count, 0);

  const shown = SFX_LIST.filter((s) => {
    if (group !== "all" && s.group !== group) return false;
    if (pri !== "all" && String(s.priority) !== pri) return false;
    const done = filled(entry(s.id), s.count) === s.count;
    if (state === "missing" && done) return false;
    if (state === "done" && !done) return false;
    if (q && !`${s.id} ${s.when} ${s.hints}`.toLocaleLowerCase("tr").includes(q.toLocaleLowerCase("tr"))) return false;
    return true;
  });
  const spec = SFX_LIST.find((s) => s.id === sel) ?? SFX_LIST[0]!;
  /* moving through the list with the keyboard: the next sound still missing something */
  const nextMissing = () => {
    const i = shown.findIndex((s) => s.id === spec.id);
    const after = [...shown.slice(i + 1), ...shown.slice(0, i)].find((s) => filled(entry(s.id), s.count) < s.count);
    if (after) setSel(after.id);
  };

  return (
    <div className="space-y-5">
      {help ? <HowTo onClose={() => setHelp(false)} /> : (
        <Button variant="ghost" size="sm" onClick={() => setHelp(true)}><CircleHelp />Nasıl çalışır?</Button>
      )}
      {!hasKey && (
        <Notice tone="warn" icon={<Info />}>
          ElevenLabs anahtarı girilmemiş: deneme üretilemez, ama dosya yükleyebilirsiniz. Anahtar "Ses ayarları" sekmesinde girilir.
        </Notice>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Meter label="Bütün sesler (seçili çeşit)" have={have} of={all} />
        <Meter label={<span>Önce yapılacaklar <Pill tone="accent" className="ml-1">önce</Pill></span>} have={haveFirst} of={allFirst} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchField value={q} onChange={setQ} placeholder="Ara: ding, boing, köpek…" />
        <Chips value={pri} onChange={setPri} items={[{ id: "all", label: "Hepsi" }, { id: "1", label: "Önce" }, { id: "2", label: "Sonra" }, { id: "3", label: "İsteğe bağlı" }]} />
        <Chips value={state} onChange={setState} items={[{ id: "all", label: "Her durum" }, { id: "missing", label: "Eksik" }, { id: "done", label: "Tamam" }]} />
      </div>
      <Chips value={group} onChange={setGroup}
             items={[{ id: "all", label: "Bütün gruplar" }, ...SFX_GROUPS.map((g) => ({ id: g.id, label: g.title.split(" (")[0]! }))]} />

      <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_1fr]">
        {/* the list */}
        <div className="max-h-[70vh] overflow-y-auto rounded-xl border bg-card">
          {shown.length === 0 && <p className="p-4 text-sm text-muted-foreground">Bu süzgeçle ses yok.</p>}
          {SFX_GROUPS.filter((g) => shown.some((s) => s.group === g.id)).map((g) => (
            <div key={g.id}>
              <div className="sticky top-0 z-10 border-b bg-muted/80 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">
                {g.title.split(" (")[0]}
              </div>
              {shown.filter((s) => s.group === g.id).map((s) => {
                const n = filled(entry(s.id), s.count), done = n === s.count;
                return (
                  <button key={s.id} type="button" onClick={() => setSel(s.id)} data-testid={`sfx-item-${s.id}`}
                          className={cn("flex w-full items-center gap-2 border-b px-3 py-2 text-left text-sm last:border-b-0 hover:bg-muted/60",
                                        s.id === spec.id && "bg-primary/10 hover:bg-primary/10")}>
                    {done ? <CheckCircle2 className="size-4 shrink-0 text-success" />
                          : <span className="size-4 shrink-0 rounded-full border-2 border-muted-foreground/30" />}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{s.id}</span>
                      <span className="block truncate text-xs text-muted-foreground">{s.when}</span>
                    </span>
                    {s.priority === 1 && <Pill tone="accent">önce</Pill>}
                    <span className={cn("tabular-nums text-xs", done ? "text-success" : "text-muted-foreground")}>{n}/{s.count}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <Sound key={spec.id} spec={spec} hasKey={hasKey} onNext={nextMissing} />
      </div>

      <DownloadChosen />
      <MoveAll />
    </div>
  );
}

/* ── how it works, open until closed ─────────────────────────────────────── */

function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <Notice tone="accent" icon={<CircleHelp />} action={<Button size="sm" variant="ghost" onClick={onClose}>Anladım, gizle</Button>}>
      <div className="space-y-2 text-foreground">
        <p className="font-semibold">Uygulamanın ses efektleri, burada tek tek hazırlanır.</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li><b>Soldan bir ses seçin.</b> Her sesin birkaç <b>çeşidi</b> var (ör. <code>right-1 … right-5</code>); uygulama her seferinde birini rastgele çalar, aynısını art arda çalmaz — böylece ses monoton olmaz.</li>
          <li><b>Deneme üretin ya da dosya yükleyin.</b> "Dene" ElevenLabs'e İngilizce tarifi gönderir ve 1–3 deneme getirir. Tarifi değiştirebilir, alttaki önerilere tıklayabilirsiniz. Elinizde dosya varsa (Pixabay, Kenney, kendi kaydınız) "Dosya yükle".</li>
          <li><b>Dinleyin, beğendiğinizi seçin.</b> Denemenin yanındaki numaraya (1, 2, 3…) basınca o çeşidin yerine konur. Bir çeşide yenisini koymak eskisini değiştirir; hiçbir deneme kaybolmaz.</li>
          <li><b>Uygulamaya gönderin.</b> Uygulamanın her sesi için kendi dosyaları var; burada seçtikleriniz ancak o sesin altındaki "Uygulamaya gönder"e basınca ve "Yayınla"dan sonra telefonlara iner, uygulama güncellemesi gerekmez. Göndermediğiniz ses uygulamanın kendi sesiyle çalar.</li>
        </ol>
        <p className="text-muted-foreground">
          İyi efekt: kısa, temiz, sevimli; <b>ceza gibi duyulan ses yok</b> (yanlışta yumuşak bir "bup"). Bir sesin çeşitleri aynı aileden olsun ama kopya olmasın.
          Her deneme ücretlidir; harcanan kredi her üretimden sonra yazılır. Müzik ElevenLabs efektiyle yapılmaz: dosya olarak yüklenir.
        </p>
      </div>
    </Notice>
  );
}

/* ── one sound ────────────────────────────────────────────────────────────── */

function Sound({ spec, hasKey, onNext }: { spec: SfxSpec; hasKey: boolean; onNext: () => void }) {
  const { db, setSfx, addSfxTake, removeSfxTake, chooseSfx, liveSfx, readySfx, addAssetMeta } = useStore();
  const e = db.sfx[spec.id] ?? EMPTY;
  const assetOf = (id: string | null) => (id ? db.assets.find((a) => a.id === id) : undefined);
  const [prompt, setPrompt] = React.useState(e.prompt ?? spec.prompt);
  const maxSec = spec.loop ? 30 : 10;
  const [auto, setAuto] = React.useState(e.duration === null || (e.duration === undefined && spec.seconds === null));
  const [secs, setSecs] = React.useState(e.duration ?? spec.seconds ?? 1);
  const [influence, setInfluence] = React.useState(e.influence ?? 0.4);
  const [tries, setTries] = useSticky<"1" | "2" | "3">("sfx.tries", "3");
  const [busy, setBusy] = React.useState<"" | "gen" | "upload">("");
  const [done, setDone] = React.useState(0);
  const [errors, setErrors] = React.useState<string[]>([]);
  const [spent, setSpent] = React.useState<number | null>(null);
  const [left, setLeft] = React.useState<{ used: number; limit: number } | null>(null);
  const file = React.useRef<HTMLInputElement>(null);
  const readCredits = React.useCallback(() => credits().then((c) => { setLeft(c); return c; }).catch(() => null), []);
  React.useEffect(() => { if (hasKey && !spec.music) void readCredits(); }, [hasKey, spec.music, readCredits]);

  /* the description is the sound's own: kept as it is typed (the list's own is not stored) */
  const keep = (v: string) => { setPrompt(v); setSfx(spec.id, { prompt: v === spec.prompt ? undefined : v }); };
  const chosen = Array.from({ length: spec.count }, (_, i) => e.chosen[i] ?? null);
  const firstEmpty = chosen.findIndex((c) => !c);
  const hints = spec.hints.split(" / ").map((h) => h.trim()).filter(Boolean);

  const generate = async () => {
    const n = Number(tries);
    setBusy("gen"); setErrors([]); setDone(0); setSpent(null);
    setSfx(spec.id, { prompt, duration: auto ? null : secs, influence });
    const before = await readCredits();
    const errs: string[] = [];
    for (let i = 0; i < n; i++) {
      try {
        const a = await sfxGen({ text: prompt, duration_seconds: auto ? null : secs, prompt_influence: influence,
                                 loop: spec.loop, name: `${spec.id}-try`, jobId: newJobId() });
        addAssetMeta(a);
        addSfxTake(spec.id, { asset: a.id, source: "eleven", prompt });
      } catch (err) {
        errs.push(codeOf(err) === "PROVIDER_BLOCKED" ? "ElevenLabs bu tarifi reddetti; tarifi değiştirip deneyin." : (err as Error).message);
        if (/anahtar|401|403/i.test((err as Error).message)) break;
      }
      setDone(i + 1);
    }
    const after = await readCredits();
    if (before && after) setSpent(Math.max(0, after.used - before.used));
    setErrors(errs); setBusy("");
  };

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy("upload"); setErrors([]);
    const errs: string[] = [];
    for (const f of Array.from(files)) {
      try {
        if (!f.type.startsWith("audio/") && !/\.(mp3|wav|m4a|ogg|aac)$/i.test(f.name)) throw new Error(`${f.name}: ses dosyası değil.`);
        const a = await uploadAsset(f, f.name);
        addAssetMeta(a);
        addSfxTake(spec.id, { asset: a.id, source: "upload", prompt: f.name });
      } catch (err) { errs.push((err as Error).message); }
    }
    setErrors(errs); setBusy("");
    if (file.current) file.current.value = "";
  };

  /* TO THE APP. A sound that is sent replaces the app's own files of that
     sound with the chosen takes, at the next "Yayınla". Each chosen take is
     first made ready for the phone (`lib/soundprep.ts`: cut to the sound,
     levelled, a ladder's note) -- here, as soon as the sound is sent or a
     place changes; a take that could not be made ready is said so, and is
     not tried again until asked. */
  const live = !!e.live;
  const kind = spec.id.startsWith("amb-") ? "ambient" as const : spec.music && !spec.id.startsWith("music-win") ? "music" as const : "effect" as const;
  const waiting = chosen.map((c, i) => ({ c, i })).filter((x): x is { c: string; i: number } => !!x.c && !e.ready?.[x.c]);
  const waitKey = waiting.map((x) => `${x.c}@${x.i}`).join();
  const [prepping, setPrepping] = React.useState(false);
  const [prepError, setPrepError] = React.useState("");
  const failed = React.useRef("");
  const prepare = React.useCallback(async () => {
    setPrepping(true); setPrepError("");
    try {
      for (const { c, i } of waiting) {
        const a = assetOf(c);
        if (!a) throw new Error(`${slotName(spec, i)}: dosyası kütüphanede yok.`);
        const r = await prepareSound(a, spec.id, i, kind);
        if ("file" in r) {
          const made = await uploadAsset(r.file, `${slotName(spec, i)}-app.wav`);
          addAssetMeta(made);
          readySfx(spec.id, c, { asset: made.id });
        } else readySfx(spec.id, c, { gain: Math.round(r.gain * 100) / 100 });
      }
      failed.current = "";
    } catch (err) { failed.current = waitKey; setPrepError((err as Error).message); }
    setPrepping(false);
  }, [waitKey, spec.id, kind]);                                  // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (live && waiting.length && !prepping && failed.current !== waitKey) void prepare();
  }, [live, waitKey, prepping, prepare]);                        // eslint-disable-line react-hooks/exhaustive-deps
  const chosenCount = chosen.filter(Boolean).length;

  const removeTake = (id: string, asset: string) => {
    const inUse = chosen.includes(asset);
    if (!confirm(inUse ? "Bu deneme bir çeşidin yerinde. Çeşitten çıkarılıp denemelerden silinsin mi?" : "Bu deneme listeden silinsin mi?")) return;
    removeSfxTake(spec.id, id);
  };

  return (
    <div className="space-y-4" data-testid="sfx-sound">
      <Panel
        title={<span className="flex flex-wrap items-center gap-2"><span className="font-mono">{spec.id}</span>
          <Pill tone={PRIORITY[spec.priority].tone}>{PRIORITY[spec.priority].label}</Pill>
          <span className="text-sm font-normal text-muted-foreground">{groupTitle(spec.group)}</span></span>}
        description={<span><b>Ne zaman çalar:</b> {spec.when} · <b>Süre:</b> {spec.duration}</span>}
        action={<Button variant="outline" size="sm" onClick={onNext}>Sıradaki eksik<ChevronDown /></Button>}>
        {/* the variants' places */}
        <div className="space-y-2">
          <div className="text-sm font-medium">Çeşitler <span className="font-normal text-muted-foreground">— uygulama bunlardan birini rastgele çalar</span></div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
            {chosen.map((c, i) => {
              const a = assetOf(c);
              return (
                <div key={i} data-testid={`sfx-slot-${i + 1}`}
                     className={cn("flex items-center gap-2 rounded-lg border px-2.5 py-2", a ? "border-success/40 bg-success/5" : "border-dashed text-muted-foreground")}>
                  {a ? <PlayButton asset={a} /> : <span className="flex size-8 items-center justify-center rounded-full border border-dashed text-xs">{i + 1}</span>}
                  <span className="min-w-0 flex-1 truncate font-mono text-xs">{slotName(spec, i)}</span>
                  {a ? <Button variant="ghost" size="icon-sm" aria-label="Çeşitten çıkar" onClick={() => chooseSfx(spec.id, i, null, spec.count)}><Trash2 /></Button>
                     : <span className="text-xs">boş</span>}
                </div>
              );
            })}
          </div>
        </div>
        {/* to the app */}
        <div data-testid="sfx-live" className={cn("mt-4 flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5", live ? "border-success/40 bg-success/5" : "bg-muted/40")}>
          <div className="min-w-0 flex-1 text-sm">
            {live
              ? <><b>Uygulamaya gönderiliyor.</b> Sıradaki "Yayınla"da uygulama bu sesi <b>yalnız buradaki {chosenCount} çeşitle</b> çalar.
                  {prepping ? " Çeşitler telefona hazırlanıyor…" : waiting.length ? ` ${waiting.length} çeşit hazırlanmadı.` : chosenCount ? " Çeşitler hazır (kırpıldı, seviyesi eşitlendi)." : " Henüz seçili çeşit yok: uygulama kendi sesini çalar."}</>
              : <><b>Uygulama kendi sesini çalıyor.</b> Bu sesi değiştirmek için çeşitleri seçin, sonra "Uygulamaya gönder"e basın ve yayınlayın.</>}
            {isLadder(spec.id) && <span className="text-muted-foreground"> Bu ses bir nota merdivenidir: çeşitler 1'den {spec.count}'e alçaktan yükseğe çalınır; hazırlanırken notaları kendiliğinden ayarlanır.</span>}
            {prepError && <span className="block text-destructive">Hazırlanamadı: {prepError}</span>}
          </div>
          {prepping && <Spinner />}
          {live && !prepping && waiting.length > 0 && <Button variant="outline" size="sm" onClick={() => { failed.current = ""; void prepare(); }}>Hazırla</Button>}
          <Button size="sm" variant={live ? "outline" : "default"} disabled={!live && !chosenCount} data-testid="sfx-live-toggle"
                  onClick={() => liveSfx(spec.id, !live)}>
            {live ? "Gönderme, uygulamanınki çalsın" : "Uygulamaya gönder"}
          </Button>
        </div>
      </Panel>

      {/* making tries */}
      {spec.music ? (
        <Notice icon={<Music />} action={<UploadButton busy={busy === "upload"} file={file} onFiles={upload} />}>
          Bu bir <b>müzik parçası</b>: ElevenLabs'in ses efekti aracı müzik yapmaz. Pixabay'da (müzik → çocuk, ücretsiz, ticari serbest) bulup yükleyin;
          dikişsiz döngüye uygulama tarafında çevrilir. <b>Aranacak tarz:</b> <i>{spec.hints}</i>
        </Notice>
      ) : (
        <Panel title="Yeni deneme" icon={<Wand2 />}
          description="ElevenLabs'e İngilizce tarif gider. Kısa ve net yazın: ne sesi, nasıl bir his (cute, soft, cartoon), ne kadar kısa."
          action={<UploadButton busy={busy === "upload"} file={file} onFiles={upload} />}>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label htmlFor="sfx-prompt" className="text-sm font-medium">Tarif <span className="font-normal text-muted-foreground">— ElevenLabs'e giden İngilizce metin; değiştirebilirsiniz, bu ses için saklanır</span></label>
                {prompt !== spec.prompt
                  ? <span className="text-xs text-primary">değiştirildi · <button type="button" className="underline" onClick={() => keep(spec.prompt)}>listedekine dön</button></span>
                  : <span className="text-xs text-muted-foreground">listedeki tarif</span>}
              </div>
              <Textarea id="sfx-prompt" value={prompt} onChange={(ev) => keep(ev.target.value)} rows={2} maxLength={450} data-testid="sfx-prompt"
                        placeholder="ör. bright cheerful marimba ding, single note, cute, kids game" />
            </div>
            {hints.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-muted-foreground">Öneriler:</span>
                {hints.map((h) => (
                  <button key={h} type="button" onClick={() => keep(h)}
                          className={cn("rounded-full border px-2 py-0.5 hover:bg-muted", h === prompt && "border-primary/40 bg-primary/10 text-primary")}>{h}</button>
                ))}
              </div>
            )}
            <div className="grid gap-5 sm:grid-cols-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">Süre</span>
                  <label className="flex items-center gap-1.5 text-muted-foreground">
                    <input type="checkbox" checked={auto} onChange={(ev) => setAuto(ev.target.checked)} />otomatik
                  </label>
                </div>
                {auto ? <p className="text-xs text-muted-foreground">ElevenLabs tarife göre seçer. Kısa sesler için süre vermek daha iyi sonuç verir (listede: {spec.duration}).</p>
                      : <Range label="Saniye" value={secs} onChange={setSecs} min={0.5} max={maxSec} step={0.1} />}
              </div>
              <div className="space-y-1">
                <Range label="Tarife bağlılık" value={influence} onChange={setInfluence} min={0} max={1} step={0.05} />
                <p className="text-xs text-muted-foreground">Yüksek: tarife sadık. Düşük: daha çeşitli, sürprizli. Çeşit üretirken 0,3–0,5 iyi.</p>
              </div>
              <div className="space-y-2">
                <div className="text-sm font-medium">Kaç deneme</div>
                <Chips value={tries} onChange={setTries} items={[{ id: "1", label: "1" }, { id: "2", label: "2" }, { id: "3", label: "3" }]} />
                {spec.loop && <p className="text-xs text-muted-foreground">Bu bir ortam sesi: <b>dikişsiz döngü</b> olarak üretilir.</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={generate} disabled={!hasKey || busy !== "" || !prompt.trim()} data-testid="sfx-generate">
                {busy === "gen" ? <Spinner /> : <Sparkles />}
                {busy === "gen" ? `Üretiliyor… ${done}/${tries}` : `${tries} deneme üret`}
              </Button>
              {left && <span className="text-sm text-muted-foreground tabular-nums">Kalan kredi: {(left.limit - left.used).toLocaleString("tr-TR")}
                <button type="button" className="ml-1 align-middle" aria-label="Krediyi yenile" onClick={() => void readCredits()}><RefreshCw className="inline size-3.5" /></button></span>}
              {spent !== null && <Pill tone="plain">Bu üretim {spent.toLocaleString("tr-TR")} kredi harcadı</Pill>}
            </div>
          </div>
        </Panel>
      )}
      {errors.length > 0 && <Notice tone="bad">{errors.join(" · ")}</Notice>}

      {/* the tries */}
      <Panel title={`Denemeler (${e.takes.length})`}
        description={e.takes.length ? "Dinleyin; beğendiğinizin numarasına basın, o çeşidin yerine konur." : undefined}>
        {e.takes.length === 0 ? (
          <p className="text-sm text-muted-foreground">Henüz deneme yok. Yukarıdan üretin ya da bir dosya yükleyin.</p>
        ) : (
          <ul className="divide-y">
            {e.takes.map((t) => {
              const a = assetOf(t.asset);
              const at = chosen.indexOf(t.asset);
              return (
                <li key={t.id} className="flex flex-wrap items-center gap-3 py-2.5" data-testid="sfx-take">
                  {a ? <PlayButton asset={a} /> : <span className="size-8" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">{t.prompt || "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.source === "eleven" ? "ElevenLabs" : "Yüklendi"} · {new Date(t.createdAt).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                      {at >= 0 && <span className="ml-1.5 font-medium text-success">· {slotName(spec, at)} yerinde</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1" role="group" aria-label="Çeşide koy">
                    <span className="mr-1 text-xs text-muted-foreground">Koy:</span>
                    {chosen.map((c, i) => (
                      <Button key={i} size="icon-sm" variant={at === i ? "default" : i === firstEmpty ? "outline" : "ghost"}
                              className={cn(i === firstEmpty && at < 0 && "border-primary/50 text-primary")}
                              aria-label={`${slotName(spec, i)} yerine koy`} title={c && at !== i ? `${slotName(spec, i)} (dolu: değiştirir)` : slotName(spec, i)}
                              onClick={() => chooseSfx(spec.id, i, at === i ? null : t.asset, spec.count)}>{i + 1}</Button>
                    ))}
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label="Denemeyi sil" onClick={() => removeTake(t.id, t.asset)}><Trash2 /></Button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function UploadButton({ busy, file, onFiles }: { busy: boolean; file: React.RefObject<HTMLInputElement | null>; onFiles: (f: FileList | null) => void }) {
  return (
    <>
      <input ref={file} type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg" multiple hidden onChange={(ev) => onFiles(ev.target.files)} data-testid="sfx-file" />
      <Button variant="outline" size="sm" disabled={busy} onClick={() => file.current?.click()}>
        {busy ? <Spinner /> : <Upload />}Dosya yükle
      </Button>
    </>
  );
}

/* ── everything chosen, in the list's folders and names ─────────────────── */

function DownloadChosen() {
  const { db } = useStore();
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const picked = SFX_LIST.flatMap((s) => Array.from({ length: s.count }, (_, i) => ({ s, i, id: (db.sfx[s.id]?.chosen ?? [])[i] ?? null })))
    .filter((x) => x.id);
  const extOf = (a: Asset) => (a.mime?.includes("wav") ? "wav" : a.mime?.includes("mp4") || a.mime?.includes("m4a") || a.mime?.includes("aac") ? "m4a" : a.mime?.includes("ogg") ? "ogg" : "mp3");
  const go = async () => {
    setBusy(true); setErr("");
    try {
      const files = await Promise.all(picked.map(async ({ s, i, id }) => {
        const a = db.assets.find((x) => x.id === id)!;
        return { name: `${s.group}/${slotName(s, i)}.${extOf(a)}`, data: new Uint8Array(await (await assetBlob(a, "audio")).arrayBuffer()) };
      }));
      const url = URL.createObjectURL(zipStore(files));
      const el = document.createElement("a"); el.href = url; el.download = "glotkids-sesler.zip"; el.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  return (
    <Panel title="Seçilenleri indir" icon={<Download />}
      description="Seçili bütün çeşitler, listedeki klasör ve adlarla tek ZIP: uygulamaya bu dosyalar konur."
      action={<Button variant="ghost" size="sm" onClick={() => setOpen((v) => !v)}>{open ? <ChevronUp /> : <ChevronDown />}Ne olacak?</Button>}>
      <div className="space-y-3">
        {open && <p className="text-sm text-muted-foreground">
          Telefona bu sekmeden doğrudan bir şey gitmez. ZIP'i indirin (ya da klasörü Claude'a söyleyin): dosyalar kesilir,
          sessizliği kırpılır, seviyesi eşitlenir ve uygulamaya konur; uygulama her olayda çeşitlerden birini rastgele çalar.
        </p>}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={go} disabled={busy || picked.length === 0}>{busy ? <Spinner /> : <Download />}{picked.length} dosyayı indir</Button>
          {picked.length === 0 && <span className="text-sm text-muted-foreground">Henüz seçili çeşit yok.</span>}
        </div>
        {err && <Notice tone="bad">{err}</Notice>}
      </div>
    </Panel>
  );
}

/**
 * FROM ONE PANEL TO ANOTHER (2026-12-16: the tries were made on the local
 * panel, and the live one opened with 0/204). "Dışa aktar" writes one ZIP:
 * every try of every sound as a file, and `efektler.json` -- each sound's
 * tries, places, description and settings. "İçe aktar" on the other panel
 * uploads the files and adds the entries. It only ADDS: a try already
 * brought in (its file carries its first id in its name) is skipped, a place
 * already filled here stays, and nothing is sent to the app by it.
 */
function MoveAll() {
  const { db, importSfx, addAssetMeta } = useStore();
  const [busy, setBusy] = React.useState<"" | "out" | "in">("");
  const [said, setSaid] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [at, setAt] = React.useState<[number, number]>([0, 0]);
  const file = React.useRef<HTMLInputElement>(null);
  const takes = Object.values(db.sfx).reduce((n, e) => n + e.takes.length, 0);
  const extOf = (a: Asset) => (a.mime?.includes("wav") ? "wav" : a.mime?.includes("mp4") || a.mime?.includes("m4a") || a.mime?.includes("aac") ? "m4a" : a.mime?.includes("ogg") ? "ogg" : "mp3");

  const out = async () => {
    setBusy("out"); setSaid(null);
    try {
      const ids = [...new Set(Object.values(db.sfx).flatMap((e) => e.takes.map((t) => t.asset)))];
      const files: { name: string; data: Uint8Array }[] = [];
      const names: Record<string, string> = {};
      setAt([0, ids.length]);
      for (const [i, id] of ids.entries()) {
        const a = db.assets.find((x) => x.id === id);
        if (!a) continue;                       // a try whose file is gone is not carried
        names[id] = `sfx-${id}.${extOf(a)}`;
        files.push({ name: `files/${names[id]}`, data: new Uint8Array(await (await assetBlob(a, "audio")).arrayBuffer()) });
        setAt([i + 1, ids.length]);
      }
      const sfx = Object.fromEntries(Object.entries(db.sfx).map(([k, e]) => [k, {
        prompt: e.prompt, duration: e.duration, influence: e.influence,
        takes: e.takes.filter((t) => names[t.asset]), chosen: e.chosen.map((c) => (c && names[c] ? c : null)) }]));
      const doc = new TextEncoder().encode(JSON.stringify({ kind: "glotkids-efektler", version: 1, names, sfx }));
      const url = URL.createObjectURL(zipStore([{ name: "efektler.json", data: doc }, ...files]));
      const el = document.createElement("a"); el.href = url; el.download = "glotkids-efektler-aktarim.zip"; el.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setSaid({ ok: true, text: `${files.length} deneme tek dosyada indirildi (glotkids-efektler-aktarim.zip). Öteki panelde "İçe aktar" ile seçin.` });
    } catch (e) { setSaid({ ok: false, text: (e as Error).message }); }
    setBusy("");
  };

  const into = async (f: File | undefined) => {
    if (!f) return;
    setBusy("in"); setSaid(null);
    try {
      const parts = unzipStore(await f.arrayBuffer());
      const head = parts.find((x) => x.name === "efektler.json");
      if (!head) throw new Error("Bu ZIP panelin dışa aktardığı dosya değil (efektler.json yok).");
      const doc = JSON.parse(new TextDecoder().decode(head.data)) as { kind?: string; names: Record<string, string>; sfx: Record<string, SfxEntry> };
      if (doc.kind !== "glotkids-efektler") throw new Error("Bu dosya bir efekt aktarımı değil.");
      /* a file already here (brought in before) is found by its name and not uploaded again */
      const here = new Map(db.assets.filter((a) => a.kind === "audio").map((a) => [a.name, a.id]));
      const todo = Object.entries(doc.names);
      const now: Record<string, string> = {};
      let up = 0, skipped = 0;
      setAt([0, todo.length]);
      for (const [i, [old, name]] of todo.entries()) {
        const had = here.get(name);
        if (had) { now[old] = had; skipped++; }
        else {
          const part = parts.find((x) => x.name === `files/${name}`);
          if (part) {
            const type = name.endsWith(".wav") ? "audio/wav" : name.endsWith(".m4a") ? "audio/mp4" : name.endsWith(".ogg") ? "audio/ogg" : "audio/mpeg";
            const a = await uploadAsset(new Blob([part.data.slice().buffer], { type }), name);
            addAssetMeta(a); now[old] = a.id; up++;
          }
        }
        setAt([i + 1, todo.length]);
      }
      const known = new Set(SFX_LIST.map((x) => x.id));
      const entries: Record<string, SfxEntry> = {};
      for (const [id, e] of Object.entries(doc.sfx)) {
        if (!known.has(id)) continue;
        entries[id] = { prompt: e.prompt, duration: e.duration, influence: e.influence,
          takes: e.takes.filter((t) => now[t.asset]).map((t) => ({ ...t, asset: now[t.asset]! })),
          chosen: e.chosen.map((c) => (c && now[c] ? now[c]! : null)) };
      }
      importSfx(entries);
      setSaid({ ok: true, text: `${Object.keys(entries).length} ses içe alındı: ${up} dosya yüklendi${skipped ? `, ${skipped} dosya zaten buradaydı` : ""}. Hiçbiri uygulamaya gönderilmedi; göndermek istediğiniz sesin altında "Uygulamaya gönder"e basın.` });
    } catch (e) { setSaid({ ok: false, text: (e as Error).message }); }
    setBusy("");
    if (file.current) file.current.value = "";
  };

  return (
    <Panel title="Başka bir panele taşı" icon={<Upload />}
      description="Bu paneldeki bütün denemeler, seçili çeşitler ve tarifler tek dosyada dışa aktarılır; öteki panelde içe alınır. İçe almak yalnız ekler: burada olan hiçbir şey silinmez ya da değişmez.">
      <div className="flex flex-wrap items-center gap-3">
        <input ref={file} type="file" accept=".zip,application/zip" hidden data-testid="sfx-import-file" onChange={(ev) => void into(ev.target.files?.[0])} />
        <Button variant="outline" disabled={!!busy || takes === 0} onClick={() => void out()} data-testid="sfx-export">
          {busy === "out" ? <Spinner /> : <Download />}Dışa aktar ({takes} deneme)
        </Button>
        <Button variant="outline" disabled={!!busy} onClick={() => file.current?.click()} data-testid="sfx-import">
          {busy === "in" ? <Spinner /> : <Upload />}İçe aktar
        </Button>
        {busy && at[1] > 0 && <span className="text-sm text-muted-foreground">{at[0]} / {at[1]} dosya</span>}
      </div>
      {said && <p className={cn("mt-3 text-sm", said.ok ? "text-success" : "text-destructive")} data-testid="sfx-move-said">{said.text}</p>}
    </Panel>
  );
}
