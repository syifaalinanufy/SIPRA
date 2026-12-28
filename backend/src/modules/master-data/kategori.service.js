import { supabaseAdmin } from '../../config/supabase.js';
import { AppError } from '../../utils/response.js';

// Mengembalikan kategori dalam bentuk pohon (parent -> children), diurutkan nama.
export async function listKategoriTree() {
  const { data, error } = await supabaseAdmin.from('kategori').select('*').order('nama');
  if (error) throw new AppError('Gagal mengambil data kategori.', 500);

  const byId = new Map(data.map((k) => [k.id, { ...k, children: [] }]));
  const roots = [];
  for (const k of byId.values()) {
    if (k.parent_id && byId.has(k.parent_id)) {
      byId.get(k.parent_id).children.push(k);
    } else {
      roots.push(k);
    }
  }
  return roots;
}

export async function getKategoriById(id) {
  const { data, error } = await supabaseAdmin.from('kategori').select('*').eq('id', id).maybeSingle();
  if (error) throw new AppError('Gagal mengambil data kategori.', 500);
  if (!data) throw new AppError('Kategori tidak ditemukan.', 404);
  return data;
}

export async function createKategori(payload) {
  if (payload.parent_id) {
    await getKategoriById(payload.parent_id); // pastikan parent ada, lempar 404 jika tidak
  }

  const { data, error } = await supabaseAdmin.from('kategori').insert(payload).select().single();
  if (error) {
    if (error.code === '23505') throw new AppError('Nama kategori sudah ada di bawah parent yang sama.', 409);
    throw new AppError('Gagal membuat kategori.', 500);
  }
  return data;
}

export async function updateKategori(id, payload) {
  await getKategoriById(id);

  if (payload.parent_id) {
    if (Number(payload.parent_id) === Number(id)) {
      throw new AppError('Kategori tidak bisa jadi parent dirinya sendiri.', 400);
    }
    await getKategoriById(payload.parent_id);
  }

  const { data, error } = await supabaseAdmin
    .from('kategori')
    .update(payload)
    .eq('id', id)
    .select()
    .single();
  if (error) throw new AppError('Gagal memperbarui kategori.', 500);
  return data;
}

export async function deleteKategori(id) {
  await getKategoriById(id);

  const { data: anak } = await supabaseAdmin.from('kategori').select('id').eq('parent_id', id).limit(1);
  if (anak && anak.length > 0) {
    throw new AppError('Kategori tidak bisa dihapus karena masih punya subkategori.', 409);
  }

  const { data: aset } = await supabaseAdmin.from('aset').select('id').eq('kategori_id', id).limit(1);
  if (aset && aset.length > 0) {
    throw new AppError('Kategori tidak bisa dihapus karena masih dipakai aset.', 409);
  }

  const { error } = await supabaseAdmin.from('kategori').delete().eq('id', id);
  if (error) throw new AppError('Gagal menghapus kategori.', 500);
}

// ================= SYARAT DOKUMEN (per kategori atau per aset) =================

export async function listSyaratDokumen({ kategoriId, asetId }) {
  let query = supabaseAdmin.from('syarat_dokumen').select('*');
  if (kategoriId) query = query.eq('kategori_id', kategoriId);
  if (asetId) query = query.eq('aset_id', asetId);

  const { data, error } = await query.order('nama_dokumen');
  if (error) throw new AppError('Gagal mengambil syarat dokumen.', 500);
  return data;
}

export async function createSyaratDokumen(payload) {
  if (!payload.kategori_id && !payload.aset_id) {
    throw new AppError('Syarat dokumen harus terhubung ke kategori atau ke aset tertentu.', 400);
  }

  const { data, error } = await supabaseAdmin.from('syarat_dokumen').insert(payload).select().single();
  if (error) throw new AppError('Gagal membuat syarat dokumen.', 500);
  return data;
}

export async function deleteSyaratDokumen(id) {
  const { error } = await supabaseAdmin.from('syarat_dokumen').delete().eq('id', id);
  if (error) throw new AppError('Gagal menghapus syarat dokumen.', 500);
}
