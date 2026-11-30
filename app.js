// ==========================================
// KONFIGURASI SUPABASE
// ==========================================
const SUPABASE_URL = 'https://ksaylcqmxwkunxcutpoh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_thrB0pJ647XiEJjhajIzQw_NYe1rOVa';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State Global
let currentUser = null;
let examState = {
    active: false,
    ujianId: null,
    hasilId: null,
    questions: [],
    currentIndex: 0,
    answers: {},
    violations: 0,
    timerInterval: null
};

// ==========================================
// INISIALISASI & AUTENTIKASI
// ==========================================
document.addEventListener('DOMContentLoaded', async () => {
    const { data } = await db.from('identitas_sekolah').select('*').eq('id', 1).single();
    if (data) document.getElementById('login-school-name').innerText = data.nama_sekolah;
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value.trim();

    const { data: user, error } = await db
        .from('users')
        .select('*')
        .eq('username', username)
        .eq('password', password)
        .single();

    if (error || !user) {
        return Swal.fire('Login Gagal', 'Username atau password salah!', 'error');
    }

    if (user.role === 'siswa' && user.is_logged_in) {
        return Swal.fire('Akses Ditolak', 'Akun Anda sedang aktif di perangkat lain. Hubungi pengawas untuk reset login.', 'warning');
    }

    // Tandai status login
    await db.from('users').update({ is_logged_in: true }).eq('id', user.id);
    currentUser = user;

    document.getElementById('login-view').classList.add('hidden');
    if (user.role === 'siswa') {
        initStudentPanel();
    } else {
        initAdminPanel();
    }
});

async function logout() {
    if (currentUser) {
        await db.from('users').update({ is_logged_in: false }).eq('id', currentUser.id);
    }
    location.reload();
}

// ==========================================
// PANEL ADMIN & GURU (NAVIGASI & RENDER)
// ==========================================
function initAdminPanel() {
    document.getElementById('admin-panel').classList.remove('hidden');
    document.getElementById('sidebar-user-name').innerText = currentUser.nama_lengkap;
    document.getElementById('sidebar-user-role').innerText = currentUser.role;

    if (currentUser.role === 'guru') {
        document.querySelectorAll('.admin-only').forEach(el => el.classList.add('hidden'));
    }
    navigate('dashboard');
}

async function navigate(page) {
    const content = document.getElementById('main-content');
    content.innerHTML = `<div class="text-center py-10 text-slate-500"><i class="fas fa-spinner fa-spin text-2xl"></i> Memuat data...</div>`;

    switch (page) {
        case 'dashboard': renderDashboard(content); break;
        case 'identitas': renderIdentitas(content); break;
        case 'data-admin': renderUsers(content, 'admin'); break;
        case 'data-guru': renderUsers(content, 'guru'); break;
        case 'data-kelas': renderKelas(content); break;
        case 'data-siswa': renderUsers(content, 'siswa'); break;
        case 'bank-soal': renderBankSoal(content); break;
        case 'editor-soal': renderEditorSoal(content); break;
        case 'impor-soal': renderImporSoal(content); break;
        case 'manajemen-ujian': renderManajemenUjian(content); break;
        case 'laporan-hasil': renderLaporanHasil(content); break;
        case 'monitoring': renderMonitoring(content); break;
        case 'cetak-dokumen': renderCetakDokumen(content); break;
    }
}

// 1A. DASHBOARD UTAMA
async function renderDashboard(container) {
    const [{ count: totalSiswa }, { count: totalGuru }, { count: totalBank }, { count: totalUjian }] = await Promise.all([
        db.from('users').select('*', { count: 'exact', head: true }).eq('role', 'siswa'),
        db.from('users').select('*', { count: 'exact', head: true }).eq('role', 'guru'),
        db.from('bank_soal').select('*', { count: 'exact', head: true }),
        db.from('ujian').select('*', { count: 'exact', head: true }).eq('status', 'aktif')
    ]);

    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-6">Dashboard Utama</h1>
        <div class="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div class="bg-white p-6 rounded-xl shadow-sm border-l-4 border-blue-600">
                <p class="text-sm text-slate-500">Total Siswa</p>
                <p class="text-3xl font-bold mt-1">${totalSiswa || 0}</p>
            </div>
            <div class="bg-white p-6 rounded-xl shadow-sm border-l-4 border-emerald-600">
                <p class="text-sm text-slate-500">Total Guru</p>
                <p class="text-3xl font-bold mt-1">${totalGuru || 0}</p>
            </div>
            <div class="bg-white p-6 rounded-xl shadow-sm border-l-4 border-amber-500">
                <p class="text-sm text-slate-500">Bank Soal</p>
                <p class="text-3xl font-bold mt-1">${totalBank || 0}</p>
            </div>
            <div class="bg-white p-6 rounded-xl shadow-sm border-l-4 border-purple-600">
                <p class="text-sm text-slate-500">Ujian Aktif</p>
                <p class="text-3xl font-bold mt-1">${totalUjian || 0}</p>
            </div>
        </div>
        <div class="bg-white p-6 rounded-xl shadow-sm">
            <h2 class="font-bold text-lg mb-2">Selamat Datang di Sistem Ujian TKA</h2>
            <p class="text-slate-600 text-sm">Gunakan menu di samping kiri untuk mengelola data master, mengimpor bank soal dari Word/Excel, mengatur jadwal ujian, serta memantau aktivitas peserta secara real-time.</p>
        </div>
    `;
}

// 1B. IDENTITAS SEKOLAH
async function renderIdentitas(container) {
    const { data } = await db.from('identitas_sekolah').select('*').eq('id', 1).single();
    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-6">Identitas Sekolah</h1>
        <form id="form-identitas" class="bg-white p-6 rounded-xl shadow-sm max-w-2xl space-y-4">
            <div><label class="block text-sm font-medium">Nama Sekolah</label><input type="text" id="id-nama" value="${data?.nama_sekolah || ''}" class="w-full border p-2 rounded mt-1"></div>
            <div><label class="block text-sm font-medium">NPSN</label><input type="text" id="id-npsn" value="${data?.npsn || ''}" class="w-full border p-2 rounded mt-1"></div>
            <div><label class="block text-sm font-medium">Alamat Sekolah</label><textarea id="id-alamat" class="w-full border p-2 rounded mt-1">${data?.alamat || ''}</textarea></div>
            <div><label class="block text-sm font-medium">Nama Kepala Sekolah</label><input type="text" id="id-kepsek" value="${data?.kepala_sekolah || ''}" class="w-full border p-2 rounded mt-1"></div>
            <div><label class="block text-sm font-medium">NIP Kepala Sekolah</label><input type="text" id="id-nip" value="${data?.nip_kepsek || ''}" class="w-full border p-2 rounded mt-1"></div>
            <button type="submit" class="bg-blue-700 text-white px-5 py-2 rounded font-medium hover:bg-blue-800">Simpan Perubahan</button>
        </form>
    `;
    document.getElementById('form-identitas').addEventListener('submit', async (e) => {
        e.preventDefault();
        await db.from('identitas_sekolah').update({
            nama_sekolah: document.getElementById('id-nama').value,
            npsn: document.getElementById('id-npsn').value,
            alamat: document.getElementById('id-alamat').value,
            kepala_sekolah: document.getElementById('id-kepsek').value,
            nip_kepsek: document.getElementById('id-nip').value
        }).eq('id', 1);
        Swal.fire('Tersimpan', 'Identitas sekolah diperbarui', 'success');
    });
}

