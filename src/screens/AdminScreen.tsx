// Yonetici paneli (sadece proje sahibinin Pi hesabi). Turkce arayuz - proje sahibi icin.
// Ozet, sikayetler (acil en ustte), oyuncular, destek, ayarlar (fiyatlar, oranlar, salonlar, odul tablosu, ozellik anahtarlari),
// duyurular (yapay zeka cevirisi + onay), yapay zeka asistani (soru-cevap, fiyat onerileri Onayla/Reddet/Duzenle), gunluk rapor,
// etkinlikler, sponsorlu masa, islem gecmisi.
import { useEffect, useState } from 'react';
import { callGame } from '../net/supabase';
import { ScreenHeader } from '../ui/ScreenHeader';
import { Modal } from '../ui/Modal';

import { Emo } from '../ui/Emoji';
type Tab = 'summary' | 'reports' | 'users' | 'tickets' | 'config' | 'announce' | 'ai' | 'events' | 'log';
const TABS: [Tab, string][] = [
  ['summary', 'Özet'],
  ['reports', 'Şikâyetler'],
  ['users', 'Oyuncular'],
  ['tickets', 'Destek'],
  ['config', 'Ayarlar'],
  ['announce', 'Duyuru'],
  ['ai', 'Yapay zekâ'],
  ['events', 'Etkinlik'],
  ['log', 'Geçmiş'],
];
const CAT_TR: Record<string, string> = {
  sexual_harassment: 'Cinsel taciz/saldırı',
  sexual_abuse: 'Cinsel istismar',
  minor_inappropriate: 'Reşit olmayana uygunsuz davranış',
  underage: '18 yaşından küçük görünüyor',
  threat: 'Tehdit',
  blackmail: 'Şantaj',
  fraud: 'Dolandırıcılık',
  hate: 'Nefret söylemi',
  insult: 'Küfür/hakaret',
  cheating: 'Hile',
  photo: 'Uygunsuz fotoğraf',
  other: 'Diğer',
};

async function api<T = any>(op: string, body: any = {}): Promise<T> {
  return callGame<T>(op, body);
}
const fmt = (n: any) => (typeof n === 'number' ? n.toLocaleString('tr-TR') : n ?? '-');

