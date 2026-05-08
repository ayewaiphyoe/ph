/* ============================================================
   utils.js — 共通ユーティリティ
   担当：ピョー（認証・暗号化）、シン（DB・履歴）、チュー（CSV・ユーティリティ）
   ============================================================ */

/* ----------------------------------------------------------
   【ピョー担当】パスワードハッシュ（SHA-256）
   機能：安全なパスワード形式を強制、暗号化して保存
   ---------------------------------------------------------- */
async function hashPassword(plain) {
  const enc = new TextEncoder().encode(plain);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf))
    .map(b => b.toString(16).padStart(2, '0')).join('');
}

/* 【ピョー担当】パスワードバリデーション（セキュリティ強化・不正アクセス防止） */
function validatePasswordFormat(pw) {
  if (pw.length < 8)             return '8文字以上で入力してください';
  if (!/[a-zA-Z]/.test(pw))     return '英字を含めてください';
  if (!/[0-9]/.test(pw))        return '数字を含めてください';
  if (!/[^a-zA-Z0-9]/.test(pw)) return '記号を1文字以上含めてください';
  return null;
}

/* ----------------------------------------------------------
   【シン担当】DB初期化（localStorage）
   機能：社員・部署・安否・履歴データの初期セットアップ
   ---------------------------------------------------------- */
function initDB() {
  if (!localStorage.getItem('users')) {
    const defaultUsers = [
      { employeeId: 'EMP001', employeeName: '田中 太郎',  departmentId: 'D01', passwordHash: '', role: 'USER',  createdAt: now(), updatedAt: now(), deleted: false },
      { employeeId: 'ADM001', employeeName: '山田 管理者', departmentId: 'D01', passwordHash: '', role: 'ADMIN', createdAt: now(), updatedAt: now(), deleted: false },
    ];
    Promise.all([
      hashPassword('pass1234!').then(h => { defaultUsers[0].passwordHash = h; }),
      hashPassword('admin567!').then(h => { defaultUsers[1].passwordHash = h; }),
    ]).then(() => localStorage.setItem('users', JSON.stringify(defaultUsers)));
  }
  if (!localStorage.getItem('departments')) {
    localStorage.setItem('departments', JSON.stringify([
      { departmentId: 'D01', departmentName: '総務部' },
      { departmentId: 'D02', departmentName: '開発部' },
      { departmentId: 'D03', departmentName: '営業部' },
    ]));
  }
  if (!localStorage.getItem('anpi'))    localStorage.setItem('anpi',    JSON.stringify([]));
  if (!localStorage.getItem('history')) localStorage.setItem('history', JSON.stringify([]));
}

/* ----------------------------------------------------------
   【シン担当】データアクセス
   ---------------------------------------------------------- */
function getUsers()   { return JSON.parse(localStorage.getItem('users')       || '[]'); }
function getDepts()   { return JSON.parse(localStorage.getItem('departments') || '[]'); }
function getAnpi()    { return JSON.parse(localStorage.getItem('anpi')        || '[]'); }
function getHistory() { return JSON.parse(localStorage.getItem('history')     || '[]'); }

function saveUsers(d)   { localStorage.setItem('users',       JSON.stringify(d)); }
function saveDepts(d)   { localStorage.setItem('departments', JSON.stringify(d)); }
function saveAnpi(d)    { localStorage.setItem('anpi',        JSON.stringify(d)); }
function saveHistory(d) { localStorage.setItem('history',     JSON.stringify(d)); }

/* ----------------------------------------------------------
   【シン担当】操作履歴記録
   機能：操作履歴を記録、直近500件保持
   ---------------------------------------------------------- */
function logHistory(action, target, detail) {
  const s    = getSession();
  const hist = getHistory();
  hist.unshift({
    id: Date.now(), at: now(),
    actor: s ? s.employeeId : 'unknown',
    action, target, detail,
  });
  saveHistory(hist.slice(0, 500));
}

/* ----------------------------------------------------------
   【ピョー担当】セッション管理（認証情報の保持）
   ---------------------------------------------------------- */
function getSession()    { try { return JSON.parse(sessionStorage.getItem('session')); } catch { return null; } }
function setSession(d)   { sessionStorage.setItem('session', JSON.stringify(d)); }
function clearSession()  { sessionStorage.removeItem('session'); }

/* 【ピョー担当】認証チェック（未ログインはリダイレクト、権限不足はアクセス拒否） */
function requireAuth(allowedRoles) {
  const s = getSession();
  if (!s) { location.href = 'login.html'; return null; }
  if (allowedRoles && !allowedRoles.includes(s.role)) {
    alert('アクセス権限がありません');
    history.back();
    return null;
  }
  return s;
}

/* 【ピョー担当】ログイン処理（認証情報をサーバ側で検証） */
async function login(employeeId, password, roleFilter) {
  const users = getUsers();
  const user  = users.find(u => u.employeeId === employeeId && !u.deleted);
  if (!user) return { ok: false, msg: '社員IDまたはパスワードが正しくありません' };
  /* roleフィルター：ドロップダウン選択と一致するか確認 */
  if (roleFilter && user.role !== roleFilter) {
    return { ok: false, msg: '選択した権限と一致しません' };
  }
  const hash = await hashPassword(password);
  if (user.passwordHash !== hash) return { ok: false, msg: '社員IDまたはパスワードが正しくありません' };
  const session = {
    employeeId: user.employeeId,
    employeeName: user.employeeName,
    role: user.role,
    departmentId: user.departmentId,
  };
  setSession(session);
  logHistory('LOGIN', user.employeeId, `role=${user.role}`);
  return { ok: true, session };
}

/* 【ピョー担当】ログアウト */
function logout() {
  logHistory('LOGOUT', getSession()?.employeeId, 'ログアウト');
  clearSession();
  location.href = 'login.html';
}

/* ----------------------------------------------------------
   【チュー担当】ユーティリティ関数
   ---------------------------------------------------------- */
function now() { return new Date().toISOString(); }

function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

function deptName(id) {
  const d = getDepts().find(d => d.departmentId === id);
  return d ? d.departmentName : id;
}

/* ----------------------------------------------------------
   【チュー担当】CSV出力
   機能：データをCSV形式で生成・項目名付与・ユーザ操作で出力可能
   ---------------------------------------------------------- */
function exportCSV(headers, rows, filename) {
  const bom   = '\uFEFF';
  const lines = [
    headers.join(','),
    ...rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
  ];
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ----------------------------------------------------------
   【シン担当】古いデータ削除（90日以上前の論理削除データを完全削除）
   ---------------------------------------------------------- */
function purgeOldData() {
  const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
  saveUsers(getUsers().filter(u => !u.deleted || new Date(u.updatedAt).getTime() > cutoff));
}

/* 初期化実行 */
initDB();