// 2A, 2B, 2D. DATA MASTER PENGGUNA (ADMIN, GURU, SISWA)
async function renderUsers(container, role) {
    const { data: users } = await db.from('users').select('*').eq('role', role).order('nama_lengkap');
    const { data: kelasList } = await db.from('kelas').select('*');

    const kelasOptions = (kelasList || []).map(k => `<option value="${k.nama_kelas}">${k.nama_kelas}</option>`).join('');

    container.innerHTML = `
        <div class="flex justify-between items-center mb-6">
            <h1 class="text-2xl font-bold capitalize">Data ${role}</h1>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form id="form-add-user" class="bg-white p-5 rounded-xl shadow-sm space-y-3 h-fit">
                <h3 class="font-bold border-b pb-2 capitalize">Tambah ${role}</h3>
                <input type="text" id="u-nama" placeholder="Nama Lengkap" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="u-user" placeholder="Username / NISN" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="u-pass" placeholder="Password" required class="w-full border p-2 rounded text-sm">
                ${role === 'siswa' ? `<select id="u-kelas" required class="w-full border p-2 rounded text-sm"><option value="">-- Pilih Kelas --</option>${kelasOptions}</select>` : ''}
                <button type="submit" class="w-full bg-blue-700 text-white py-2 rounded text-sm font-semibold">Simpan Data</button>
            </form>
            <div class="lg:col-span-2 bg-white rounded-xl shadow-sm overflow-x-auto">
                <table class="w-full text-sm text-left">
                    <thead class="bg-slate-100 border-b">
                        <tr>
                            <th class="p-3">Nama Lengkap</th>
                            <th class="p-3">Username</th>
                            ${role === 'siswa' ? '<th class="p-3">Kelas</th>' : ''}
                            <th class="p-3">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${(users || []).map(u => `
                            <tr class="border-b">
                                <td class="p-3 font-medium">${u.nama_lengkap}</td>
                                <td class="p-3">${u.username}</td>
                                ${role === 'siswa' ? `<td class="p-3">${u.kelas || '-'}</td>` : ''}
                                <td class="p-3">
                                    <button onclick="deleteUser('${u.id}', '${role}')" class="text-red-600 hover:underline text-xs">Hapus</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    document.getElementById('form-add-user').addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
            nama_lengkap: document.getElementById('u-nama').value,
            username: document.getElementById('u-user').value,
            password: document.getElementById('u-pass').value,
            role: role,
            kelas: role === 'siswa' ? document.getElementById('u-kelas').value : null
        };
        const { error } = await db.from('users').insert(payload);
        if (error) return Swal.fire('Gagal', error.message, 'error');
        renderUsers(container, role);
    });
}

async function deleteUser(id, role) {
    await db.from('users').delete().eq('id', id);
    navigate(`data-${role}`);
}

