// Hesap silme: talebin uzerinden 30 gun gecen hesaplar kalici olarak silinir (Ayarlar > Hesap > Hesabimi sil).
// Profil, arkadaslik, mesaj, envanter ve istatistik hesapla birlikte silinir; odeme ve sikayet kayitlari
// kimliksiz olarak kalir (veritabani kurallari user_id alanini bosaltir).
// @ts-nocheck
import { admin } from './lib.ts';
import { leaveClub } from './community.ts';

const WAIT_DAYS = 30;

export async function purgeDeletedAccounts() {
  const before = new Date(Date.now() - WAIT_DAYS * 86400_000).toISOString();
  const { data } = await admin.from('profiles').select('id').neq('role', 'admin').lt('delete_requested_at', before).order('delete_requested_at').limit(10);
  for (const { id } of data ?? []) {
    try {
      const { data: files } = await admin.storage.from('avatars').list(id, { limit: 1000 });
      if (files?.length) await admin.storage.from('avatars').remove(files.map((f) => `${id}/${f.name}`));
      await leaveClub(id); // baskansa kulup siradaki uyeye gecer
      await admin.from('chat_messages').delete().eq('user_id', id);
      await admin.from('bug_reports').update({ user_id: null }).eq('user_id', id);
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
    } catch (e) {
      console.error('purge account', id, e);
    }
  }
}