export default function AdminScreen({ onExit }: { onExit: () => void }) {
  const [tab, setTab] = useState<Tab>('summary');
  return (
    <main className="home admin">
      <ScreenHeader title="Yönetici paneli" onBack={onExit} />
      <div className="seg seg--scroll">
        {TABS.map(([k, n]) => (
          <button key={k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {n}
          </button>
        ))}
      </div>
      {tab === 'summary' && <Summary />}
      {tab === 'reports' && <Reports />}
      {tab === 'users' && <Users />}
      {tab === 'tickets' && <Tickets />}
      {tab === 'config' && <Config />}
      {tab === 'announce' && <Announce />}
      {tab === 'ai' && <Ai />}
      {tab === 'events' && <Events />}
      {tab === 'log' && <Log />}
    </main>
  );
}

function Kv({ k, v }: { k: string; v: any }) {
  return (
    <div className="kv">
      <span>{k}</span>
      <strong>{typeof v === 'object' && v !== null ? JSON.stringify(v) : fmt(v)}</strong>
    </div>
  );
}

function Summary() {
  const [days, setDays] = useState(7);
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setD(null);
    api('adminStats', { days })
      .then(setD)
      .catch((e) => setErr(String(e?.message)));
  }, [days]);
  if (err) return <p className="net-error-inline">{err === 'admin only' ? 'Bu panele sadece yönetici girebilir.' : err}</p>;
  if (!d) return <p className="field__hint">Yükleniyor…</p>;
  const s = d.stats;
  return (
    <>
      <div className="seg">
        {[1, 7, 30].map((n) => (
          <button key={n} className={days === n ? 'is-on' : ''} onClick={() => setDays(n)}>
            {n === 1 ? 'Günlük' : n === 7 ? 'Haftalık' : 'Aylık'}
          </button>
        ))}
      </div>
      {!d.ai && <p className="home__note">Yapay zekâ kapalı: Supabase’e ANTHROPIC_API_KEY eklenince açılır (README).</p>}
      <section className="lobby__card">
        <span className="field__label">Oyuncular</span>
        <Kv k="Toplam kayıtlı" v={s.players.total} />
        <Kv k="Günlük / haftalık / aylık aktif" v={`${fmt(s.players.dau)} / ${fmt(s.players.wau)} / ${fmt(s.players.mau)}`} />
        <Kv k="Bugün yeni" v={s.players.newToday} />
        <Kv k="Pi ile bağlı" v={s.players.piLinked} />
        <Kv k="Aktif VIP" v={s.players.vipActive} />
        <Kv k="Pasif 3–7 / 7–30 / 30+ gün" v={`${fmt(s.players.inactive3to7)} / ${fmt(s.players.inactive7to30)} / ${fmt(s.players.inactive30plus)}`} />
        <Kv k="Kalma oranı 1. gün / 7. gün (%)" v={`${fmt(s.retention.d1)} / ${fmt(s.retention.d7)}`} />
      </section>
      <section className="lobby__card">
        <span className="field__label">Gelir ve reklam</span>
        <Kv k="Satılan paket / alıcı" v={`${fmt(s.purchases.count)} / ${fmt(s.purchases.buyers)}`} />
        <Kv k="Toplam Pi geliri" v={`${fmt(Number(s.purchases.pi))} Pi`} />
        <Kv k="Paket bazında" v={s.purchases.byPack} />
        <Kv k="İzlenen reklam / izleyen oyuncu" v={`${fmt(s.ads.views)} / ${fmt(s.ads.viewers)}`} />
        <Kv k="Günlük sınıra ulaşan" v={s.ads.hitDailyLimit} />
        <Kv k="İzleme dağılımı" v={s.ads.distribution} />
      </section>
      <section className="lobby__card">
        <span className="field__label">Çip ekonomisi</span>
        <Kv k="Sisteme giren çip" v={s.economy.chipsIn} />
        <Kv k="Sistemden çıkan çip" v={s.economy.chipsOut} />
        <Kv k="Masa ücretiyle silinen" v={s.economy.rakeBurned} />
        <Kv k="Toplam çip / elmas" v={`${fmt(s.economy.totalChips)} / ${fmt(s.economy.totalGems)}`} />
        <Kv k="Harcanan elmas" v={s.economy.gemsSpent} />
      </section>
      <section className="lobby__card">
        <span className="field__label">Oyunlar ve topluluk</span>
        <Kv k="Oyun bazında (oynanan/yarıda)" v={s.games} />
        <Kv k="Salonlar" v={s.salons} />
        <Kv k="Yoğun saatler (UTC)" v={s.busyHoursUtc} />
        <Kv k="Ülke dağılımı" v={s.players.byCountry} />
        <Kv k="Dil dağılımı" v={s.players.byLang} />
        <Kv k="Hediyeler" v={s.gifts} />
        <Kv k="Takvim günü dağılımı" v={s.players.dailyCalendarDay} />
        <Kv k="Duyuru okunma (%)" v={s.social.announcementReadRate} />
        <Kv k="Davetle tamamlanan" v={s.social.invitesCompleted} />
      </section>
      <section className="lobby__card">
        <span className="field__label">Güvenlik</span>
        <Kv k="Açık şikâyet (acil)" v={`${fmt(s.safety.reportsOpen)} (${fmt(s.safety.reportsUrgentOpen)})`} />
        <Kv k="Dönemdeki şikâyetler" v={s.safety.reportsPeriod} />
        <Kv k="Engelleme" v={s.safety.blocksPeriod} />
        <Kv k="Askıdaki hesap" v={s.safety.suspended} />
      </section>
    </>
  );
}