// 2C. DATA KELAS
async function renderKelas(container) {
    const { data: kelas } = await db.from('kelas').select('*').order('nama_kelas');
    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-6">Data Kelas</h1>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <form id="form-kelas" class="bg-white p-5 rounded-xl shadow-sm space-y-3 h-fit">
                <h3 class="font-bold border-b pb-2">Tambah Kelas</h3>
                <input type="text" id="k-nama" placeholder="Nama Kelas (cth: XII RPL 1)" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="k-jurusan" placeholder="Kompetensi Keahlian" class="w-full border p-2 rounded text-sm">
                <button type="submit" class="w-full bg-blue-700 text-white py-2 rounded text-sm font-semibold">Simpan Kelas</button>
            </form>
            <div class="md:col-span-2 bg-white rounded-xl shadow-sm overflow-hidden">
                <table class="w-full text-sm text-left">
                    <thead class="bg-slate-100 border-b"><tr><th class="p-3">Nama Kelas</th><th class="p-3">Jurusan</th><th class="p-3">Aksi</th></tr></thead>
                    <tbody>
                        ${(kelas || []).map(k => `
                            <tr class="border-b">
                                <td class="p-3 font-medium">${k.nama_kelas}</td>
                                <td class="p-3">${k.kompetensi_keahlian || '-'}</td>
                                <td class="p-3"><button onclick="deleteKelas('${k.id}')" class="text-red-600 text-xs">Hapus</button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    document.getElementById('form-kelas').addEventListener('submit', async (e) => {
        e.preventDefault();
        await db.from('kelas').insert({
            nama_kelas: document.getElementById('k-nama').value,
            kompetensi_keahlian: document.getElementById('k-jurusan').value
        });
        renderKelas(container);
    });
}
async function deleteKelas(id) { await db.from('kelas').delete().eq('id', id); navigate('data-kelas'); }

// 3A. BANK SOAL
async function renderBankSoal(container) {
    const { data: banks } = await db.from('bank_soal').select('*').order('created_at', { ascending: false });
    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-6">Bank Soal</h1>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
            <form id="form-bank" class="bg-white p-5 rounded-xl shadow-sm space-y-3 h-fit">
                <h3 class="font-bold border-b pb-2">Buat Bank Soal Baru</h3>
                <input type="text" id="b-kode" placeholder="Kode Soal (cth: TKA-MAT-01)" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="b-mapel" placeholder="Mata Pelajaran" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="b-guru" value="${currentUser.nama_lengkap}" placeholder="Guru Pengampu" class="w-full border p-2 rounded text-sm">
                <button type="submit" class="w-full bg-blue-700 text-white py-2 rounded text-sm font-semibold">Buat Bank Soal</button>
            </form>
            <div class="md:col-span-2 bg-white rounded-xl shadow-sm overflow-x-auto">
                <table class="w-full text-sm text-left">
                    <thead class="bg-slate-100 border-b"><tr><th class="p-3">Kode</th><th class="p-3">Mata Pelajaran</th><th class="p-3">Pengampu</th><th class="p-3">Aksi</th></tr></thead>
                    <tbody>
                        ${(banks || []).map(b => `
                            <tr class="border-b">
                                <td class="p-3 font-bold text-blue-700">${b.kode_soal}</td>
                                <td class="p-3">${b.mata_pelajaran}</td>
                                <td class="p-3">${b.guru_pengampu}</td>
                                <td class="p-3"><button onclick="deleteBank('${b.id}')" class="text-red-600 text-xs">Hapus</button></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
    document.getElementById('form-bank').addEventListener('submit', async (e) => {
        e.preventDefault();
        await db.from('bank_soal').insert({
            kode_soal: document.getElementById('b-kode').value,
            mata_pelajaran: document.getElementById('b-mapel').value,
            guru_pengampu: document.getElementById('b-guru').value
        });
        renderBankSoal(container);
    });
}
async function deleteBank(id) { await db.from('bank_soal').delete().eq('id', id); navigate('bank-soal'); }

// 3B. EDITOR & DAFTAR SOAL
async function renderEditorSoal(container) {
    const { data: banks } = await db.from('bank_soal').select('*');
    const bankOptions = (banks || []).map(b => `<option value="${b.id}">${b.kode_soal} - ${b.mata_pelajaran}</option>`).join('');

    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-4">Editor & Daftar Soal</h1>
        <div class="bg-white p-4 rounded-xl shadow-sm mb-6 flex items-center gap-4">
            <label class="font-semibold text-sm">Pilih Bank Soal:</label>
            <select id="select-bank-editor" onchange="loadQuestionsList()" class="border p-2 rounded text-sm flex-1 max-w-md">
                <option value="">-- Pilih Bank Soal --</option>
                ${bankOptions}
            </select>
        </div>
        <div id="editor-workspace" class="hidden grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form id="form-add-question" class="bg-white p-5 rounded-xl shadow-sm space-y-3 h-fit">
                <h3 class="font-bold border-b pb-2">Tambah Butir Soal</h3>
                <input type="number" id="q-no" placeholder="Nomor Soal" required class="w-full border p-2 rounded text-sm">
                <textarea id="q-pertanyaan" placeholder="Tulis pertanyaan..." rows="3" required class="w-full border p-2 rounded text-sm"></textarea>
                <input type="text" id="q-a" placeholder="Opsi A" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="q-b" placeholder="Opsi B" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="q-c" placeholder="Opsi C" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="q-d" placeholder="Opsi D" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="q-e" placeholder="Opsi E (Opsional)" class="w-full border p-2 rounded text-sm">
                <select id="q-kunci" required class="w-full border p-2 rounded text-sm font-bold">
                    <option value="">-- Kunci Jawaban --</option>
                    <option value="A">A</option><option value="B">B</option><option value="C">C</option><option value="D">D</option><option value="E">E</option>
                </select>
                <button type="submit" class="w-full bg-blue-700 text-white py-2 rounded text-sm font-semibold">Simpan Soal</button>
            </form>
            <div class="lg:col-span-2 space-y-3" id="questions-list-container"></div>
        </div>
    `;

    document.getElementById('form-add-question').addEventListener('submit', async (e) => {
        e.preventDefault();
        const bankId = document.getElementById('select-bank-editor').value;
        await db.from('butir_soal').insert({
            bank_soal_id: bankId,
            nomor_soal: parseInt(document.getElementById('q-no').value),
            pertanyaan: document.getElementById('q-pertanyaan').value,
            opsi_a: document.getElementById('q-a').value,
            opsi_b: document.getElementById('q-b').value,
            opsi_c: document.getElementById('q-c').value,
            opsi_d: document.getElementById('q-d').value,
            opsi_e: document.getElementById('q-e').value,
            kunci_jawaban: document.getElementById('q-kunci').value
        });
        e.target.reset();
        loadQuestionsList();
    });
}

async function loadQuestionsList() {
    const bankId = document.getElementById('select-bank-editor').value;
    const workspace = document.getElementById('editor-workspace');
    if (!bankId) return workspace.classList.add('hidden');
    workspace.classList.remove('hidden');

    const { data: questions } = await db.from('butir_soal').select('*').eq('bank_soal_id', bankId).order('nomor_soal');
    const listContainer = document.getElementById('questions-list-container');
    listContainer.innerHTML = (questions || []).map(q => `
        <div class="bg-white p-4 rounded-xl shadow-sm border">
            <div class="flex justify-between font-bold text-sm mb-2">
                <span>No. ${q.nomor_soal} (Kunci: ${q.kunci_jawaban})</span>
                <button onclick="deleteQuestion('${q.id}')" class="text-red-600 text-xs">Hapus</button>
            </div>
            <p class="text-sm mb-2">${q.pertanyaan}</p>
            <ul class="text-xs text-slate-600 space-y-1">
                <li>A. ${q.opsi_a}</li><li>B. ${q.opsi_b}</li><li>C. ${q.opsi_c}</li><li>D. ${q.opsi_d}</li>
                ${q.opsi_e ? `<li>E. ${q.opsi_e}</li>` : ''}
            </ul>
        </div>
    `).join('') || '<p class="text-slate-500 text-sm">Belum ada soal di bank soal ini.</p>';
}
async function deleteQuestion(id) { await db.from('butir_soal').delete().eq('id', id); loadQuestionsList(); }

// 3C. IMPOR SOAL WORD (.DOCX) & EXCEL (.XLSX/.XLS)
async function renderImporSoal(container) {
    const { data: banks } = await db.from('bank_soal').select('*');
    const bankOptions = (banks || []).map(b => `<option value="${b.id}">${b.kode_soal} - ${b.mata_pelajaran}</option>`).join('');

    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-6">Impor Soal Word (.docx) & Excel (.xlsx / .xls)</h1>
        <div class="bg-white p-6 rounded-xl shadow-sm max-w-2xl space-y-5">
            <div>
                <label class="block text-sm font-bold mb-1">1. Pilih Bank Soal Tujuan</label>
                <select id="import-bank-id" class="w-full border p-2 rounded text-sm">
                    <option value="">-- Pilih Bank Soal --</option>
                    ${bankOptions}
                </select>
            </div>
            <div>
                <label class="block text-sm font-bold mb-1">2. Unggah File (.xlsx, .xls, atau .docx)</label>
                <input type="file" id="import-file" accept=".xlsx,.xls,.docx" class="w-full border p-2 rounded text-sm">
            </div>
            <div class="bg-slate-50 p-4 rounded text-xs text-slate-600 space-y-2 border">
                <p class="font-bold text-slate-800">Panduan Format File:</p>
                <p><strong>Format Excel (.xlsx/.xls):</strong> Buat header kolom persis seperti berikut: <code>NO | PERTANYAAN | A | B | C | D | E | KUNCI</code></p>
                <p><strong>Format Word (.docx):</strong> Tulis setiap soal berurutan dengan pola baris:<br>
                <code>1. Teks pertanyaan...</code><br>
                <code>A. Pilihan A</code><br>
                <code>B. Pilihan B</code><br>
                <code>C. Pilihan C</code><br>
                <code>D. Pilihan D</code><br>
                <code>E. Pilihan E</code><br>
                <code>KUNCI: A</code></p>
            </div>
            <button onclick="processImportFile()" class="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded font-semibold text-sm">
                <i class="fas fa-upload mr-1"></i> Proses & Simpan ke Database
            </button>
        </div>
    `;
}

async function processImportFile() {
    const bankId = document.getElementById('import-bank-id').value;
    const fileInput = document.getElementById('import-file');
    if (!bankId || !fileInput.files.length) return Swal.fire('Peringatan', 'Pilih bank soal dan file terlebih dahulu!', 'warning');

    const file = fileInput.files[0];
    const ext = file.name.split('.').pop().toLowerCase();
    let parsedQuestions = [];

    if (ext === 'xlsx' || ext === 'xls') {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data);
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);

        parsedQuestions = rows.map((r, idx) => ({
            bank_soal_id: bankId,
            nomor_soal: parseInt(r.NO) || (idx + 1),
            pertanyaan: String(r.PERTANYAAN || ''),
            opsi_a: String(r.A || ''),
            opsi_b: String(r.B || ''),
            opsi_c: String(r.C || ''),
            opsi_d: String(r.D || ''),
            opsi_e: String(r.E || ''),
            kunci_jawaban: String(r.KUNCI || 'A').trim().toUpperCase()
        }));
    } else if (ext === 'docx') {
        const arrayBuffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer });
        const lines = result.value.split('\n').map(l => l.trim()).filter(l => l);

        let currentQ = null;
        lines.forEach(line => {
            if (/^\d+\./.test(line)) {
                if (currentQ) parsedQuestions.push(currentQ);
                currentQ = {
                    bank_soal_id: bankId,
                    nomor_soal: parseInt(line.match(/^(\d+)\./)[1]),
                    pertanyaan: line.replace(/^\d+\.\s*/, ''),
                    opsi_a: '', opsi_b: '', opsi_c: '', opsi_d: '', opsi_e: '', kunci_jawaban: 'A'
                };
            } else if (currentQ) {
                if (/^A\./i.test(line)) currentQ.opsi_a = line.replace(/^A\.\s*/i, '');
                else if (/^B\./i.test(line)) currentQ.opsi_b = line.replace(/^B\.\s*/i, '');
                else if (/^C\./i.test(line)) currentQ.opsi_c = line.replace(/^C\.\s*/i, '');
                else if (/^D\./i.test(line)) currentQ.opsi_d = line.replace(/^D\.\s*/i, '');
                else if (/^E\./i.test(line)) currentQ.opsi_e = line.replace(/^E\.\s*/i, '');
                else if (/^KUNCI:/i.test(line)) currentQ.kunci_jawaban = line.replace(/^KUNCI:\s*/i, '').trim().toUpperCase();
            }
        });
        if (currentQ) parsedQuestions.push(currentQ);
    }

    if (parsedQuestions.length === 0) return Swal.fire('Gagal', 'Tidak ada soal yang terbaca dari file.', 'error');

    const { error } = await db.from('butir_soal').insert(parsedQuestions);
    if (error) return Swal.fire('Error Database', error.message, 'error');

    Swal.fire('Berhasil!', `${parsedQuestions.length} butir soal berhasil diimpor.`, 'success');
    navigate('editor-soal');
}