function Reports() {
  const [status, setStatus] = useState('open');
  const [list, setList] = useState<any[] | null>(null);
  const [open, setOpen] = useState<any | null>(null);
  const [days, setDays] = useState(3);
  const [note, setNote] = useState('');
  const load = () => api('adminReports', { status }).then((r) => setList(r.list));
  useEffect(() => {
    setList(null);
    load();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  const resolve = async (action: string, extra: any = {}) => {
    try {
      await api('adminReportResolve', { id: open.id, action, days, note, ...extra });
      setOpen(null);
      load();
    } catch (e: any) {
      alert(String(e?.message).includes('noEvidence') ? 'Yaş kararı için somut delil gerekli. Delil yoksa şikâyeti kapatın veya Pi Network’e iletin.' : e?.message);
    }
  };
  const exportIt = async () => {
    const r = await api('adminReportExport', { id: open.id });
    const blob = new Blob([JSON.stringify(r.package, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ludora-delil-${open.id}.json`;
    a.click();
  };
  return (
    <>
      <div className="seg">
        {[
          ['open', 'Açık'],
          ['actioned', 'İşlem yapıldı'],
          ['forwarded', 'Pi’ye iletildi'],
          ['closed', 'Kapatıldı'],
        ].map(([k, n]) => (
          <button key={k} className={status === k ? 'is-on' : ''} onClick={() => setStatus(k)}>
            {n}
          </button>
        ))}
      </div>
      <p className="field__hint">Tek bir şikâyet otomatik işlem başlatmaz; karar somut delille verilir. Acil şikâyetler en üstte.</p>
      {!list ? (
        <p className="field__hint">Yükleniyor…</p>
      ) : list.length === 0 ? (
        <p className="lobby__empty">Şikâyet yok.</p>
      ) : (
        <ul className="roomlist">
          {list.map((r) => (
            <li key={r.id} className={`roomlist__item report--${r.priority}`}>
              <button className="frow__who" onClick={() => setOpen(r)}>
                <span className="frow__meta">
                  <strong>
                    {r.priority === 'urgent' ? <><Emo e="🚨" /> ACİL · </> : r.priority === 'high' ? <><Emo e="⚠️" /> </> : ''}
                    {CAT_TR[r.category] ?? r.category}
                  </strong>
                  <small>
                    {r.targetInfo?.name ?? '?'} ← {r.reporterInfo?.name ?? '?'} · {new Date(r.created_at).toLocaleString('tr-TR')} · toplam {r.targetReports} şikâyet
                    {r.ageEvidence?.length ? ` · ${r.ageEvidence.length} yaş delili` : ''}
                  </small>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <Modal title={`Şikâyet #${open.id}`} onClose={() => setOpen(null)}>
          <p>
            <strong>{CAT_TR[open.category]}</strong> · Şikâyet edilen: {open.targetInfo?.name} ({open.targetInfo?.pi ?? 'Pi yok'}) · Fair play {open.targetInfo?.fairPlay}
          </p>
          {open.note && <p className="field__hint">Not: {open.note}</p>}
          <span className="field__label">Delil (otomatik eklenen mesajlar)</span>
          <div className="evidence">
            {(open.evidence ?? []).length === 0 && <p className="field__hint">Mesaj yok.</p>}
            {(open.evidence ?? []).map((e: any) => (
              <p key={`${e.type}${e.id}`} className={e.ageFlag ? 'evidence__age' : ''}>
                <small>
                  {new Date(e.created_at).toLocaleString('tr-TR')} · {e.type === 'dm' ? 'özel mesaj' : e.channel}
                </small>{' '}
                {e.body}
              </p>
            ))}
          </div>
          {open.status === 'open' && (
            <>
              <label className="field">
                <span className="field__label">Süre (gün) ve not</span>
                <div className="nickrow">
                  <input className="textin" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} />
                  <input className="textin" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Karar notu" />
                </div>
              </label>
              <div className="adminbtns">
                <button className="btn btn--ghost" onClick={() => resolve('close')}>
                  Kapat (delil yok)
                </button>
                <button className="btn" onClick={() => resolve('mute')}>
                  Sohbeti sustur
                </button>
                <button className="btn btn--danger" onClick={() => resolve('suspend')}>
                  Askıya al
                </button>
                {open.category === 'photo' && (
                  <button className="btn" onClick={() => resolve('photoReject')}>
                    Fotoğrafı kaldır
                  </button>
                )}
                {open.category === 'underage' && (
                  <>
                    <button className="btn btn--danger" onClick={() => resolve('ageBlock')}>
                      Yaş nedeniyle kapat (delilli)
                    </button>
                    <button className="btn" onClick={() => resolve('forward')}>
                      Pi Network’e ilet
                    </button>
                  </>
                )}
              </div>
            </>
          )}
          <button className="linkbtn" onClick={exportIt}>
            Delil paketini indir (yetkili makamlar için)
          </button>
        </Modal>
      )}
    </>
  );
}

function Users() {
  const [q, setQ] = useState('');
  const [list, setList] = useState<any[]>([]);
  const [days, setDays] = useState(3);
  const search = () => api('adminUser', { q }).then((r) => setList(r.list));
  const act = async (userId: string, action: string) => {
    await api('adminUserAction', { userId, action, days });
    search();
  };
  return (
    <>
      <div className="nickrow">
        <input className="textin" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Takma ad, Pi adı veya kimlik" />
        <button className="btn" onClick={search}>
          Ara
        </button>
      </div>
      <label className="field">
        <span className="field__label">Süre (gün)</span>
        <input className="textin" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Number(e.target.value))} />
      </label>
      <ul className="roomlist">
        {list.map((u) => (
          <li key={u.id} className="roomlist__item">
            <div className="frow__meta">
              <strong>
                {u.name} {u.role === 'admin' && <Emo e="🛠️" />}
              </strong>
              <small>
                Pi: {u.pi ?? '-'} · Çip {fmt(Number(u.chips))} · Elmas {u.gems} · FP {u.fairPlay} · {u.country ?? '??'}
                {u.muted && new Date(u.muted) > new Date() ? ' · susturulmuş' : ''}
                {u.suspended && new Date(u.suspended) > new Date() ? ' · askıda' : ''}
                {u.ageBlocked ? ' · yaş engeli' : ''}
                {u.deleteRequested ? ' · silme talebi' : ''}
              </small>
              <small>{u.id}</small>
            </div>
            <div className="adminbtns">
              <button className="btn btn--sm" onClick={() => act(u.id, 'mute')}>
                Sustur
              </button>
              <button className="btn btn--sm btn--ghost" onClick={() => act(u.id, 'unmute')}>
                Susturmayı kaldır
              </button>
              <button className="btn btn--sm btn--danger" onClick={() => act(u.id, 'suspend')}>
                Askıya al
              </button>
              <button className="btn btn--sm btn--ghost" onClick={() => act(u.id, 'unsuspend')}>
                Askıyı kaldır
              </button>
              {u.ageBlocked && (
                <button className="btn btn--sm btn--ghost" onClick={() => act(u.id, 'ageUnblock')}>
                  Yaş engelini kaldır (itiraz)
                </button>
              )}
              {u.photo && (
                <button className="btn btn--sm btn--ghost" onClick={() => act(u.id, 'photoReject')}>
                  Fotoğrafı gizle
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Tickets() {
  const [status, setStatus] = useState('open');
  const [list, setList] = useState<any[] | null>(null);
  const [reply, setReply] = useState<Record<number, string>>({});
  const load = () => api('adminTickets', { status }).then((r) => setList(r.list));
  useEffect(() => {
    load();
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="seg">
        {[
          ['open', 'Açık'],
          ['answered', 'Cevaplanan'],
          ['closed', 'Kapanan'],
        ].map(([k, n]) => (
          <button key={k} className={status === k ? 'is-on' : ''} onClick={() => setStatus(k)}>
            {n}
          </button>
        ))}
      </div>
      {list?.length === 0 && <p className="lobby__empty">Talep yok.</p>}
      <ul className="roomlist">
        {list?.map((tk) => (
          <li key={tk.id} className="roomlist__item roomlist__item--col">
            <strong>
              #{tk.id} · {tk.topic} · {tk.user?.name ?? '?'} · {new Date(tk.created_at).toLocaleString('tr-TR')}
            </strong>
            <p>{tk.body}</p>
            {tk.screenshot && <img src={tk.screenshot} alt="" className="support__shot" />}
            {tk.reply && <p className="okmsg">Cevap: {tk.reply}</p>}
            <textarea className="textin textin--area" rows={2} value={reply[tk.id] ?? ''} onChange={(e) => setReply({ ...reply, [tk.id]: e.target.value })} placeholder="Cevap (oyuncunun mesaj kutusuna gider)" />
            <div className="adminbtns">
              <button className="btn btn--sm" disabled={!reply[tk.id]} onClick={() => api('adminTicketReply', { id: tk.id, reply: reply[tk.id] }).then(load)}>
                Cevapla
              </button>
              <button className="btn btn--sm btn--ghost" onClick={() => api('adminTicketReply', { id: tk.id, reply: reply[tk.id] ?? '', close: true }).then(load)}>
                Kapat
              </button>
              {tk.topic === 'birthday' && (
                <button className="btn btn--sm btn--ghost" onClick={() => api('adminTicketReply', { id: tk.id, reply: reply[tk.id] || 'Doğum günü bilginiz sıfırlandı; profilinizden yeniden girebilirsiniz.', resetBirthday: true }).then(load)}>
                  Doğum gününü sıfırla
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const SECTIONS: [string, string, string][] = [
  ['economy', 'Ekonomi', 'Model (a/b/c), başlangıç çipi, masa ücreti (0–0.3), XP, reklam ödülü ve günlük sınır, telafi hakkı, salon sınırları'],
  ['shop', 'Mağaza', 'Elmas paketleri (Pi fiyatı ve elmas), VIP fiyatları, hediye ve kozmetik fiyat değişiklikleri (id: fiyat)'],
  ['titles', 'Unvanlar', 'Eşik galibiyetler, çip ödülleri, eşyalar'],
  ['season', 'Sezon', 'Sıralama ödülleri ve salon ağırlıkları'],
  ['invite', 'Davet', 'Davet eden/edilen ödülleri, gereken oyun sayısı, aylık sınır'],
  ['birthday', 'Doğum günü', 'Sistem hediyesi miktarları'],
  ['flags', 'Özellik anahtarları', 'piLogin, piPayments, ads, translate, push, guestLogin, testMode (🐞 test düğmesi), fortune, dailyCup, seasonPass, league (true/false)'],
];

const FEATURES: [string, string][] = [
  ['fortune', 'Kahve Falı'],
  ['dailyCup', 'Günün Turnuvası'],
  ['seasonPass', 'Sezon kartı'],
  ['league', 'Lig kartı (Bronz lig vb.)'],
  ['piLogin', 'Pi ile giriş düğmesi'],
  ['gamePoker', 'Poker oyunu'],
  ['gameRulet', 'Çarpan Rulet oyunu'],
];

function Config() {
  const [d, setD] = useState<any>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const load = () => api('adminConfig').then(setD);
  useEffect(() => {
    load();
  }, []);
  if (!d) return <p className="field__hint">Yükleniyor…</p>;
  const save = async () => {
    try {
      const value = JSON.parse(text);
      await api('adminConfigSet', { key: edit, value, note });
      setEdit(null);
      setErr(null);
      load();
    } catch (e: any) {
      setErr(e instanceof SyntaxError ? 'JSON biçimi hatalı.' : String(e?.message));
    }
  };
  return (
    <>
      <p className="field__hint">Değişiklikler koda dokunmadan hemen uygulanır ve geçmişe kaydedilir; istenirse geri alınır. Varsayılan model (b): iki ayrı para birimi.</p>
      <section className="lobby__card">
        <span className="field__label">Özellikler (aç / kapat)</span>
        <small className="field__hint">Kapalı bölümler oyunculara görünmez. Açıp kapatmak hemen uygulanır.</small>
        {FEATURES.map(([k, n]) => {
          const on = !!d.config.flags?.[k];
          return (
            <label key={k} className="checkrow">
              <input
                type="checkbox"
                checked={on}
                onChange={() => api('adminConfigSet', { key: 'flags', value: { ...d.config.flags, [k]: !on }, note: `${n}: ${on ? 'kapatıldı' : 'açıldı'}` }).then(load)}
              />
              <span>{n}</span>
              <small className="field__hint">{on ? 'Açık' : 'Kapalı'}</small>
            </label>
          );
        })}
      </section>
      {SECTIONS.map(([k, n, h]) => (
        <section key={k} className="lobby__card">
          <span className="field__label">{n}</span>
          <small className="field__hint">{h}</small>
          <pre className="cfgpre">{JSON.stringify(d.config[k], null, 1)}</pre>
          <button
            className="btn btn--sm"
            onClick={() => {
              setEdit(k);
              setText(JSON.stringify(d.config[k], null, 2));
              setNote('');
            }}
          >
            Düzenle
          </button>
        </section>
      ))}
      <section className="lobby__card">
        <span className="field__label">Değişiklik geçmişi</span>
        <ul className="linklist">
          {d.history.map((h: any) => (
            <li key={h.id}>
              <small>
                #{h.id} · {new Date(h.created_at).toLocaleString('tr-TR')} · {h.key} · {h.note}
              </small>{' '}
              <button className="linkbtn" onClick={() => api('adminConfigRevert', { id: h.id }).then(load)}>
                Geri al
              </button>
            </li>
          ))}
        </ul>
      </section>
      {edit && (
        <Modal title={`Düzenle: ${edit}`} onClose={() => setEdit(null)}>
          <textarea className="textin textin--area cfgedit" rows={16} value={text} onChange={(e) => setText(e.target.value)} />
          <input className="textin" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Neden değiştirdiniz? (geçmişe yazılır)" />
          {err && <p className="net-error-inline">{err}</p>}
          <div className="modal__actions">
            <button className="btn btn--ghost" onClick={() => setEdit(null)}>
              Vazgeç
            </button>
            <button className="btn btn--gold" onClick={save}>
              Kaydet
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

function Announce() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [countries, setCountries] = useState('');
  const [preview, setPreview] = useState<Record<string, { title: string; body: string }> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const cs = countries
    .split(',')
    .map((x) => x.trim().toUpperCase())
    .filter((x) => /^[A-Z]{2}$/.test(x));
  return (
    <section className="lobby__card">
      <p className="field__hint">Sadece resmi duyurular (fiyat değişikliği, yeni oyun, bakım, etkinlik). Kişisel pazarlama mesajı gönderilmez. Önce önizleme: yapay zekâ metni oyuncuların dillerine çevirir; onaylamadan gönderilmez.</p>
      <input className="textin" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Başlık (Türkçe)" />
      <textarea className="textin textin--area" rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Duyuru metni (Türkçe)" />
      <input className="textin" value={countries} onChange={(e) => setCountries(e.target.value)} placeholder="İsteğe bağlı ülke kodları: TR, AZ" />
      <button
        className="btn"
        disabled={busy || !title || !body}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const r = await api('adminAnnounce', { title, body });
            setPreview(r.preview);
          } catch (e: any) {
            setMsg(String(e?.message));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Çevriliyor…' : 'Önizleme ve çeviri'}
      </button>
      {msg && <p className="okmsg">{msg}</p>}
      {preview && (
        <>
          <div className="annprev">
            {Object.entries(preview).map(([l, v]) => (
              <details key={l}>
                <summary>
                  {l.toUpperCase()} · {v.title}
                </summary>
                <p>{v.body}</p>
              </details>
            ))}
          </div>
          <button
            className="btn btn--gold"
            disabled={busy}
            onClick={async () => {
              if (!confirm(cs.length ? `${cs.join(', ')} ülkelerindeki oyunculara gönderilsin mi?` : 'Tüm kullanıcılara gönderilsin mi?')) return;
              setBusy(true);
              try {
                const r = await api('adminAnnounce', { title, body, confirm: true, translations: preview, countries: cs.length ? cs : undefined });
                setMsg(`Gönderildi: ${r.sent} oyuncu.`);
                setPreview(null);
              } finally {
                setBusy(false);
              }
            }}
          >
            {cs.length ? 'Seçili ülkelere gönder' : 'Tüm kullanıcılara gönder'}
          </button>
        </>
      )}
    </section>
  );
}

function Proposals({ list, onDone }: { list: any[]; onDone: () => void }) {
  const [edit, setEdit] = useState<Record<number, number>>({});
  const [state, setState] = useState<Record<number, string>>({});
  if (!list?.length) return null;
  return (
    <div className="proposals">
      <span className="field__label">Fiyat/oran önerileri (sizin onayınız olmadan uygulanmaz)</span>
      {list.map((p, i) => (
        <div key={i} className="proposal">
          <strong>
            {p.path}: {fmt(p.from)} → {fmt(edit[i] ?? p.to)}
          </strong>
          <small>Gerekçe: {p.reason}</small>
          <small>Beklenen etki: {p.effect}</small>
          {state[i] ? (
            <em>{state[i]}</em>
          ) : (
            <div className="adminbtns">
              <button
                className="btn btn--sm btn--gold"
                onClick={() =>
                  api('adminApplyProposal', { path: p.path, to: edit[i] ?? p.to, reason: p.reason })
                    .then(() => (setState({ ...state, [i]: 'Uygulandı ✓' }), onDone()))
                    .catch((e) => setState({ ...state, [i]: `Hata: ${e?.message}` }))
                }
              >
                Onayla
              </button>
              <button className="btn btn--sm btn--ghost" onClick={() => setState({ ...state, [i]: 'Reddedildi' })}>
                Reddet
              </button>
              <input className="textin textin--sm" type="number" step="any" placeholder="Düzenle" onChange={(e) => setEdit({ ...edit, [i]: Number(e.target.value) })} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Ai() {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState<any[]>([]);
  const [report, setReport] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    api('adminAiHistory')
      .then((r) => setHist(r.list))
      .catch(() => {});
  }, []);
  const ask = async (question: string) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api('adminAsk', { question });
      setHist((h) => [{ question, answer: r.answer, proposals: r.proposals, created_at: new Date().toISOString() }, ...h]);
      setQ('');
    } catch (e: any) {
      setErr(String(e?.message).includes('disabled') ? 'Yapay zekâ kapalı (ANTHROPIC_API_KEY eklenmemiş).' : String(e?.message));
    } finally {
      setBusy(false);
    }
  };
  const loadReport = async (force = false) => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api('adminDailyReport', { force });
      setReport(r.report);
    } catch (e: any) {
      setErr(String(e?.message).includes('disabled') ? 'Yapay zekâ kapalı (ANTHROPIC_API_KEY eklenmemiş).' : String(e?.message));
    } finally {
      setBusy(false);
    }
  };
  const SAMPLES = ['Bu hafta kaç kişi elmas aldı?', 'Elmas paket fiyatlarını şu anki verilere göre ne yapmalıyız?', 'En çok hangi hediye satıyor?', 'Çip ekonomisinde enflasyon var mı?', 'Pasif oyuncuları geri getirmek için ne yapmalıyız?'];
  return (
    <>
      <section className="lobby__card">
        <span className="field__label">Günlük rapor</span>
        <div className="adminbtns">
          <button className="btn" disabled={busy} onClick={() => loadReport(false)}>
            Bugünün raporu
          </button>
          <button className="btn btn--ghost" disabled={busy} onClick={() => loadReport(true)}>
            Yeniden oluştur
          </button>
        </div>
        {report && (
          <div className="aireport">
            <h3>{report.title}</h3>
            {report.alerts?.length > 0 && (
              <ul className="alerts">
                {report.alerts.map((a: string, i: number) => (
                  <li key={i}><Emo e="⚠️" /> {a}</li>
                ))}
              </ul>
            )}
            <pre className="aireport__md">{report.markdown}</pre>
            <Proposals list={report.proposals} onDone={() => {}} />
          </div>
        )}
      </section>
      <section className="lobby__card">
        <span className="field__label">Asistana sor</span>
        <div className="chips">
          {SAMPLES.map((s) => (
            <button key={s} className="pill" onClick={() => ask(s)} disabled={busy}>
              {s}
            </button>
          ))}
        </div>
        <textarea className="textin textin--area" rows={3} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Türkçe sorunuzu yazın" />
        <button className="btn btn--gold" disabled={busy || !q.trim()} onClick={() => ask(q)}>
          {busy ? 'Düşünüyor…' : 'Sor'}
        </button>
        {err && <p className="net-error-inline">{err}</p>}
      </section>
      {hist.map((h, i) => (
        <section key={i} className="lobby__card">
          <strong><Emo e="❓" /> {h.question}</strong>
          <p className="aianswer">{h.answer}</p>
          <Proposals list={h.proposals} onDone={() => {}} />
        </section>
      ))}
    </>
  );
}

function Events() {
  const [name, setName] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [theme, setTheme] = useState('newyear');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [region, setRegion] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [sp, setSp] = useState({ name: '', logo: '', game: 'okey', stake: 100 });
  return (
    <>
      <section className="lobby__card">
        <span className="field__label">Özel gün etkinliği (masa teması + duyuru şeridi)</span>
        <p className="field__hint">Evrensel dönemler: Yılbaşı, yaz sezonu, Pi Day (14 Mart). Bölgeye özel etkinlik için ülke kodu yazın.</p>
        <input className="textin" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ad (Türkçe)" />
        <input className="textin" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Name (English)" />
        <div className="seg seg--scroll">
          {['newyear', 'summer', 'piday', 'spring', 'autumn'].map((x) => (
            <button key={x} className={theme === x ? 'is-on' : ''} onClick={() => setTheme(x)}>
              {x}
            </button>
          ))}
        </div>
        <label className="field">
          <span className="field__label">Başlangıç / bitiş</span>
          <input className="textin" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
          <input className="textin" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
        <input className="textin" value={region} onChange={(e) => setRegion(e.target.value)} placeholder="İsteğe bağlı bölge: TR, AZ" />
        <button
          className="btn"
          disabled={!name || !start || !end}
          onClick={() =>
            api('adminEvent', { name: { tr: name, en: nameEn || name }, theme, startsAt: new Date(start).toISOString(), endsAt: new Date(end).toISOString(), region: region.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean) })
              .then(() => setMsg('Etkinlik planlandı.'))
              .catch((e) => setMsg(String(e?.message)))
          }
        >
          Planla
        </button>
      </section>
      <section className="lobby__card">
        <span className="field__label">İşletme sponsorluğu: markalı masa</span>
        <input className="textin" value={sp.name} onChange={(e) => setSp({ ...sp, name: e.target.value })} placeholder="İşletme adı" />
        <input className="textin" value={sp.logo} onChange={(e) => setSp({ ...sp, logo: e.target.value })} placeholder="Logo adresi (https://...) veya emoji" />
        <div className="seg seg--scroll">
          {['pisti', 'tavla', 'okey', 'okey101', 'batak', 'poker', 'bilardo', 'satranc', 'rulet'].map((g) => (
            <button key={g} className={sp.game === g ? 'is-on' : ''} onClick={() => setSp({ ...sp, game: g })}>
              {g}
            </button>
          ))}
        </div>
        <button className="btn" disabled={!sp.name} onClick={() => api('adminSponsorTable', sp).then(() => setMsg('Sponsorlu masa açıldı (Acemi salonu).'))}>
          Masa aç
        </button>
        <p className="field__hint">Sponsorlu turnuva: Turnuvalar ekranında “Turnuva aç” formunda sponsor adını yazın.</p>
      </section>
      {msg && <p className="okmsg">{msg}</p>}
    </>
  );
}

function Log() {
  const [list, setList] = useState<any[]>([]);
  useEffect(() => {
    api('adminLog').then((r) => setList(r.list));
  }, []);
  return (
    <ul className="linklist">
      {list.map((l) => (
        <li key={l.id}>
          <small>
            {new Date(l.created_at).toLocaleString('tr-TR')} · {l.action} · {l.target ?? ''} {l.data ? JSON.stringify(l.data) : ''}
          </small>
        </li>
      ))}
    </ul>
  );
}