// 4A. MANAJEMEN UJIAN
async function renderManajemenUjian(container) {
    const [{ data: ujianList }, { data: banks }, { data: kelasList }] = await Promise.all([
        db.from('ujian').select('*, bank_soal(kode_soal, mata_pelajaran)'),
        db.from('bank_soal').select('*'),
        db.from('kelas').select('*')
    ]);

    container.innerHTML = `
        <h1 class="text-2xl font-bold mb-6">Manajemen Ujian</h1>
        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form id="form-ujian" class="bg-white p-5 rounded-xl shadow-sm space-y-3 h-fit">
                <h3 class="font-bold border-b pb-2">Jadwalkan Ujian</h3>
                <input type="text" id="uj-nama" placeholder="Nama Ujian (cth: TKA Tahap 1)" required class="w-full border p-2 rounded text-sm">
                <select id="uj-bank" required class="w-full border p-2 rounded text-sm">
                    <option value="">-- Pilih Bank Soal --</option>
                    ${(banks || []).map(b => `<option value="${b.id}">${b.kode_soal} - ${b.mata_pelajaran}</option>`).join('')}
                </select>
                <select id="uj-kelas" required class="w-full border p-2 rounded text-sm">
                    <option value="">-- Target Kelas --</option>
                    <option value="SEMUA">Semua Kelas</option>
                    ${(kelasList || []).map(k => `<option value="${k.nama_kelas}">${k.nama_kelas}</option>`).join('')}
                </select>
                <input type="number" id="uj-durasi" placeholder="Durasi (Menit)" value="60" required class="w-full border p-2 rounded text-sm">
                <input type="text" id="uj-token" value="${Math.random().toString(36).substring(2, 7).toUpperCase()}" placeholder="Token Ujian" required class="w-full border p-2 rounded text-sm font-mono uppercase">
                <button type="submit" class="w-full bg-blue-700 text-white py-2 rounded text-sm font-semibold">Simpan Jadwal</button>
            </form>
            <div class="lg:col-span-2 bg-white rounded-xl shadow-sm overflow-x-auto">
                <table class="w-full text-sm text-left">
                    <thead class="bg-slate-100 border-b"><tr><th class="p-3">Ujian</th><th class="p-3">Kelas</th><th class="p-3">Token</th><th class="p-3">Status</th><th class="p-3">Aksi</th></tr></thead>
                    <tbody>
                        ${(ujianList || []).map(u => `
                            <tr class="border-b">
                                <td class="p-3 font-medium">${u.nama_ujian}<br><span class="text-xs text-slate-500">${u.bank_soal?.mata_pelajaran || ''} (${u.durasi_menit} mnt)</span></td>
                                <td class="p-3">${u.kelas_target}</td>
                                <td class="p-3 font-mono font-bold text-blue-700">${u.token_ujian}</td>
                                <td class="p-3">
                                    <span class="px-2 py-0.5 rounded text-xs font-bold ${u.status === 'aktif' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}">${u.status.toUpperCase()}</span>
                                </td>
                                <td class="p-3 space-x-2">
                                    <button onclick="toggleUjian('${u.id}', '${u.status}')" class="text-blue-600 hover:underline text-xs">${u.status === 'aktif' ? 'Nonaktifkan' : 'Aktifkan'}</button>
                                    <button onclick="deleteUjian('${u.id}')" class="text-red-600 hover:underline text-xs">Hapus</button>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    document.getElementById('form-ujian').addEventListener('submit', async (e) => {
        e.preventDefault();
        await db.from('ujian').insert({
            nama_ujian: document.getElementById('uj-nama').value,
            bank_soal_id: document.getElementById('uj-bank').value,
            kelas_target: document.getElementById('uj-kelas').value,
            durasi_menit: parseInt(document.getElementById('uj-durasi').value),
            token_ujian: document.getElementById('uj-token').value.toUpperCase(),
            status: 'aktif'
        });
        renderManajemenUjian(container);
    });
}
async function toggleUjian(id, current) {
    await db.from('ujian').update({ status: current === 'aktif' ? 'nonaktif' : 'aktif' }).eq('id', id);
    navigate('manajemen-ujian');
}
async function deleteUjian(id) { await db.from('ujian').delete().eq('id', id); navigate('manajemen-ujian'); }

// 4B. LAPORAN HASIL UJIAN
async function renderLaporanHasil(container) {
    const { data: hasil } = await db.from('hasil_ujian').select('*, users(nama_lengkap, username, kelas), ujian(nama_ujian)');
    container.innerHTML = `
        <div class="flex justify-between items-center mb-6">
            <h1 class="text-2xl font-bold">Laporan Hasil Ujian</h1>
            <button onclick="exportHasilExcel()" class="bg-emerald-600 text-white px-4 py-2 rounded text-sm font-semibold"><i class="fas fa-file-excel mr-1"></i> Unduh Excel</button>
        </div>
        <div class="bg-white rounded-xl shadow-sm overflow-x-auto">
            <table id="table-hasil" class="w-full text-sm text-left">
                <thead class="bg-slate-100 border-b">
                    <tr><th class="p-3">Nama Siswa</th><th class="p-3">Kelas</th><th class="p-3">Nama Ujian</th><th class="p-3">Status</th><th class="p-3">Pelanggaran</th><th class="p-3">Nilai Akhir</th></tr>
                </thead>
                <tbody>
                    ${(hasil || []).map(h => `
                        <tr class="border-b">
                            <td class="p-3 font-medium">${h.users?.nama_lengkap}</td>
                            <td class="p-3">${h.users?.kelas || '-'}</td>
                            <td class="p-3">${h.ujian?.nama_ujian}</td>
                            <td class="p-3 uppercase text-xs font-bold">${h.status_pengerjaan}</td>
                            <td class="p-3 text-red-600 font-bold">${h.jumlah_pelanggaran}x</td>
                            <td class="p-3 font-bold text-lg text-blue-800">${h.nilai}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
}
function exportHasilExcel() {
    const table = document.getElementById('table-hasil');
    const wb = XLSX.utils.table_to_book(table, { sheet: "Hasil Ujian TKA" });
    XLSX.writeFile(wb, "Laporan_Hasil_Ujian_TKA.xlsx");
}

// 4C. MONITORING & RESET LOGIN PESERTA
async function renderMonitoring(container) {
    const [{ data: onlineUsers }, { data: activeExams }] = await Promise.all([
        db.from('users').select('*').eq('role', 'siswa').eq('is_logged_in', true),
        db.from('hasil_ujian').select('*, users(nama_lengkap, kelas), ujian(nama_ujian)').order('waktu_mulai', { ascending: false })
    ]);

    container.innerHTML = `
        <div class="flex justify-between items-center mb-6">
            <h1 class="text-2xl font-bold">Monitoring & Reset Login Peserta</h1>
            <button onclick="navigate('monitoring')" class="bg-blue-600 text-white px-4 py-2 rounded text-sm"><i class="fas fa-sync mr-1"></i> Refresh Data</button>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="bg-white p-5 rounded-xl shadow-sm">
                <h3 class="font-bold border-b pb-2 mb-3 text-amber-700">Peserta Sedang Login (Reset Akses)</h3>
                <table class="w-full text-sm text-left">
                    <thead class="bg-slate-100"><tr><th class="p-2">Nama</th><th class="p-2">Kelas</th><th class="p-2">Aksi</th></tr></thead>
                    <tbody>
                        ${(onlineUsers || []).map(u => `
                            <tr class="border-b">
                                <td class="p-2">${u.nama_lengkap}</td>
                                <td class="p-2">${u.kelas || '-'}</td>
                                <td class="p-2"><button onclick="resetUserLogin('${u.id}')" class="bg-red-600 text-white px-2.5 py-1 rounded text-xs">Reset Login</button></td>
                            </tr>
                        `).join('') || '<tr><td colspan="3" class="p-3 text-slate-400">Tidak ada peserta aktif login.</td></tr>'}
                    </tbody>
                </table>
            </div>
            <div class="bg-white p-5 rounded-xl shadow-sm">
                <h3 class="font-bold border-b pb-2 mb-3 text-blue-800">Log Pelanggaran & Status Pengerjaan</h3>
                <table class="w-full text-sm text-left">
                    <thead class="bg-slate-100"><tr><th class="p-2">Peserta</th><th class="p-2">Status</th><th class="p-2">Keluar Halaman</th></tr></thead>
                    <tbody>
                        ${(activeExams || []).map(a => `
                            <tr class="border-b">
                                <td class="p-2 font-medium">${a.users?.nama_lengkap}</td>
                                <td class="p-2 text-xs font-bold uppercase">${a.status_pengerjaan}</td>
                                <td class="p-2 font-bold ${a.jumlah_pelanggaran >= 5 ? 'text-red-600' : 'text-amber-600'}">${a.jumlah_pelanggaran} / 5</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}
async function resetUserLogin(userId) {
    await db.from('users').update({ is_logged_in: false }).eq('id', userId);
    Swal.fire('Berhasil', 'Status login peserta telah di-reset.', 'success');
    navigate('monitoring');
}

// 4D. CETAK KARTU PESERTA & DAFTAR HADIR
async function renderCetakDokumen(container) {
    const [{ data: siswa }, { data: sekolah }] = await Promise.all([
        db.from('users').select('*').eq('role', 'siswa').order('kelas'),
        db.from('identitas_sekolah').select('*').eq('id', 1).single()
    ]);

    container.innerHTML = `
        <div class="flex justify-between items-center mb-6 no-print">
            <h1 class="text-2xl font-bold">Cetak Kartu Peserta & Daftar Hadir</h1>
            <div class="space-x-2">
                <button onclick="window.print()" class="bg-blue-700 text-white px-4 py-2 rounded text-sm font-semibold"><i class="fas fa-print mr-1"></i> Cetak Halaman Ini</button>
            </div>
        </div>
        <div id="print-area" class="space-y-8">
            <!-- Bagian Kartu Peserta -->
            <div>
                <h2 class="font-bold text-lg mb-3 border-b pb-1">KARTU PESERTA UJIAN TKA</h2>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${(siswa || []).map(s => `
                        <div class="border-2 border-slate-800 p-4 rounded bg-white text-xs">
                            <div class="text-center border-b border-slate-400 pb-2 mb-2">
                                <p class="font-bold text-sm uppercase">${sekolah?.nama_sekolah || 'SEKOLAH'}</p>
                                <p class="font-semibold">KARTU PESERTA UJIAN TKA</p>
                            </div>
                            <table class="w-full">
                                <tr><td class="w-28 py-0.5">Nama Peserta</td><td>: <strong>${s.nama_lengkap}</strong></td></tr>
                                <tr><td class="py-0.5">Kelas</td><td>: ${s.kelas || '-'}</td></tr>
                                <tr><td class="py-0.5">Username</td><td>: <span class="font-mono font-bold">${s.username}</span></td></tr>
                                <tr><td class="py-0.5">Password</td><td>: <span class="font-mono font-bold">${s.password}</span></td></tr>
                            </table>
                        </div>
                    `).join('')}
                </div>
            </div>

            <!-- Bagian Daftar Hadir -->
            <div class="bg-white p-6 border border-slate-300">
                <div class="text-center mb-4">
                    <h2 class="font-bold text-base uppercase">DAFTAR HADIR PESERTA UJIAN TKA</h2>
                    <p class="text-xs">${sekolah?.nama_sekolah || ''}</p>
                </div>
                <table class="w-full border-collapse border border-slate-800 text-xs">
                    <thead>
                        <tr class="bg-slate-100">
                            <th class="border border-slate-800 p-2 w-10">No</th>
                            <th class="border border-slate-800 p-2">Username</th>
                            <th class="border border-slate-800 p-2">Nama Lengkap</th>
                            <th class="border border-slate-800 p-2">Kelas</th>
                            <th class="border border-slate-800 p-2 w-32">Tanda Tangan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${(siswa || []).map((s, i) => `
                            <tr>
                                <td class="border border-slate-800 p-2 text-center">${i + 1}</td>
                                <td class="border border-slate-800 p-2">${s.username}</td>
                                <td class="border border-slate-800 p-2">${s.nama_lengkap}</td>
                                <td class="border border-slate-800 p-2 text-center">${s.kelas || '-'}</td>
                                <td class="border border-slate-800 p-2">${i % 2 === 0 ? `${i + 1}.` : `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${i + 1}.`}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

// ==========================================
// PANEL SISWA & SISTEM PENGAWASAN ANTI-CHEAT
// ==========================================
async function initStudentPanel() {
    document.getElementById('student-panel').classList.remove('hidden');
    document.getElementById('student-info-bar').innerText = `${currentUser.nama_lengkap} | Kelas: ${currentUser.kelas || '-'}`;

    const { data: exams } = await db
        .from('ujian')
        .select('*, bank_soal(mata_pelajaran)')
        .eq('status', 'aktif');

    const listEl = document.getElementById('available-exams-list');
    const filteredExams = (exams || []).filter(e => e.kelas_target === 'SEMUA' || e.kelas_target === currentUser.kelas);

    listEl.innerHTML = filteredExams.map(ex => `
        <div class="border rounded-lg p-4 flex flex-wrap justify-between items-center gap-4">
            <div>
                <h4 class="font-bold text-lg text-blue-900">${ex.nama_ujian}</h4>
                <p class="text-sm text-slate-600">Mapel: ${ex.bank_soal?.mata_pelajaran} • Durasi: ${ex.durasi_menit} Menit</p>
            </div>
            <button onclick="promptStartExam('${ex.id}', '${ex.bank_soal_id}', '${ex.nama_ujian}', ${ex.durasi_menit}, '${ex.token_ujian}')" class="bg-blue-700 hover:bg-blue-800 text-white px-5 py-2 rounded-lg font-semibold text-sm">
                Kerjakan Ujian
            </button>
        </div>
    `).join('') || '<p class="text-slate-500">Tidak ada jadwal ujian aktif untuk kelas Anda saat ini.</p>';
}

async function promptStartExam(ujianId, bankSoalId, namaUjian, durasiMenit, validToken) {
    // Cek apakah siswa sudah pernah menyelesaikan ujian ini
    const { data: existing } = await db
        .from('hasil_ujian')
        .select('*')
        .eq('ujian_id', ujianId)
        .eq('siswa_id', currentUser.id)
        .single();

    if (existing && (existing.status_pengerjaan === 'selesai' || existing.status_pengerjaan === 'diskualifikasi')) {
        return Swal.fire('Sudah Selesai', 'Anda sudah menyelesaikan ujian ini sebelumnya.', 'info');
    }

    const { value: inputToken } = await Swal.fire({
        title: 'Masukkan Token Ujian',
        input: 'text',
        inputPlaceholder: 'Contoh: X7K9P',
        showCancelButton: true,
        confirmButtonText: 'Mulai Ujian'
    });

    if (!inputToken) return;
    if (inputToken.trim().toUpperCase() !== validToken) {
        return Swal.fire('Token Salah', 'Periksa kembali token yang diberikan pengawas.', 'error');
    }

    // Muat butir soal
    const { data: questions } = await db
        .from('butir_soal')
        .select('*')
        .eq('bank_soal_id', bankSoalId)
        .order('nomor_soal');

    if (!questions || questions.length === 0) {
        return Swal.fire('Soal Kosong', 'Bank soal belum memiliki pertanyaan.', 'warning');
    }

    // Buat atau lanjutkan sesi hasil_ujian
    let hasilRecord = existing;
    if (!hasilRecord) {
        const { data: created } = await db.from('hasil_ujian').insert({
            ujian_id: ujianId,
            siswa_id: currentUser.id,
            status_pengerjaan: 'sedang_mengerjakan',
            jumlah_pelanggaran: 0
        }).select().single();
        hasilRecord = created;
    }

    examState = {
        active: true,
        ujianId,
        hasilId: hasilRecord.id,
        questions,
        currentIndex: 0,
        answers: hasilRecord.jawaban_siswa || {},
        violations: hasilRecord.jumlah_pelanggaran || 0,
        timerInterval: null
    };

    document.getElementById('student-exam-title').innerText = namaUjian;
    document.getElementById('violation-count').innerText = examState.violations;
    document.getElementById('student-lobby').classList.add('hidden');
    document.getElementById('student-exam-room').classList.remove('hidden');

    // Aktifkan Fullscreen jika didukung browser
    if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
    }

    startExamTimer(durasiMenit * 60);
    renderQuestion();
    activateAntiCheatListeners();
}

// ==========================================
// LOGIKA ANTI-CHEAT (MAKSIMAL 5X KELUAR HALAMAN)
// ==========================================
function activateAntiCheatListeners() {
    // 1. Deteksi pindah tab / minimize browser
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && examState.active) {
            handleViolation('Anda terdeteksi meninggalkan tab/halaman ujian!');
        }
    });

    // 2. Deteksi kehilangan fokus jendela (misal klik aplikasi lain / split screen)
    window.addEventListener('blur', () => {
        if (examState.active) {
            handleViolation('Fokus layar berpindah keluar dari halaman soal!');
        }
    });

    // 3. Blokir klik kanan & pintasan keyboard berbahaya
    document.addEventListener('contextmenu', e => { if (examState.active) e.preventDefault(); });
    document.addEventListener('keydown', e => {
        if (!examState.active) return;
        if (e.key === 'F12' || (e.ctrlKey && ['c', 'v', 'u', 't', 'n', 'w'].includes(e.key.toLowerCase()))) {
            e.preventDefault();
        }
    });
}

let violationDebounce = false;
async function handleViolation(reason) {
    if (!examState.active || violationDebounce) return;
    violationDebounce = true;
    setTimeout(() => { violationDebounce = false; }, 1500);

    examState.violations += 1;
    document.getElementById('violation-count').innerText = examState.violations;

    // Simpan jumlah pelanggaran ke Supabase
    await db.from('hasil_ujian')
        .update({ jumlah_pelanggaran: examState.violations })
        .eq('id', examState.hasilId);

    if (examState.violations > 5) {
        // Melebihi 5 kali keluar halaman -> Otomatis Selesai / Diskualifikasi
        examState.active = false;
        clearInterval(examState.timerInterval);
        await submitExamResult('diskualifikasi');
        Swal.fire({
            icon: 'error',
            title: 'Ujian Dihentikan Otomatis!',
            text: 'Anda telah meninggalkan halaman soal lebih dari 5 kali. Jawaban Anda dikunci dan ujian dinyatakan selesai.',
            allowOutsideClick: false
        }).then(() => logout());
    } else {
        Swal.fire({
            icon: 'warning',
            title: `Peringatan Pelanggaran (${examState.violations}/5)!`,
            text: `${reason} Jika melebihi 5 kali keluar halaman, ujian otomatis dinyatakan selesai!`,
            confirmButtonText: 'Saya Mengerti & Kembali ke Soal'
        });
    }
}

// ==========================================
// NAVIGASI SOAL & PENILAIAN OTOMATIS
// ==========================================
function renderQuestion() {
    const q = examState.questions[examState.currentIndex];
    document.getElementById('q-number').innerText = q.nomor_soal;
    document.getElementById('q-text').innerText = q.pertanyaan;

    const options = [
        { key: 'A', text: q.opsi_a },
        { key: 'B', text: q.opsi_b },
        { key: 'C', text: q.opsi_c },
        { key: 'D', text: q.opsi_d }
    ];
    if (q.opsi_e) options.push({ key: 'E', text: q.opsi_e });

    const selected = examState.answers[q.id];
    document.getElementById('q-options').innerHTML = options.map(opt => `
        <label class="flex items-center gap-3 p-3.5 border rounded-lg cursor-pointer transition ${selected === opt.key ? 'bg-blue-50 border-blue-600 font-semibold' : 'hover:bg-slate-50'}">
            <input type="radio" name="answer" value="${opt.key}" ${selected === opt.key ? 'checked' : ''} onchange="selectAnswer('${q.id}', '${opt.key}')" class="w-4 h-4 text-blue-600">
            <span><strong>${opt.key}.</strong> ${opt.text}</span>
        </label>
    `).join('');

    // Atur tombol navigasi
    document.getElementById('btn-prev-q').disabled = examState.currentIndex === 0;
    const isLast = examState.currentIndex === examState.questions.length - 1;
    document.getElementById('btn-next-q').classList.toggle('hidden', isLast);
    document.getElementById('btn-finish-exam').classList.toggle('hidden', !isLast);

    // Render grid nomor soal
    document.getElementById('q-nav-grid').innerHTML = examState.questions.map((item, idx) => {
        const isAnswered = !!examState.answers[item.id];
        const isCurrent = idx === examState.currentIndex;
        let btnClass = 'bg-slate-100 text-slate-700';
        if (isAnswered) btnClass = 'bg-emerald-600 text-white';
        if (isCurrent) btnClass += ' ring-2 ring-blue-600 font-bold';
        return `<button onclick="jumpToQuestion(${idx})" class="py-2 rounded text-xs ${btnClass}">${item.nomor_soal}</button>`;
    }).join('');
}

async function selectAnswer(questionId, answerKey) {
    examState.answers[questionId] = answerKey;
    renderQuestion();
    await db.from('hasil_ujian').update({ jawaban_siswa: examState.answers }).eq('id', examState.hasilId);
}

function prevQuestion() { if (examState.currentIndex > 0) { examState.currentIndex--; renderQuestion(); } }
function nextQuestion() { if (examState.currentIndex < examState.questions.length - 1) { examState.currentIndex++; renderQuestion(); } }
function jumpToQuestion(idx) { examState.currentIndex = idx; renderQuestion(); }

function startExamTimer(seconds) {
    let remaining = seconds;
    examState.timerInterval = setInterval(async () => {
        remaining--;
        const h = String(Math.floor(remaining / 3600)).padStart(2, '0');
        const m = String(Math.floor((remaining % 3600) / 60)).padStart(2, '0');
        const s = String(remaining % 60).padStart(2, '0');
        document.getElementById('exam-timer').innerText = `${h}:${m}:${s}`;

        if (remaining <= 0) {
            clearInterval(examState.timerInterval);
            examState.active = false;
            await submitExamResult('selesai');
            Swal.fire('Waktu Habis', 'Jawaban Anda telah tersimpan otomatis.', 'info').then(() => logout());
        }
    }, 1000);
}

function confirmFinishExam() {
    const answeredCount = Object.keys(examState.answers).length;
    const total = examState.questions.length;
    Swal.fire({
        title: 'Selesaikan Ujian?',
        text: `Anda telah menjawab ${answeredCount} dari ${total} soal. Ujian tidak dapat diulang setelah dikirim.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Ya, Kumpulkan Jawaban'
    }).then(async (res) => {
        if (res.isConfirmed) {
            examState.active = false;
            clearInterval(examState.timerInterval);
            await submitExamResult('selesai');
            Swal.fire('Terima Kasih', 'Ujian Anda telah berhasil diselesaikan.', 'success').then(() => logout());
        }
    });
}

async function submitExamResult(finalStatus) {
    let correct = 0;
    examState.questions.forEach(q => {
        if (examState.answers[q.id] === q.kunci_jawaban) correct++;
    });
    const score = ((correct / examState.questions.length) * 100).toFixed(2);

    await db.from('hasil_ujian').update({
        status_pengerjaan: finalStatus,
        nilai: score,
        jawaban_siswa: examState.answers,
        waktu_selesai: new Date().toISOString()
    }).eq('id', examState.hasilId);
}
